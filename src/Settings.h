#ifndef SETTINGS_H
#define SETTINGS_H

#include <Arduino.h>

#ifndef DEFAULT_LED_COUNT
#define DEFAULT_LED_COUNT 26
#endif
#ifndef DEFAULT_LED_PIN
#define DEFAULT_LED_PIN 16
#endif

// LED state slots, in the order used by LEDAnimations.cpp.
enum LedStateIndex : uint8_t {
  LED_STATE_IDLE = 0,
  LED_STATE_PRINTING = 1,
  LED_STATE_DOWNLOAD = 2,
  LED_STATE_PAUSED = 3,
  LED_STATE_ERROR = 4,
  LED_STATE_HEATING = 5,
  LED_STATE_COOLING = 6,
  LED_STATE_FINISHED = 7,
  LED_STATE_LEVELING = 8,
  LED_STATE_CLEANING = 9,
  LED_STATE_CALIBRATING = 10,
  LED_STATE_HOMING = 11,
  LED_STATE_COUNT = 12,
};

// Settings structure (stored in LittleFS as /settings.json)
struct LEDSettings {
  // Hardware settings
  int led_count = DEFAULT_LED_COUNT;
  int led_pin = DEFAULT_LED_PIN;

  // Custom colors for the 12 printer states (RGB values 0-255)
  struct {
    uint8_t r, g, b;
  } colors[LED_STATE_COUNT] = {
      {2, 85, 2},     // idle
      {0, 255, 0},    // printing
      {140, 0, 255},  // download
      {255, 255, 0},  // paused
      {255, 0, 0},    // error
      {255, 145, 71}, // heating
      {0, 255, 255},  // cooling
      {0, 255, 0},    // finished
      {0, 255, 0},    // leveling
      {0, 128, 128},  // cleaning
      {0, 255, 0},    // calibrating
      {0, 128, 128},  // homing
  };

  // Animation directions (1 = normal, -1 = reversed)
  int rainbow_direction = 1;
  int idle_direction = 1;
  int printing_direction = 1;
  int download_direction = 1;

  // Brightness settings (0-255)
  uint8_t global_brightness = 255;
  uint8_t night_mode_brightness = 25;
  bool night_mode_enabled = true;

  // State timeout tracking (persistent across power cycles)
  bool state_timeout_reached = false;

  // Lights control (persistent across power cycles)
  bool lights_off_override = false;

  // P1 Series Mode (prevents heating/cooling states during printing)
  bool p1_series_mode = false;

  // Idle timeout settings
  bool idle_timeout_enabled = true;
  int idle_timeout_minutes = 30;

  // WiFi credentials (empty until configured via the web UI / hotspot)
  char wifi_ssid[33] = "";
  char wifi_password[65] = "";
  char hostname[32] = "BambuTagger-GlowBuddy";

  // Fallback hotspot (active when WiFi fails, or always when ap_always_on)
  bool ap_always_on = false;
  char ap_ssid[33] = "BambuTagger-GlowBuddy";
  char ap_password[65] = "987654321";

  // MQTT credentials (Local Mode: direct to the printer)
  char mqtt_server[64] = "";
  char mqtt_password[64] = "";   // printer LAN access code
  char device_serial[32] = "";
  bool mqtt_mode_global = false; // false = local, true = global/cloud

  // Global MQTT credentials (Bambu cloud via relay)
  char global_email[128] = "";
  char global_username[32] = "";
  unsigned long token_expires_at = 0;
  unsigned long pushall_last_request = 0;
  bool has_valid_auth = false;

  // Remote Control MQTT Settings
  bool remote_control_enabled = false;
  char remote_mqtt_server[64] = "broker.hivemq.com";
  int remote_mqtt_port = 1883;
  char device_id[32] = "";
  char remote_username[32] = "";
  char remote_password[65] = "";
};

extern LEDSettings settings;

// Settings management functions
void settingsStorageInit();
void saveSettings();
void loadSettings();
void resetSettings();

// Token management functions
bool saveTokenToSPIFFS(const char *filename, const String &token);
String loadTokenFromSPIFFS(const char *filename);
void deleteTokenFromSPIFFS(const char *filename);
void saveAccessToken(const String &token);
void saveRefreshToken(const String &token);
String getAccessToken();
String getRefreshToken();
void clearAllTokens();

#endif
