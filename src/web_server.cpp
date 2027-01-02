#include "web_server.h"

#include <ArduinoJson.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <Update.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_heap_caps.h>
#include <esp_system.h>
#include <stdio.h>
#include <string.h>

#include "LEDAnimations.h"
#include "NetworkManager.h"
#include "PrinterState.h"
#include "Settings.h"
#include "logbuf.h"
#include "version.h"
#include "web_assets.h"

WebServer server(80);

namespace {

DNSServer s_dns;
volatile uint32_t s_rebootAt = 0;
bool s_dnsStarted = false;
IPAddress s_dnsIp;

struct OtaUpload {
  bool active = false;
  bool completed = false;
  bool ok = false;
  bool failed = false;
  char error[96] = "";
  size_t written = 0;
  size_t total = 0;
} s_otaUp;

void scheduleReboot(uint32_t delayMs) {
  s_rebootAt = millis() + delayMs;
  if (s_rebootAt == 0) s_rebootAt = 1;
}

void addCommonHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
}

void sendJson(int code, const JsonDocument &doc) {
  String out;
  serializeJson(doc, out);
  addCommonHeaders();
  server.sendHeader("Cache-Control", "no-store");
  server.send(code, "application/json; charset=utf-8", out);
}

void sendError(int code, const char *msg) {
  DynamicJsonDocument doc(256);
  doc["error"] = msg ? msg : "Fehler";
  sendJson(code, doc);
}

bool readJsonBody(JsonDocument &doc, String &err) {
  if (!server.hasArg("plain")) {
    err = "Leerer Request-Body";
    return false;
  }
  DeserializationError e = deserializeJson(doc, server.arg("plain"));
  if (e) {
    err = "Ungültiges JSON";
    return false;
  }
  return true;
}

void copyStr(char *dst, size_t dstLen, const char *src) { strlcpy(dst, src ? src : "", dstLen); }

bool validHostname(const char *s) {
  size_t n = strlen(s);
  if (n < 3 || n > 31) return false;
  if (!((s[0] >= 'a' && s[0] <= 'z') || (s[0] >= 'A' && s[0] <= 'Z'))) return false;
  for (size_t i = 1; i < n; i++) {
    char c = s[i];
    if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-')) return false;
  }
  return true;
}

void fillMetaJson(JsonObject o) {
  o["name"] = STATUS_NAME;
  o["version"] = STATUS_VERSION;
  o["build"] = String(__DATE__) + " " + __TIME__;
  char chip[56];
  snprintf(chip, sizeof(chip), "%s rev %d", ESP.getChipModel(), (int) ESP.getChipRevision());
  o["chip"] = chip;
  uint64_t mac = ESP.getEfuseMac();
  char macStr[18];
  snprintf(macStr, sizeof(macStr), "%02X:%02X:%02X:%02X:%02X:%02X", (unsigned) ((mac >> 40) & 0xFF),
           (unsigned) ((mac >> 32) & 0xFF), (unsigned) ((mac >> 24) & 0xFF), (unsigned) ((mac >> 16) & 0xFF),
           (unsigned) ((mac >> 8) & 0xFF), (unsigned) (mac & 0xFF));
  o["mac"] = macStr;
  o["uptimeSec"] = millis() / 1000UL;
  o["heapFree"] = ESP.getFreeHeap();
  o["heapTotal"] = ESP.getHeapSize();
  o["psramFree"] = ESP.getFreePsram();
  o["psramTotal"] = ESP.getPsramSize();
  uint32_t sketch = ESP.getSketchSize();
  o["flashUsed"] = sketch;
  o["flashTotal"] = sketch + ESP.getFreeSketchSpace();
}

void fillLedJson(const LEDSettings &cfg, JsonObject o) {
  o["ledCount"] = cfg.led_count;
  o["ledPin"] = cfg.led_pin;
  o["brightness"] = cfg.global_brightness;
  o["nightModeEnabled"] = cfg.night_mode_enabled;
  o["nightModeBrightness"] = cfg.night_mode_brightness;
  o["lightsEnabled"] = !cfg.lights_off_override;
  o["p1SeriesMode"] = cfg.p1_series_mode;
  o["idleTimeoutEnabled"] = cfg.idle_timeout_enabled;
  o["idleTimeoutMinutes"] = cfg.idle_timeout_minutes;
  JsonArray colors = o.createNestedArray("colors");
  for (int i = 0; i < LED_STATE_COUNT; i++) {
    JsonObject c = colors.createNestedObject();
    c["r"] = cfg.colors[i].r;
    c["g"] = cfg.colors[i].g;
    c["b"] = cfg.colors[i].b;
  }
  JsonObject dir = o.createNestedObject("directions");
  dir["rainbow"] = cfg.rainbow_direction > 0;
  dir["idle"] = cfg.idle_direction > 0;
  dir["printing"] = cfg.printing_direction > 0;
  dir["download"] = cfg.download_direction > 0;
}

void fillPrinterConfigJson(const LEDSettings &cfg, JsonObject o) {
  o["mode"] = cfg.mqtt_mode_global ? "global" : "local";
  o["host"] = cfg.mqtt_server;
  o["serial"] = cfg.device_serial;
  o["accessCodeSet"] = cfg.mqtt_password[0] != '\0';
  o["email"] = cfg.global_email;
  o["username"] = cfg.global_username;
  o["hasToken"] = getAccessToken().length() > 0;
  o["hasValidAuth"] = cfg.has_valid_auth;
  o["tokenExpired"] = isTokenExpired();
  JsonObject remote = o.createNestedObject("remote");
  remote["enabled"] = cfg.remote_control_enabled;
  remote["server"] = cfg.remote_mqtt_server;
  remote["port"] = cfg.remote_mqtt_port;
  remote["deviceId"] = cfg.device_id;
  remote["username"] = cfg.remote_username;
  remote["passwordSet"] = cfg.remote_password[0] != '\0';
  remote["connected"] = remoteControlClient.connected();
  JsonObject topics = remote.createNestedObject("topics");
  topics["command"] = getRemoteCommandTopic();
  topics["status"] = getRemoteStatusTopic();
  topics["ack"] = getRemoteAckTopic();
  topics["printer"] = getRemotePrinterStatusTopic();
}

