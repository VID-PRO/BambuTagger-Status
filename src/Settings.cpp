#include "Settings.h"

#include <ArduinoJson.h>
#include <LittleFS.h>

LEDSettings settings;

static void copyField(char *dst, size_t dstLen, const char *value) {
  if (value == nullptr) value = "";
  strlcpy(dst, value, dstLen);
}

void saveSettings() {
  DynamicJsonDocument doc(4096);

  doc["led_count"] = settings.led_count;
  doc["led_pin"] = settings.led_pin;

  JsonArray colors = doc.createNestedArray("colors");
  for (int i = 0; i < LED_STATE_COUNT; i++) {
    JsonObject color = colors.createNestedObject();
    color["r"] = settings.colors[i].r;
    color["g"] = settings.colors[i].g;
    color["b"] = settings.colors[i].b;
  }

  doc["rainbow_direction"] = settings.rainbow_direction;
  doc["idle_direction"] = settings.idle_direction;
  doc["printing_direction"] = settings.printing_direction;
  doc["download_direction"] = settings.download_direction;

  doc["global_brightness"] = settings.global_brightness;
  doc["night_mode_brightness"] = settings.night_mode_brightness;
  doc["night_mode_enabled"] = settings.night_mode_enabled;

  doc["state_timeout_reached"] = settings.state_timeout_reached;
  doc["lights_off_override"] = settings.lights_off_override;
  doc["p1_series_mode"] = settings.p1_series_mode;
  doc["idle_timeout_enabled"] = settings.idle_timeout_enabled;
  doc["idle_timeout_minutes"] = settings.idle_timeout_minutes;

  doc["wifi_ssid"] = settings.wifi_ssid;
  doc["wifi_password"] = settings.wifi_password;
  doc["hostname"] = settings.hostname;
  doc["ap_always_on"] = settings.ap_always_on;
  doc["ap_ssid"] = settings.ap_ssid;
  doc["ap_password"] = settings.ap_password;

  doc["mqtt_server"] = settings.mqtt_server;
  doc["mqtt_password"] = settings.mqtt_password;
  doc["device_serial"] = settings.device_serial;
  doc["mqtt_mode_global"] = settings.mqtt_mode_global;

  doc["global_email"] = settings.global_email;
  doc["global_username"] = settings.global_username;
  doc["token_expires_at"] = settings.token_expires_at;
  doc["pushall_last_request"] = settings.pushall_last_request;
  doc["has_valid_auth"] = settings.has_valid_auth;

  doc["remote_control_enabled"] = settings.remote_control_enabled;
  doc["remote_mqtt_server"] = settings.remote_mqtt_server;
  doc["remote_mqtt_port"] = settings.remote_mqtt_port;
  doc["device_id"] = settings.device_id;
  doc["remote_username"] = settings.remote_username;
  doc["remote_password"] = settings.remote_password;

  File file = LittleFS.open("/settings.json", "w");
  if (!file) {
    Serial.println("[W] Failed to open settings file for writing");
    return;
  }
  serializeJson(doc, file);
  file.close();
  Serial.println("[I] Settings saved");
}

