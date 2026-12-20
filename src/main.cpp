#include <Arduino.h>
#include <ESPmDNS.h>
#include <LittleFS.h>
#include <WiFi.h>

#include "LEDAnimations.h"
#include "NetworkManager.h"
#include "PrinterState.h"
#include "Settings.h"
#include "logbuf.h"
#include "version.h"
#include "web_assets.h"
#include "web_server.h"

TaskHandle_t LEDTask;
TaskHandle_t NetworkTask;

void LEDTaskCode(void *pvParameters);
void NetworkTaskCode(void *pvParameters);

void setup() {
  Serial.begin(115200);
  delay(200);
  logInit();
  logAdd('I', "%s %s (web %s)", STATUS_NAME, STATUS_VERSION, WEB_BUILD_ID);
  Serial.printf("\n=== %s %s ===\n", STATUS_NAME, STATUS_VERSION);

  if (!LittleFS.begin(true)) {
    LOG_E("LittleFS initialization failed");
  }

  loadSettings();
  LOG_I("Settings loaded (LEDs: %d on GPIO %d, MQTT: %s)", settings.led_count, settings.led_pin,
        settings.mqtt_mode_global ? "global" : "local");

  // Initialize LED strip with the saved pin/count.
  reinitializeStripPin(settings.led_pin);

  if (rtc_state.magic_number != 0xDEADBEEF) {
    rtc_state.printing_active = false;
    rtc_state.last_update_time = 0;
    rtc_state.magic_number = 0xDEADBEEF;
  }

  saved_frame_buffer = nullptr;
  has_saved_frame = false;
  rainbow_paused = false;
  saved_rainbow_offset = 0;
  saved_rainbow_time = 0;

  startupAnimation();
  setup_wifi();

  if (MDNS.begin(settings.hostname)) {
    MDNS.addService("http", "tcp", 80);
    LOG_I("mDNS started: http://%s.local", settings.hostname);
  } else {
    LOG_W("mDNS responder failed to start");
  }

  setupWebServer();

  printerStateMutex = xSemaphoreCreateMutex();

  xTaskCreatePinnedToCore(LEDTaskCode, "LEDTask", 10000, NULL, 2, &LEDTask, 1);
  xTaskCreatePinnedToCore(NetworkTaskCode, "NetworkTask", 8000, NULL, 1, &NetworkTask, 0);

  client.setBufferSize(16384);
  remoteControlClient.setBufferSize(2048);
  if (settings.remote_control_enabled) {
    remoteControlClient.setServer(settings.remote_mqtt_server, settings.remote_mqtt_port);
    remoteControlClient.setCallback(remoteControlCallback);
    remoteControlClient.setKeepAlive(60);
    reconnectRemoteControl();
  }

  system_startup_time = millis();
  printer_state.is_connected = false;
  printer_state.status = "initializing";
  printer_state.last_temp_change_time = millis();
  lastMQTTupdate = millis();
  lastMQTTProcessTime = 0;
}

void loop() {
  system_fully_initialized = true;

  webLoop();

  if (settings.remote_control_enabled) {
    if (!remoteControlClient.connected()) {
      static unsigned long lastRemoteReconnectAttempt = 0;
      if (millis() - lastRemoteReconnectAttempt > 30000) {
        reconnectRemoteControl();
        lastRemoteReconnectAttempt = millis();
      }
    } else {
      remoteControlClient.loop();
      static unsigned long lastStatusUpdate = 0;
      if (millis() - lastStatusUpdate > 30000) {
        publishDeviceStatus();
        lastStatusUpdate = millis();
      }
      static unsigned long lastPrinterStatusUpdate = 0;
      if (printer_state.is_connected && millis() - lastPrinterStatusUpdate > 10000) {
        publishPrinterStatus();
        lastPrinterStatusUpdate = millis();
      }
    }
  }

  yield();
}

void LEDTaskCode(void *pvParameters) {
  for (;;) {
    if (xSemaphoreTake(printerStateMutex, 10 / portTICK_PERIOD_MS) == pdTRUE) {
      bool timeoutTriggered = false;
      if (printer_state.finish_animation_active) {
        unsigned long finishDuration = millis() - printer_state.finish_animation_start;
        if (finishDuration >= 120000) {
          printer_state.finish_animation_active = false;
          printer_state.state_override_active = true;
          printer_state.state_override_start = millis();
          printer_state.override_reason = "finish timeout";
          printer_state.status = "idle";
          timeoutTriggered = true;
        }
      }
      if (printer_state.error_recovery_active) {
        unsigned long errorDuration = millis() - printer_state.error_recovery_start;
        if (errorDuration >= 120000) {
          printer_state.error_recovery_active = false;
          printer_state.state_override_active = true;
          printer_state.state_override_start = millis();
          printer_state.override_reason = "error timeout";
          printer_state.status = "idle";
          timeoutTriggered = true;
        }
      }
      if (!timeoutTriggered) determinePrinterStatus();
      updateLEDDisplay();
      xSemaphoreGive(printerStateMutex);
    }
    vTaskDelay(10 / portTICK_PERIOD_MS);
  }
}

void NetworkTaskCode(void *pvParameters) {
  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      if (client.connected()) stopMQTTService();
      unsigned long currentTime = millis();
      if (currentTime - last_wifi_attempt > WIFI_RETRY_INTERVAL || last_wifi_attempt == 0) {
        last_wifi_attempt = currentTime;
        if (wifi_failure_count >= MAX_WIFI_FAILURES) {
          bool deferRestart = false;
          if (printerStateMutex && xSemaphoreTake(printerStateMutex, 10 / portTICK_PERIOD_MS) == pdTRUE) {
            if (printer_state.status == "printing" ||
                (printer_state.progress > 0 && printer_state.progress < 100)) {
              deferRestart = true;
            }
            xSemaphoreGive(printerStateMutex);
          }
          if (!deferRestart) {
            LOG_W("Maximum WiFi failures reached - restarting");
            delay(2000);
            ESP.restart();
          }
        }
        if (!inAP) {
          if (!connectToWiFi()) {
            if (printerStateMutex && xSemaphoreTake(printerStateMutex, 10 / portTICK_PERIOD_MS) == pdTRUE) {
              printer_state.is_connected = false;
              printer_state.status = "unknown";
              printer_state.raw_gcode_state = "unknown";
              xSemaphoreGive(printerStateMutex);
            }
          } else {
            mqtt_restart_pending = true;
            mqtt_restart_time = millis() + MQTT_RESTART_DELAY;
          }
        }
      }
    }

    if (mqtt_restart_pending && system_fully_initialized && millis() >= mqtt_restart_time) {
      mqtt_restart_pending = false;
      startMQTTService();
    }

    if (system_fully_initialized && WiFi.status() == WL_CONNECTED && !mqtt_restart_pending && !client.connected()) {
      unsigned long currentTime = millis();
      if (currentTime - lastMQTTReconnectAttempt >= 10000) {
        lastMQTTReconnectAttempt = currentTime;
        startMQTTService();
      }
    }

    if (system_fully_initialized && client.connected()) client.loop();
    checkConnectionTimeout();
    yield();
    vTaskDelay(10 / portTICK_PERIOD_MS);
  }
}