void fillWifiConfigJson(const LEDSettings &cfg, JsonObject o) {
  o["ssid"] = cfg.wifi_ssid;
  o["passSet"] = cfg.wifi_password[0] != '\0';
  o["hostname"] = cfg.hostname;
  o["apAlwaysOn"] = cfg.ap_always_on;
  o["apSsid"] = cfg.ap_ssid;
  o["apPassSet"] = cfg.ap_password[0] != '\0';
}

void fillConfigJson(const LEDSettings &cfg, JsonObject root) {
  fillLedJson(cfg, root.createNestedObject("led"));
  fillPrinterConfigJson(cfg, root.createNestedObject("printer"));
  fillWifiConfigJson(cfg, root.createNestedObject("wifi"));
}

void fillStatusJson(JsonDocument &doc) {
  LEDSettings cfg = settings;
  PrinterState pr;
  {
    if (printerStateMutex && xSemaphoreTake(printerStateMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      pr = printer_state;
      xSemaphoreGive(printerStateMutex);
    } else {
      pr = printer_state;
    }
  }

  JsonObject root = doc.to<JsonObject>();
  fillMetaJson(root.createNestedObject("meta"));

  bool sta = WiFi.status() == WL_CONNECTED;
  bool ap = (WiFi.getMode() & WIFI_AP) && WiFi.softAPIP() != IPAddress(0, 0, 0, 0);
  JsonObject n = root.createNestedObject("network");
  n["mode"] = sta && ap ? "ap_sta" : sta ? "sta" : ap ? "ap" : "offline";
  n["staConnected"] = sta;
  n["ssid"] = sta ? WiFi.SSID() : String(cfg.wifi_ssid);
  n["ip"] = sta ? WiFi.localIP().toString() : String("");
  n["rssi"] = sta ? WiFi.RSSI() : 0;
  n["hostname"] = cfg.hostname;
  n["apActive"] = ap;
  n["apSsid"] = cfg.ap_ssid;
  n["apIp"] = ap ? WiFi.softAPIP().toString() : String("");
  n["apClients"] = ap ? (int) WiFi.softAPgetStationNum() : 0;

  bool token = getAccessToken().length() > 0;
  bool configured = cfg.mqtt_mode_global ? (cfg.device_serial[0] != '\0' && (token || cfg.has_valid_auth))
                                         : (cfg.mqtt_server[0] != '\0' && cfg.device_serial[0] != '\0');
  JsonObject p = root.createNestedObject("printer");
  p["configured"] = configured;
  p["link"] = pr.is_connected ? "connected" : configured ? "connecting" : "disabled";
  p["isConnected"] = pr.is_connected;
  p["mqttConnected"] = client.connected();
  p["remoteConnected"] = remoteControlClient.connected();
  p["status"] = pr.status;
  p["rawGcodeState"] = pr.raw_gcode_state;
  p["progress"] = pr.progress;
  p["downloadProgress"] = pr.download_progress;
  p["remainingTime"] = pr.remaining_time;
  p["bedTemp"] = pr.bed_temp;
  p["nozzleTemp"] = pr.nozzle_temp;
  p["targetBedTemp"] = pr.target_bed_temp;
  p["targetNozzleTemp"] = pr.target_nozzle_temp;
  p["isHeating"] = pr.is_heating;
  p["isCooling"] = pr.is_cooling;
  p["currentLayer"] = pr.current_layer;
  p["totalLayers"] = pr.total_layers;
  p["hasError"] = pr.has_error;
  p["errorMessage"] = pr.error_message;
  p["filename"] = pr.filename;
  p["updatedAgoSec"] = pr.is_connected ? (int32_t) ((millis() - lastMQTTupdate) / 1000UL) : -1;
  p["mqttMode"] = cfg.mqtt_mode_global ? "global" : "local";

  fillLedJson(cfg, root.createNestedObject("led"));
  root["preview"] = led_preview_state[0] ? led_preview_state : nullptr;

  JsonObject ota = root.createNestedObject("ota");
  ota["active"] = s_otaUp.active;
  ota["progress"] = s_otaUp.active && s_otaUp.total > 0 ? (int) (s_otaUp.written * 100 / s_otaUp.total) : 0;
  ota["error"] = s_otaUp.error;

  root["nowMs"] = millis();
}

// ---- asset serving ---------------------------------------------------------

void serveAsset(const WebAsset *asset) {
  addCommonHeaders();
  server.sendHeader("Content-Encoding", "gzip");
  server.sendHeader("Vary", "Accept-Encoding");
  server.sendHeader("Cache-Control", "no-cache");
  server.send_P(200, asset->content_type, (const char *) asset->data, asset->length);
}

bool isCaptiveProbe(const String &uri) {
  static const char *probes[] = {"/generate_204", "/gen_204", "/hotspot-detect.html", "/library/test/success.html",
                                 "/connecttest.txt", "/ncsi.txt", "/fwlink", "/redirect", "/canonical.html",
                                 "/success.txt", "/mobile/status.php"};
  for (const char *p : probes) {
    if (uri == p) return true;
  }
  return false;
}

// ---- API: meta / status / config / logs -------------------------------------

void handleMeta() {
  DynamicJsonDocument doc(1024);
  fillMetaJson(doc.to<JsonObject>());
  sendJson(200, doc);
}

void handleStatus() {
  DynamicJsonDocument doc(4096);
  fillStatusJson(doc);
  sendJson(200, doc);
}

void handleGetConfig() {
  LEDSettings cfg = settings;
  DynamicJsonDocument doc(4096);
  fillConfigJson(cfg, doc.to<JsonObject>());
  sendJson(200, doc);
}

void handleLogs() {
  const size_t maxRecs = 80;
  LogRecord *recs = (LogRecord *) malloc(sizeof(LogRecord) * maxRecs);
  if (!recs) return sendError(500, "Nicht genügend Speicher für das Protokoll.");
  size_t n = logSnapshot(recs, maxRecs);
  DynamicJsonDocument doc(16384);
  JsonArray lines = doc.createNestedArray("lines");
  for (size_t i = 0; i < n; i++) {
    JsonObject l = lines.createNestedObject();
    l["t"] = (double) recs[i].ms / 1000.0;
    char lvl[2] = {recs[i].level, 0};
    l["level"] = lvl;
    l["msg"] = String(recs[i].msg);
  }
  free(recs);
  sendJson(200, doc);
}

void applyLightsToggle(bool enabled) {
  if (enabled && settings.lights_off_override) {
    lights_turning_on = true;
    lights_turning_off = false;
    lights_animation_start = millis();
    lights_animation_progress = 0;
    LOG_I("Lights ON animation started");
  } else if (!enabled && !settings.lights_off_override) {
    captureCurrentFrame();
    lights_turning_off = true;
    lights_turning_on = false;
    lights_animation_start = millis();
    lights_animation_progress = 0;
    LOG_I("Lights OFF animation started");
  }
}

void sendConfigResponse(bool rebootRequired) {
  DynamicJsonDocument doc(6144);
  JsonObject root = doc.to<JsonObject>();
  LEDSettings cfg = settings;
  fillConfigJson(cfg, root.createNestedObject("config"));
  root["rebootRequired"] = rebootRequired;
  sendJson(200, doc);
}

void handlePutLed() {
  DynamicJsonDocument body(4096);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  if (!body.is<JsonObject>()) return sendError(400, "Ungültiger Request");

  bool reboot = false;
  bool ledChanged = false;

  if (body.containsKey("colors")) {
    JsonArray colors = body["colors"];
    if (!colors.isNull() && colors.size() == LED_STATE_COUNT) {
      for (int i = 0; i < LED_STATE_COUNT; i++) {
        JsonObject c = colors[i];
        settings.colors[i].r = (uint8_t) constrain((int) (c["r"] | 0), 0, 255);
        settings.colors[i].g = (uint8_t) constrain((int) (c["g"] | 0), 0, 255);
        settings.colors[i].b = (uint8_t) constrain((int) (c["b"] | 0), 0, 255);
      }
      ledChanged = true;
    }
  }
  if (body.containsKey("directions")) {
    JsonObject d = body["directions"];
    if (d.containsKey("rainbow")) settings.rainbow_direction = d["rainbow"].as<bool>() ? 1 : -1;
    if (d.containsKey("idle")) settings.idle_direction = d["idle"].as<bool>() ? 1 : -1;
    if (d.containsKey("printing")) settings.printing_direction = d["printing"].as<bool>() ? 1 : -1;
    if (d.containsKey("download")) settings.download_direction = d["download"].as<bool>() ? 1 : -1;
    ledChanged = true;
  }
  if (body.containsKey("brightness")) {
    settings.global_brightness = (uint8_t) constrain((int) body["brightness"].as<int>(), 1, 255);
    ledChanged = true;
  }
  if (body.containsKey("nightModeBrightness")) {
    settings.night_mode_brightness = (uint8_t) constrain((int) body["nightModeBrightness"].as<int>(), 1, 255);
    ledChanged = true;
  }
  if (body.containsKey("nightModeEnabled")) {
    settings.night_mode_enabled = body["nightModeEnabled"].as<bool>();
    ledChanged = true;
  }
  if (body.containsKey("p1SeriesMode")) {
    settings.p1_series_mode = body["p1SeriesMode"].as<bool>();
    ledChanged = true;
  }
  if (body.containsKey("idleTimeoutEnabled")) {
    settings.idle_timeout_enabled = body["idleTimeoutEnabled"].as<bool>();
    ledChanged = true;
  }
  if (body.containsKey("idleTimeoutMinutes")) {
    int m = body["idleTimeoutMinutes"].as<int>();
    if (m < 1 || m > 120) return sendError(400, "Timeout muss zwischen 1 und 120 Minuten liegen.");
    settings.idle_timeout_minutes = m;
    ledChanged = true;
  }
  if (body.containsKey("ledCount")) {
    int c = body["ledCount"].as<int>();
    if (c < 1 || c > 300) return sendError(400, "LED-Anzahl muss zwischen 1 und 300 liegen.");
    if (settings.led_count != c) {
      settings.led_count = c;
      reboot = true;
      ledChanged = true;
    }
  }
  if (body.containsKey("ledPin")) {
    int pin = body["ledPin"].as<int>();
    if (pin < 0 || pin > 48 || pin == 6 || pin == 7 || pin == 8 || pin == 9 || pin == 10 || pin == 11) {
      return sendError(400, "Ungültiger GPIO-Pin.");
    }
    if (settings.led_pin != pin) {
      settings.led_pin = pin;
      reboot = true;
      ledChanged = true;
    }
  }
  if (body.containsKey("lightsEnabled") && !body["lightsEnabled"].isNull()) {
    bool enabled = body["lightsEnabled"].as<bool>();
    applyLightsToggle(enabled);
    ledChanged = true;
  }
  if (ledChanged) {
    saveSettings();
    LOG_I("LED config updated");
  }
  if (reboot) {
    LOG_I("LED hardware changed - rebooting in 1 s");
    scheduleReboot(1000);
  }
  sendConfigResponse(reboot);
}

void handlePutPrinter() {
  DynamicJsonDocument body(2048);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  if (!body.is<JsonObject>()) return sendError(400, "Ungültiger Request");

  LEDSettings prev = settings;
  bool printerChanged = false;

  if (body.containsKey("mode")) {
    const char *mode = body["mode"] | "";
    if (strcmp(mode, "local") == 0) {
      settings.mqtt_mode_global = false;
      printerChanged = true;
    } else if (strcmp(mode, "global") == 0) {
      settings.mqtt_mode_global = true;
      printerChanged = true;
    } else {
      return sendError(400, "Unbekannter MQTT-Modus.");
    }
  }
  if (body.containsKey("host")) {
    const char *host = body["host"] | "";
    if (strlen(host) >= sizeof(settings.mqtt_server) || strchr(host, ' ') != nullptr)
      return sendError(400, "Ungültige Drucker-IP / Hostname.");
    copyStr(settings.mqtt_server, sizeof(settings.mqtt_server), host);
    printerChanged = true;
  }
  if (body.containsKey("accessCode")) {
    const char *code = body["accessCode"] | "";
    if (code[0] != '\0' && (strlen(code) < 4 || strlen(code) >= sizeof(settings.mqtt_password)))
      return sendError(400, "Ungültiger Zugangscode.");
    if (code[0] != '\0') copyStr(settings.mqtt_password, sizeof(settings.mqtt_password), code);
  }
  if (body.containsKey("serial")) {
    const char *serial = body["serial"] | "";
    if (strlen(serial) >= sizeof(settings.device_serial)) return sendError(400, "Seriennummer ist zu lang.");
    copyStr(settings.device_serial, sizeof(settings.device_serial), serial);
    for (char *p = settings.device_serial; *p; p++) {
      if (*p >= 'a' && *p <= 'z') *p = (char) (*p - 'a' + 'A');
    }
    printerChanged = true;
  }
  if (body.containsKey("email")) {
    const char *email = body["email"] | "";
    if (strlen(email) >= sizeof(settings.global_email)) return sendError(400, "E-Mail-Adresse ist zu lang.");
    copyStr(settings.global_email, sizeof(settings.global_email), email);
  }
  if (body.containsKey("username")) {
    const char *username = body["username"] | "";
    if (strlen(username) >= sizeof(settings.global_username)) return sendError(400, "Benutzername ist zu lang.");
    copyStr(settings.global_username, sizeof(settings.global_username), username);
  }
  if (body.containsKey("remote")) {
    JsonObject r = body["remote"];
    if (r.containsKey("enabled")) settings.remote_control_enabled = r["enabled"].as<bool>();
    if (r.containsKey("server")) {
      const char *s = r["server"] | "";
      if (strlen(s) >= sizeof(settings.remote_mqtt_server)) return sendError(400, "Remote-MQTT-Server ist zu lang.");
      copyStr(settings.remote_mqtt_server, sizeof(settings.remote_mqtt_server), s);
    }
    if (r.containsKey("port")) {
      int port = r["port"].as<int>();
      if (port < 1 || port > 65535) return sendError(400, "Ungültiger MQTT-Port.");
      settings.remote_mqtt_port = port;
    }
    if (r.containsKey("deviceId")) {
      const char *id = r["deviceId"] | "";
      if (strlen(id) >= sizeof(settings.device_id)) return sendError(400, "Device-ID ist zu lang.");
      copyStr(settings.device_id, sizeof(settings.device_id), id);
    }
    if (r.containsKey("username")) {
      const char *u = r["username"] | "";
      if (strlen(u) >= sizeof(settings.remote_username)) return sendError(400, "Benutzername ist zu lang.");
      copyStr(settings.remote_username, sizeof(settings.remote_username), u);
    }
    if (r.containsKey("password")) {
      const char *pw = r["password"] | "";
      if (pw[0] != '\0') copyStr(settings.remote_password, sizeof(settings.remote_password), pw);
    }
    printerChanged = true;
  }

  bool mqttChanged = settings.mqtt_mode_global != prev.mqtt_mode_global ||
                     strcmp(settings.mqtt_server, prev.mqtt_server) != 0 ||
                     strcmp(settings.mqtt_password, prev.mqtt_password) != 0 ||
                     strcmp(settings.device_serial, prev.device_serial) != 0;
  if (printerChanged) saveSettings();

  bool reboot = mqttChanged;
  if (reboot) {
    LOG_I("Printer config changed - rebooting in 1 s");
    scheduleReboot(1000);
  } else if (printerChanged && settings.remote_control_enabled) {
    remoteControlClient.setServer(settings.remote_mqtt_server, settings.remote_mqtt_port);
    reconnectRemoteControl();
  } else if (printerChanged) {
    remoteControlClient.disconnect();
  }
  sendConfigResponse(reboot);
}

void handleAuthLogin() {
  DynamicJsonDocument body(512);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  String email = body["email"] | "";
  String password = body["password"] | "";
  if (email.length() == 0 || password.length() == 0) return sendError(400, "E-Mail und Passwort erforderlich.");
  copyStr(settings.global_email, sizeof(settings.global_email), email.c_str());
  AuthResult result = performInitialLogin(email, password);
  bool hasToken = result.accessToken.length() > 0;
  if (result.success && hasToken) {
    saveAccessToken(result.accessToken);
    saveRefreshToken(result.refreshToken);
    settings.token_expires_at = (millis() / 1000) + result.expiresIn;
    settings.has_valid_auth = true;
  }
  saveSettings();
  DynamicJsonDocument resp(512);
  resp["success"] = result.success;
  resp["error"] = result.error;
  resp["hasTokens"] = hasToken;
  resp["needVerify"] = result.success && !hasToken;
  sendJson(200, resp);
}

void handleAuthVerify() {
  DynamicJsonDocument body(512);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  String email = body["email"] | "";
  String code = body["code"] | "";
  if (email.length() == 0 || code.length() == 0) return sendError(400, "E-Mail und Code erforderlich.");
  AuthResult result = performVerificationLogin(email, code);
  bool hasToken = result.accessToken.length() > 0;
  if (result.success && hasToken) {
    copyStr(settings.global_email, sizeof(settings.global_email), email.c_str());
    saveAccessToken(result.accessToken);
    saveRefreshToken(result.refreshToken);
    settings.token_expires_at = (millis() / 1000) + result.expiresIn;
    settings.has_valid_auth = true;
    saveSettings();
  }
  DynamicJsonDocument resp(512);
  resp["success"] = result.success;
  resp["error"] = result.error;
  resp["hasTokens"] = hasToken;
  sendJson(200, resp);
}

void handleAuthRenew() {
  DynamicJsonDocument body(512);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  String email = body["email"] | "";
  String password = body["password"] | "";
  if (email.length() == 0 || password.length() == 0) return sendError(400, "E-Mail und Passwort erforderlich.");
  AuthResult result = performInitialLogin(email, password);
  if (result.success && result.accessToken.length() > 0) {
    saveAccessToken(result.accessToken);
    saveRefreshToken(result.refreshToken);
    settings.token_expires_at = (millis() / 1000) + result.expiresIn;
    settings.has_valid_auth = true;
    saveSettings();
  }
  DynamicJsonDocument resp(512);
  resp["success"] = result.success;
  resp["error"] = result.error;
  resp["hasTokens"] = result.accessToken.length() > 0;
  sendJson(200, resp);
}

void handlePutWifi() {
  DynamicJsonDocument body(1024);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  if (!body.is<JsonObject>()) return sendError(400, "Ungültiger Request");

  bool changed = false;
  if (body.containsKey("ssid")) {
    const char *ssid = body["ssid"] | "";
    if (strlen(ssid) > 32) return sendError(400, "WLAN-Name ist zu lang.");
    if (strcmp(settings.wifi_ssid, ssid) != 0) {
      copyStr(settings.wifi_ssid, sizeof(settings.wifi_ssid), ssid);
      changed = true;
    }
  }
  if (body.containsKey("pass")) {
    const char *pass = body["pass"] | "";
    if (strlen(pass) >= sizeof(settings.wifi_password)) return sendError(400, "WLAN-Passwort ist zu lang.");
    if (pass[0] != '\0' && strcmp(settings.wifi_password, pass) != 0) {
      copyStr(settings.wifi_password, sizeof(settings.wifi_password), pass);
      changed = true;
    }
  }
  if (body.containsKey("hostname")) {
    const char *hn = body["hostname"] | "";
    if (hn[0] != '\0' && strcmp(settings.hostname, hn) != 0) {
      if (!validHostname(hn))
        return sendError(400, "Ungültiger Hostname: 3–31 Zeichen, Buchstaben/Ziffern/Bindestriche, Beginn mit Buchstabe.");
      copyStr(settings.hostname, sizeof(settings.hostname), hn);
      changed = true;
    }
  }
  if (changed) {
    saveSettings();
    LOG_I("WiFi config updated (ssid=%s) - rebooting", settings.wifi_ssid);
    scheduleReboot(900);
  }
  sendConfigResponse(changed);
}

void handlePutAp() {
  DynamicJsonDocument body(1024);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  if (!body.is<JsonObject>()) return sendError(400, "Ungültiger Request");

  if (body.containsKey("apAlwaysOn")) settings.ap_always_on = body["apAlwaysOn"].as<bool>();
  if (body.containsKey("apSsid")) {
    const char *apSsid = body["apSsid"] | "";
    size_t len = strlen(apSsid);
    if (len < 8 || len > 32) return sendError(400, "Hotspot-Name muss 8–32 Zeichen lang sein.");
    copyStr(settings.ap_ssid, sizeof(settings.ap_ssid), apSsid);
  }
  if (body.containsKey("apPass")) {
    const char *apPass = body["apPass"] | "";
    if (apPass[0] != '\0') {
      size_t len = strlen(apPass);
      if (len < 8 || len >= sizeof(settings.ap_password))
        return sendError(400, "Hotspot-Passwort muss 8–64 Zeichen lang sein.");
      copyStr(settings.ap_password, sizeof(settings.ap_password), apPass);
    }
  }
  saveSettings();
  LOG_I("Hotspot config updated - rebooting");
  scheduleReboot(1000);
  sendConfigResponse(true);
}

// ---- API: scanning / preview / lights ---------------------------------------

struct WifiScanItem {
  char ssid[33];
  int rssi;
  int auth;
  int channel;
};

void handleWifiScan() {
  DynamicJsonDocument doc(6144);
  JsonArray arr = doc.createNestedArray("networks");
  int n = WiFi.scanNetworks(false, true);
  WifiScanItem items[32];
  size_t count = 0;
  for (int i = 0; i < n; i++) {
    String ssid = WiFi.SSID(i);
    if (ssid.length() == 0 || ssid.length() > 32) continue;
    int rssi = WiFi.RSSI(i);
    int found = -1;
    for (size_t k = 0; k < count; k++) {
      if (strcmp(items[k].ssid, ssid.c_str()) == 0) {
        found = (int) k;
        break;
      }
    }
    if (found >= 0) {
      if (rssi > items[found].rssi) items[found].rssi = rssi;
      continue;
    }
    if (count >= 32) continue;
    WifiScanItem &it = items[count++];
    memset(&it, 0, sizeof(it));
    strlcpy(it.ssid, ssid.c_str(), sizeof(it.ssid));
    it.rssi = rssi;
    it.auth = (int) WiFi.encryptionType(i);
    it.channel = WiFi.channel(i);
  }
  WiFi.scanDelete();
  for (size_t i = 1; i < count; i++) {
    WifiScanItem key = items[i];
    int j = (int) i - 1;
    while (j >= 0 && items[j].rssi < key.rssi) {
      items[j + 1] = items[j];
      j--;
    }
    items[j + 1] = key;
  }
  for (size_t i = 0; i < count; i++) {
    JsonObject o = arr.createNestedObject();
    o["ssid"] = items[i].ssid;
    o["rssi"] = items[i].rssi;
    o["auth"] = items[i].auth;
    o["channel"] = items[i].channel;
  }
  LOG_I("WiFi scan: %d networks (%u unique)", n, (unsigned) count);
  sendJson(200, doc);
}

const char *PREVIEW_STATES[] = {"idle",  "printing", "paused",  "downloading", "heating",
                                "cooling", "finished", "error",   "recoverable_error",
                                "leveling", "cleaning", "calibrating", "homing", "auto_off"};

void handlePreview() {
  DynamicJsonDocument body(256);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  const char *state = body["state"] | "";
  char next[24] = "";
  if (state[0] != '\0' && strcmp(state, "null") != 0) {
    bool valid = false;
    for (const char *s : PREVIEW_STATES) {
      if (strcmp(s, state) == 0) {
        valid = true;
        break;
      }
    }
    if (!valid || strlen(state) >= sizeof(next)) return sendError(400, "Unbekannter Vorschauzustand");
    strlcpy(next, state, sizeof(next));
  }
  setLedPreviewState(next);
  LOG_I("Preview state: %s", next[0] ? next : "(live)");
  DynamicJsonDocument doc(64);
  doc["ok"] = true;
  sendJson(200, doc);
}

void handleLights() {
  DynamicJsonDocument body(256);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  if (!body.containsKey("enabled")) return sendError(400, "enabled fehlt.");
  bool enabled = body["enabled"].as<bool>();
  applyLightsToggle(enabled);
  DynamicJsonDocument doc(128);
  doc["ok"] = true;
  doc["lightsEnabled"] = !settings.lights_off_override;
  sendJson(200, doc);
}

// ---- OTA --------------------------------------------------------------------

void failOta(const char *msg) {
  if (msg && msg[0])
    strlcpy(s_otaUp.error, msg, sizeof(s_otaUp.error));
  else
    strlcpy(s_otaUp.error, "Update fehlgeschlagen", sizeof(s_otaUp.error));
  s_otaUp.failed = true;
  s_otaUp.ok = false;
  s_otaUp.active = false;
  LOG_E("OTA failed: %s", s_otaUp.error);
}

void handleOtaUpload() {
  HTTPUpload &up = server.upload();
  switch (up.status) {
    case UPLOAD_FILE_START: {
      memset(&s_otaUp, 0, sizeof(s_otaUp));
      s_otaUp.active = true;
      int contentLen = server.clientContentLength();
      s_otaUp.total = contentLen > 600 ? (size_t) contentLen - 400 : 0;
      if (!Update.begin(UPDATE_SIZE_UNKNOWN)) {
        failOta(Update.errorString());
        return;
      }
      LOG_I("OTA upload started (HTTP body %d bytes)", contentLen);
      break;
    }
    case UPLOAD_FILE_WRITE: {
      if (!s_otaUp.active || s_otaUp.failed) return;
      size_t written = Update.write(up.buf, up.currentSize);
      if (written != up.currentSize) {
        Update.abort();
        failOta(Update.errorString());
        return;
      }
      s_otaUp.written += written;
      break;
    }
    case UPLOAD_FILE_END: {
      s_otaUp.completed = true;
      if (s_otaUp.failed) {
        Update.abort();
        s_otaUp.active = false;
        return;
      }
      if (s_otaUp.written == 0) {
        Update.abort();
        failOta("Die Firmware-Datei ist leer.");
        return;
      }
      if (!Update.end(true)) {
        failOta(Update.errorString());
        return;
      }
      s_otaUp.active = false;
      s_otaUp.ok = true;
      LOG_I("OTA image verified and written (%u bytes)", (unsigned) s_otaUp.written);
      break;
    }
    case UPLOAD_FILE_ABORTED: {
      s_otaUp.completed = true;
      Update.abort();
      if (!s_otaUp.failed) failOta("Upload wurde abgebrochen.");
      break;
    }
    default:
      break;
  }
}

void handleOtaPost() {
  if (!s_otaUp.completed) return sendError(400, "Keine Firmware-Datei empfangen.");
  bool ok = s_otaUp.ok;
  char err[96];
  strlcpy(err, s_otaUp.error, sizeof(err));
  s_otaUp.completed = false;
  if (!ok) return sendError(400, err[0] ? err : "Update fehlgeschlagen");
  DynamicJsonDocument doc(64);
  doc["ok"] = true;
  sendJson(200, doc);
  LOG_I("OTA successful - rebooting in 1.2 s");
  scheduleReboot(1200);
}

// ---- GitHub release OTA -----------------------------------------------------

struct GhReleaseInfo {
  bool ok = false;
  String tag;
  String url;
  int size = 0;
  bool update = false;
  String error;
};

static bool releaseVerNewer(const String &a, const String &b) {
  int va[3] = {0, 0, 0}, vb[3] = {0, 0, 0};
  auto parse = [](const String &s, int out[3]) {
    int comp = 0;
    for (size_t i = 0; i < s.length() && comp < 3; i++) {
      char c = s[i];
      if (c == '.') comp++;
      else if (c >= '0' && c <= '9') out[comp] = out[comp] * 10 + (c - '0');
    }
  };
  parse(a, va);
  parse(b, vb);
  for (int i = 0; i < 3; i++) {
    if (va[i] != vb[i]) return va[i] > vb[i];
  }
  return false;
}

static GhReleaseInfo ghFetchLatestRelease() {
  GhReleaseInfo r;
#if defined(STATUS_HW_BIQU)
  static const char *fwAsset = "firmware-biqu.bin";
#else
  static const char *fwAsset = "firmware.bin";
#endif
  if (WiFi.status() != WL_CONNECTED) {
    r.error = "Keine WLAN-Verbindung.";
    return r;
  }
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(12000);
  http.setFollowRedirects(HTTPC_FORCE_FOLLOW_REDIRECTS);
  if (!http.begin(client, "https://api.github.com/repos/VID-PRO/BambuTagger-GlowBuddy/releases/latest")) {
    r.error = "GitHub-Verbindung fehlgeschlagen.";
    return r;
  }
  http.addHeader("User-Agent", "BambuTagger-GlowBuddy");
  http.addHeader("Accept", "application/vnd.github+json");
  int code = http.GET();
  if (code != 200) {
    r.error = String("GitHub API HTTP ") + code;
    http.end();
    return r;
  }
  DynamicJsonDocument filter(256);
  filter["tag_name"] = true;
  JsonObject fa = filter.createNestedArray("assets").createNestedObject();
  fa["name"] = true;
  fa["browser_download_url"] = true;
  fa["size"] = true;
  DynamicJsonDocument doc(8192);
  DeserializationError err = deserializeJson(doc, http.getStream(), DeserializationOption::Filter(filter));
  http.end();
  if (err) {
    r.error = String("JSON: ") + err.c_str();
    return r;
  }
  String tag = doc["tag_name"] | "";
  if (tag.startsWith("v") || tag.startsWith("V")) tag = tag.substring(1);
  if (!tag.length()) {
    r.error = "Kein Release-Tag gefunden.";
    return r;
  }
  for (JsonObject asset : doc["assets"].as<JsonArray>()) {
    String name = asset["name"] | "";
    if (name == fwAsset) {
      r.url = asset["browser_download_url"] | "";
      r.size = asset["size"] | 0;
      break;
    }
  }
  if (!r.url.length()) {
    r.error = String("Release enthaelt keine ") + fwAsset + ".";
    return r;
  }
  String cur = STATUS_VERSION;
  if (cur.startsWith("v") || cur.startsWith("V")) cur = cur.substring(1);
  r.tag = tag;
  r.ok = true;
  r.update = releaseVerNewer(tag, cur);
  return r;
}

void handleOtaCheck() {
  GhReleaseInfo info = ghFetchLatestRelease();
  DynamicJsonDocument doc(512);
  doc["current"] = String("v") + STATUS_VERSION;
  if (!info.ok) {
    doc["ok"] = false;
    doc["error"] = info.error;
    return sendJson(200, doc);
  }
  doc["ok"] = true;
  doc["latest"] = info.tag;
  doc["update"] = info.update;
  doc["size"] = info.size;
  sendJson(200, doc);
}

void handleOtaGithub() {
  GhReleaseInfo info = ghFetchLatestRelease();
  if (!info.ok) return sendError(502, info.error.c_str());
  if (!info.update) return sendError(409, "Bereits aktuell.");

  memset(&s_otaUp, 0, sizeof(s_otaUp));
  s_otaUp.active = true;
  s_otaUp.total = info.size > 0 ? (size_t)info.size : 0;
  LOG_I("OTA GitHub update started: %s (%d bytes)", info.tag.c_str(), info.size);

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(20000);
  http.setFollowRedirects(HTTPC_FORCE_FOLLOW_REDIRECTS);
  if (!http.begin(client, info.url)) {
    failOta("Download-Verbindung fehlgeschlagen");
    return sendError(502, s_otaUp.error);
  }
  http.addHeader("User-Agent", "BambuTagger-GlowBuddy");
  int code = http.GET();
  if (code != 200) {
    http.end();
    char msg[64];
    snprintf(msg, sizeof(msg), "Download-Fehler (HTTP %d)", code);
    failOta(msg);
    return sendError(502, s_otaUp.error);
  }
  int contentSize = http.getSize();
  if (s_otaUp.total == 0 && contentSize > 0) s_otaUp.total = (size_t)contentSize;
  if (!Update.begin(s_otaUp.total > 0 ? s_otaUp.total : UPDATE_SIZE_UNKNOWN)) {
    http.end();
    failOta(Update.errorString());
    return sendError(500, s_otaUp.error);
  }
  WiFiClient *stream = http.getStreamPtr();
  uint8_t *buf = (uint8_t *)malloc(1024);
  if (!buf) {
    http.end();
    Update.abort();
    failOta("Speicherreservierung fehlgeschlagen");
    return sendError(500, s_otaUp.error);
  }
  bool writeOk = true;
  const uint32_t t0 = millis();
  while (http.connected() && (contentSize <= 4 || s_otaUp.written < (size_t)contentSize)) {
    if (millis() - t0 > 120000UL) { writeOk = false; break; }
    int avail = stream->available();
    if (avail > 0) {
      int toRead = avail > 1024 ? 1024 : avail;
      int n = stream->readBytes(buf, toRead);
      if (n <= 0) break;
      if (Update.write(buf, n) != (size_t)n) {
        writeOk = false;
        failOta(Update.errorString());
        break;
      }
      s_otaUp.written += (size_t)n;
    } else {
      delay(2);
    }
    if (contentSize <= 4 && !http.connected()) break;
  }
  free(buf);
  http.end();

  if (!writeOk || s_otaUp.written == 0) {
    Update.abort();
    if (!s_otaUp.failed) failOta("Download abgebrochen");
    return sendError(500, s_otaUp.error);
  }
  if (!Update.end(true)) {
    failOta(Update.errorString());
    return sendError(500, s_otaUp.error);
  }
  s_otaUp.active = false;
  s_otaUp.ok = true;
  DynamicJsonDocument doc(128);
  doc["ok"] = true;
  doc["tag"] = info.tag;
  sendJson(200, doc);
  LOG_I("OTA GitHub update successful (%s) - rebooting in 1.2 s", info.tag.c_str());
  scheduleReboot(1200);
}

// ---- System -----------------------------------------------------------------

void handleReboot() {
  DynamicJsonDocument doc(64);
  doc["ok"] = true;
  sendJson(200, doc);
  LOG_I("Reboot requested via web UI");
  scheduleReboot(700);
}

void handleReset() {
  DynamicJsonDocument body(256);
  String err;
  if (!readJsonBody(body, err)) return sendError(400, err.c_str());
  const char *confirm = body["confirm"] | "";
  if (strcmp(confirm, "RESET") != 0) return sendError(400, "Bitte mit RESET bestätigen.");
  LOG_W("Factory reset requested via web UI");
  resetSettings();
  DynamicJsonDocument doc(64);
  doc["ok"] = true;
  sendJson(200, doc);
  scheduleReboot(900);
}

// ---- 404 / SPA fallback / captive portal ------------------------------------

void handleNotFound() {
  String uri = server.uri();
  if (server.method() == HTTP_OPTIONS) {
    addCommonHeaders();
    server.send(204, "text/plain", "");
    return;
  }
  if (uri.startsWith("/api/")) return sendError(404, "Unbekannter API-Endpunkt");
  if (server.method() != HTTP_GET && server.method() != HTTP_HEAD) {
    addCommonHeaders();
    server.send(405, "text/plain", "Method Not Allowed");
    return;
  }
  if (isCaptiveProbe(uri)) {
    bool ap = (WiFi.getMode() & WIFI_AP) && WiFi.softAPIP() != IPAddress(0, 0, 0, 0);
    if (ap) {
      server.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/");
      server.send(302, "text/plain", "");
    } else {
      server.send(204, "text/plain", "");
    }
    return;
  }
  const WebAsset *asset = webAssetFind(uri.c_str());
  if (asset) {
    serveAsset(asset);
    return;
  }
  int slash = uri.lastIndexOf('/');
  String last = slash >= 0 ? uri.substring(slash + 1) : uri;
  if (last.indexOf('.') >= 0) {
    addCommonHeaders();
    server.send(404, "text/plain", "Not found");
    return;
  }
  const WebAsset *index = webAssetFind("/");
  if (index) {
    serveAsset(index);
    return;
  }
  addCommonHeaders();
  server.send(404, "text/plain", "Not found");
}

void setupRoutes() {
  server.on("/api/meta", HTTP_GET, handleMeta);
  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/config", HTTP_GET, handleGetConfig);
  server.on("/api/logs", HTTP_GET, handleLogs);

  server.on("/api/config/led", HTTP_PUT, handlePutLed);
  server.on("/api/config/printer", HTTP_PUT, handlePutPrinter);
  server.on("/api/config/wifi", HTTP_PUT, handlePutWifi);
  server.on("/api/config/ap", HTTP_PUT, handlePutAp);

  server.on("/api/wifi/scan", HTTP_POST, handleWifiScan);
  server.on("/api/preview", HTTP_POST, handlePreview);
  server.on("/api/lights", HTTP_POST, handleLights);

  server.on("/api/auth/login", HTTP_POST, handleAuthLogin);
  server.on("/api/auth/verify", HTTP_POST, handleAuthVerify);
  server.on("/api/auth/renew", HTTP_POST, handleAuthRenew);

  server.on("/api/system/reboot", HTTP_POST, handleReboot);
  server.on("/api/system/reset", HTTP_POST, handleReset);
  server.on("/api/ota", HTTP_POST, handleOtaPost, handleOtaUpload);
  server.on("/api/ota/check", HTTP_GET, handleOtaCheck);
  server.on("/api/ota/github", HTTP_POST, handleOtaGithub);

  server.onNotFound(handleNotFound);
}

}  // namespace