void loadSettings() {
  if (!LittleFS.exists("/settings.json")) {
    Serial.println("[I] Settings file not found, using defaults");
    saveSettings();
    return;
  }

  File file = LittleFS.open("/settings.json", "r");
  if (!file) {
    Serial.println("[W] Failed to open settings file");
    return;
  }

  DynamicJsonDocument doc(4096);
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  if (error) {
    Serial.printf("[W] Failed to parse settings: %s - using defaults\n", error.c_str());
    saveSettings();
    return;
  }

  settings.led_count = doc["led_count"] | 26;
  settings.led_pin = doc["led_pin"] | 16;

  JsonArray colors = doc["colors"];
  if (colors.size() >= LED_STATE_COUNT) {
    for (int i = 0; i < LED_STATE_COUNT; i++) {
      settings.colors[i].r = colors[i]["r"] | 0;
      settings.colors[i].g = colors[i]["g"] | 0;
      settings.colors[i].b = colors[i]["b"] | 0;
    }
  }

  settings.rainbow_direction = doc["rainbow_direction"] | 1;
  settings.idle_direction = doc["idle_direction"] | 1;
  settings.printing_direction = doc["printing_direction"] | 1;
  settings.download_direction = doc["download_direction"] | 1;

  settings.global_brightness = doc["global_brightness"] | 255;
  settings.night_mode_brightness = doc["night_mode_brightness"] | 25;
  settings.night_mode_enabled = doc["night_mode_enabled"] | true;

  settings.state_timeout_reached = doc["state_timeout_reached"] | false;
  settings.lights_off_override = doc["lights_off_override"] | false;
  settings.p1_series_mode = doc["p1_series_mode"] | false;
  settings.idle_timeout_enabled = doc["idle_timeout_enabled"] | true;
  settings.idle_timeout_minutes = doc["idle_timeout_minutes"] | 30;

  copyField(settings.wifi_ssid, sizeof(settings.wifi_ssid), doc["wifi_ssid"] | "");
  copyField(settings.wifi_password, sizeof(settings.wifi_password), doc["wifi_password"] | "");
  // Migrate the old default network name and hotspot credentials.
  bool apMigrated = false;
  copyField(settings.hostname, sizeof(settings.hostname), doc["hostname"] | "BambuTagger-Status");
  if (strcmp(settings.hostname, "bambuled") == 0) {
    copyField(settings.hostname, sizeof(settings.hostname), "BambuTagger-Status");
    apMigrated = true;
  }
  settings.ap_always_on = doc["ap_always_on"] | false;
  copyField(settings.ap_ssid, sizeof(settings.ap_ssid), doc["ap_ssid"] | "BambuTagger-Status");
  copyField(settings.ap_password, sizeof(settings.ap_password), doc["ap_password"] | "987654321");
  if (strcmp(settings.ap_ssid, "BambuLED") == 0) {
    copyField(settings.ap_ssid, sizeof(settings.ap_ssid), "BambuTagger-Status");
    apMigrated = true;
  }
  if (strcmp(settings.ap_password, "bambuled123") == 0) {
    copyField(settings.ap_password, sizeof(settings.ap_password), "987654321");
    apMigrated = true;
  }
  if (apMigrated) saveSettings();

  copyField(settings.mqtt_server, sizeof(settings.mqtt_server), doc["mqtt_server"] | "");
  copyField(settings.mqtt_password, sizeof(settings.mqtt_password), doc["mqtt_password"] | "");
  copyField(settings.device_serial, sizeof(settings.device_serial), doc["device_serial"] | "");
  settings.mqtt_mode_global = doc["mqtt_mode_global"] | false;

  copyField(settings.global_email, sizeof(settings.global_email), doc["global_email"] | "");
  copyField(settings.global_username, sizeof(settings.global_username), doc["global_username"] | "");
  settings.token_expires_at = doc["token_expires_at"] | 0;
  settings.pushall_last_request = doc["pushall_last_request"] | 0;
  settings.has_valid_auth = doc["has_valid_auth"] | false;

  settings.remote_control_enabled = doc["remote_control_enabled"] | false;
  copyField(settings.remote_mqtt_server, sizeof(settings.remote_mqtt_server),
            doc["remote_mqtt_server"] | "broker.hivemq.com");
  settings.remote_mqtt_port = doc["remote_mqtt_port"] | 1883;
  copyField(settings.device_id, sizeof(settings.device_id), doc["device_id"] | "");
  copyField(settings.remote_username, sizeof(settings.remote_username), doc["remote_username"] | "");
  copyField(settings.remote_password, sizeof(settings.remote_password), doc["remote_password"] | "");

  Serial.printf("[I] Settings loaded (MQTT mode: %s)\n", settings.mqtt_mode_global ? "global" : "local");
}

void resetSettings() {
  if (LittleFS.exists("/settings.json")) LittleFS.remove("/settings.json");
  deleteTokenFromSPIFFS("/access_token.txt");
  deleteTokenFromSPIFFS("/refresh_token.txt");
  settings = LEDSettings();
}

bool saveTokenToSPIFFS(const char *filename, const String &token) {
  File file = LittleFS.open(filename, "w");
  if (!file) {
    Serial.printf("[W] Failed to open %s for writing\n", filename);
    return false;
  }
  file.print(token);
  file.close();
  return true;
}

String loadTokenFromSPIFFS(const char *filename) {
  if (!LittleFS.exists(filename)) return "";
  File file = LittleFS.open(filename, "r");
  if (!file) return "";
  String token;
  token.reserve(file.size() + 1);
  while (file.available()) token += (char) file.read();
  file.close();
  return token;
}

void deleteTokenFromSPIFFS(const char *filename) {
  if (LittleFS.exists(filename)) LittleFS.remove(filename);
}

void saveAccessToken(const String &token) { saveTokenToSPIFFS("/access_token.txt", token); }
void saveRefreshToken(const String &token) { saveTokenToSPIFFS("/refresh_token.txt", token); }
String getAccessToken() { return loadTokenFromSPIFFS("/access_token.txt"); }
String getRefreshToken() { return loadTokenFromSPIFFS("/refresh_token.txt"); }

void clearAllTokens() {
  deleteTokenFromSPIFFS("/access_token.txt");
  deleteTokenFromSPIFFS("/refresh_token.txt");
  settings.has_valid_auth = false;
  settings.token_expires_at = 0;
  saveSettings();
}
