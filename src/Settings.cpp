#include "Settings.h"

#include <ArduinoJson.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <nvs_flash.h>
#include <esp_partition.h>

LEDSettings settings;

namespace {

constexpr const char *NVS_NS = "btstatus";
bool s_littleFs = false;

const char *tokenKey(const char *filename) {
  if (strstr(filename, "access") != nullptr) return "access_token";
  if (strstr(filename, "refresh") != nullptr) return "refresh_token";
  return "token";
}

}  // namespace

// Use LittleFS when the flashed partition table has a SPIFFS/LittleFS data
// partition (native BambuTagger-GlowBuddy layout). When the firmware runs on the
// stock BIQU Panda Status partition table (no data/SPIFFS partition, only NVS),
// transparently fall back to NVS Preferences so WiFi/hostname/settings persist.
void settingsStorageInit() {
  const esp_partition_t *fsPart =
      esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, nullptr);
  if (fsPart != nullptr) {
    s_littleFs = LittleFS.begin(true);
    if (s_littleFs) return;
  }

  // Check whether our fallback namespace already exists before touching NVS.
  bool haveNs = false;
  {
    Preferences probe;
    haveNs = probe.begin(NVS_NS, true);
    if (haveNs) probe.end();
  }
  if (!haveNs) {
    // Stock Panda Status firmware keeps its own keys in NVS; reclaim the
    // small NVS partition once for our settings/token namespace.
    nvs_flash_erase();
    nvs_flash_init();
  }
  Serial.println("[I] Storage: LittleFS partition not found, using NVS fallback");
}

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

  String json;
  serializeJson(doc, json);
  if (s_littleFs) {
    File file = LittleFS.open("/settings.json", "w");
    if (!file) {
      Serial.println("[W] Failed to open settings file for writing");
      return;
    }
    file.print(json);
    file.close();
  } else {
    Preferences prefs;
    if (!prefs.begin(NVS_NS, false)) {
      Serial.println("[W] Failed to open NVS settings namespace");
      return;
    }
    size_t n = prefs.putString("settings", json);
    prefs.end();
    if (n == 0) {
      Serial.println("[W] Failed to write settings to NVS");
      return;
    }
  }
  Serial.println("[I] Settings saved");
}

void loadSettings() {
  String json;
  if (s_littleFs) {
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
    json = file.readString();
    file.close();
  } else {
    Preferences prefs;
    if (prefs.begin(NVS_NS, true)) {
      json = prefs.getString("settings", "");
      prefs.end();
    }
    if (json.length() == 0) {
      Serial.println("[I] NVS settings not found, using defaults");
      saveSettings();
      return;
    }
  }

  DynamicJsonDocument doc(4096);
  DeserializationError error = deserializeJson(doc, json);
  if (error) {
    Serial.printf("[W] Failed to parse settings: %s - using defaults\n", error.c_str());
    saveSettings();
    return;
  }

  settings.led_count = doc["led_count"] | DEFAULT_LED_COUNT;
  settings.led_pin = doc["led_pin"] | DEFAULT_LED_PIN;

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
  copyField(settings.hostname, sizeof(settings.hostname), doc["hostname"] | "BambuTagger-GlowBuddy");
  if (strcmp(settings.hostname, "bambuled") == 0 || strcmp(settings.hostname, "BambuTagger-Status") == 0) {
    copyField(settings.hostname, sizeof(settings.hostname), "BambuTagger-GlowBuddy");
    apMigrated = true;
  }
  settings.ap_always_on = doc["ap_always_on"] | false;
  copyField(settings.ap_ssid, sizeof(settings.ap_ssid), doc["ap_ssid"] | "BambuTagger-GlowBuddy");
  copyField(settings.ap_password, sizeof(settings.ap_password), doc["ap_password"] | "987654321");
  if (strcmp(settings.ap_ssid, "BambuLED") == 0 || strcmp(settings.ap_ssid, "BambuTagger-Status") == 0) {
    copyField(settings.ap_ssid, sizeof(settings.ap_ssid), "BambuTagger-GlowBuddy");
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
  if (s_littleFs) {
    if (LittleFS.exists("/settings.json")) LittleFS.remove("/settings.json");
  } else {
    Preferences prefs;
    if (prefs.begin(NVS_NS, false)) {
      prefs.clear();
      prefs.end();
    }
  }
  deleteTokenFromSPIFFS("/access_token.txt");
  deleteTokenFromSPIFFS("/refresh_token.txt");
  settings = LEDSettings();
}

bool saveTokenToSPIFFS(const char *filename, const String &token) {
  if (s_littleFs) {
    File file = LittleFS.open(filename, "w");
    if (!file) {
      Serial.printf("[W] Failed to open %s for writing\n", filename);
      return false;
    }
    file.print(token);
    file.close();
    return true;
  }
  Preferences prefs;
  if (!prefs.begin(NVS_NS, false)) return false;
  size_t n = prefs.putString(tokenKey(filename), token);
  prefs.end();
  return n > 0;
}

String loadTokenFromSPIFFS(const char *filename) {
  if (s_littleFs) {
    if (!LittleFS.exists(filename)) return "";
    File file = LittleFS.open(filename, "r");
    if (!file) return "";
    String token;
    token.reserve(file.size() + 1);
    while (file.available()) token += (char) file.read();
    file.close();
    return token;
  }
  Preferences prefs;
  if (!prefs.begin(NVS_NS, true)) return "";
  String token = prefs.getString(tokenKey(filename), "");
  prefs.end();
  return token;
}

void deleteTokenFromSPIFFS(const char *filename) {
  if (s_littleFs) {
    if (LittleFS.exists(filename)) LittleFS.remove(filename);
    return;
  }
  Preferences prefs;
  if (prefs.begin(NVS_NS, false)) {
    prefs.remove(tokenKey(filename));
    prefs.end();
  }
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