void publishPrinterStatus() {
  if (!remoteControlClient.connected() || !settings.remote_control_enabled) return;
  DynamicJsonDocument printer(1536);
  printer["status"] = printer_state.status;
  printer["raw_gcode_state"] = printer_state.raw_gcode_state;
  printer["is_connected"] = printer_state.is_connected;
  printer["timestamp"] = millis();
  printer["progress"] = printer_state.progress;
  printer["download_progress"] = printer_state.download_progress;
  printer["stage"] = printer_state.stage;
  JsonObject temps = printer.createNestedObject("temperature");
  temps["bed_temp"] = printer_state.bed_temp;
  temps["nozzle_temp"] = printer_state.nozzle_temp;
  temps["target_bed_temp"] = printer_state.target_bed_temp;
  temps["target_nozzle_temp"] = printer_state.target_nozzle_temp;
  temps["is_heating"] = printer_state.is_heating;
  temps["is_cooling"] = printer_state.is_cooling;
  if (printer_state.filename.length() > 0) printer["filename"] = printer_state.filename;
  printer["remaining_time"] = printer_state.remaining_time;
  if (printer_state.total_layers > 0) {
    JsonObject layers = printer.createNestedObject("layers");
    layers["current"] = printer_state.current_layer;
    layers["total"] = printer_state.total_layers;
    layers["info"] = printer_state.layer_info;
  }
  printer["has_error"] = printer_state.has_error;
  if (printer_state.has_error && printer_state.error_message.length() > 0)
    printer["error_message"] = printer_state.error_message;
  printer["finish_animation_active"] = printer_state.finish_animation_active;
  printer["state_override_active"] = printer_state.state_override_active;
  if (printer_state.state_override_active && printer_state.override_reason.length() > 0)
    printer["override_reason"] = printer_state.override_reason;
  String printerStr;
  serializeJson(printer, printerStr);
  remoteControlClient.publish(getRemotePrinterStatusTopic().c_str(), printerStr.c_str());
}

void setupWebServer() {
  setupRoutes();
  server.begin();
  LOG_I("Web server started on port 80, web build %s", WEB_BUILD_ID);
}

void webLoop() {
  server.handleClient();

  bool ap = (WiFi.getMode() & WIFI_AP) && WiFi.softAPIP() != IPAddress(0, 0, 0, 0);
  if (ap) {
    IPAddress ip = WiFi.softAPIP();
    if (!s_dnsStarted || s_dnsIp != ip) {
      if (s_dnsStarted) s_dns.stop();
      s_dns.start(53, "*", ip);
      s_dnsIp = ip;
      s_dnsStarted = true;
    }
    s_dns.processNextRequest();
  } else if (s_dnsStarted) {
    s_dns.stop();
    s_dnsStarted = false;
  }

  if (s_rebootAt != 0 && (int32_t) (millis() - s_rebootAt) >= 0) {
    s_rebootAt = 0;
    delay(60);
    ESP.restart();
  }
}
