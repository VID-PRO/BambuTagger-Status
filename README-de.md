<p align="center">
  <img src="Logo/klein.png" alt="BambuTagger" width="220">
</p>

<h1 align="center">BambuTagger-GlowBuddy</h1>

<p align="center">
  <strong>ESP32-S3-Statuslicht für Bambu-Lab-3D-Drucker</strong><br>
  WS2812B-LED-Streifen · Live-Vorschau im Browser · vollständige WLAN-Konfiguration
</p>

<p align="center">
  <a href="https://www.bambutagger.de"><img alt="BambuTagger" src="https://img.shields.io/badge/BambuTagger-Project-00C64D?style=flat-square"></a>
  <img alt="Platform" src="https://img.shields.io/badge/Platform-ESP32--S3-2D2D2D?style=flat-square">
  <img alt="Framework" src="https://img.shields.io/badge/Framework-Arduino-2D2D2D?style=flat-square">
  <img alt="Web UI" src="https://img.shields.io/badge/Web_UI-React_%2B_Vite-61DAFB?style=flat-square">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat-square"></a>
  <a href="https://ko-fi.com/bambutagger"><img alt="Ko-fi" src="https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white"></a>
</p>

[English](README.md) | **Deutsch**

<p align="center">
  <a href="docs/screenshots/mockup.png"><img src="docs/screenshots/mockup.png" alt="BambuTagger-GlowBuddy Mockup: 3D-gedruckter P2S-Riser mit leuchtender grüner LED-Leiste in der vorderen Aussparung auf der rechten Hälfte" width="760"></a><br>
  <sub><b>Mockup</b> — GlowBuddy-Riser für den P2S mit LED-Leiste in der vorderen Aussparung auf der rechten Hälfte.</sub>
</p>

> [!NOTE]
> Kein offizielles Produkt von Bambu Lab. Die Firmware nutzt die lokalen Statusdaten des Druckers per MQTT (LAN) oder optional die Bambu Cloud.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <a href="docs/screenshots/leds.png"><img src="docs/screenshots/leds.png" alt="LEDs und Farben mit Zustandsfarben, Helligkeit und Nachtmodus" width="380"></a><br>
      <sub><b>LEDs &amp; Farben</b> — 12 Zustandsfarben, Helligkeit, Nachtmodus und Animationsrichtung</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/screenshots/printer.png"><img src="docs/screenshots/printer.png" alt="Drucker-Konfiguration mit lokalem MQTT und Cloud-Anmeldung" width="380"></a><br>
      <sub><b>Drucker &amp; MQTT</b> — lokaler/globaler Modus, Cloud-Anmeldung und Fernsteuerung</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="docs/screenshots/network.png"><img src="docs/screenshots/network.png" alt="Netzwerk mit WLAN-Scan, Hostname und Hotspot" width="380"></a><br>
      <sub><b>Netzwerk &amp; Hotspot</b> — WLAN-Scan, Hostname (mDNS) und Hotspot-Einstellungen</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/screenshots/firmware.png"><img src="docs/screenshots/firmware.png" alt="Firmware-Seite mit Systeminfo, GitHub-Update und Protokoll" width="380"></a><br>
      <sub><b>Firmware &amp; OTA</b> — Systeminfo, GitHub-Update, Protokoll und Werkseinstellungen</sub>
    </td>
  </tr>
</table>

Alle Aufnahmen stammen aus dem Demo-Modus (`?demo=1`) der eingebetteten Web-Oberfläche.

---

## Funktionen

| Bereich | Details |
| --- | --- |
| **LED-Statusanzeige** | 12 Druckerzustände mit eigenen Farben und Animationen: Bereit, Druckt, Download, Pausiert, Fehler, Heizen, Kühlen, Fertig, Nivellieren, Reinigen, Kalibrieren, Referenzieren |
| **Live-Vorschau** | Der LED-Streifen wird in der Web-Oberfläche in Echtzeit animiert dargestellt – inklusive Fortschrittsbalken, Wellen, Pulsieren und Regenbogen |
| **Vorschau-Zustände** | Jeder Zustand kann direkt auf dem echten LED-Streifen getestet werden (Live / Vorschauzustand) |
| **Farben & Helligkeit** | Farben für alle 12 Zustände per Farbwähler oder Hex-Wert, globale Helligkeit, Nachtmodus mit eigener Helligkeit |
| **Animationsrichtung** | Regenbogen, Bereitschaft, Drucken und Download jeweils vorwärts oder rückwärts |
| **Hardware** | LED-Anzahl (1–300) und Daten-GPIO (0–48) direkt in der Weboberfläche konfigurierbar |
| **Verhalten** | P1-Serie-Modus, Auto-Off nach einstellbarem Leerlauf-Timeout, Licht an/aus mit Ausblendanimation |
| **Bambu Lab MQTT** | Lokal per TLS (Port 8883, Benutzer `bblp`, Zugangscode) oder Global über die Bambu Cloud |
| **Fernsteuerung** | Eigener MQTT-Broker mit Command-/Status-/Ack-/Printer-Topics (Helligkeit, Nachtmodus, Statusabfrage) |
| **Netzwerk** | WLAN-Scan und -Wechsel, mDNS-Hostname, Hotspot-Fallback mit Captive Portal (Captive-Portal-DNS) |
| **Wartung** | OTA-Update direkt im Browser, Systemprotokoll, Neustart, Werkseinstellungen |
| **Demo-Modus** | Ohne Hardware: Die Web-App simuliert einen Bambu-Lab-Drucker samt Zuständen, Fortschritt und Temperaturen |
| **Deutsch & responsiv** | Vollständig deutschsprachige Oberfläche für Smartphone, Tablet und Desktop |

---

## Hardware

| Bauteil | Empfehlung |
| --- | --- |
| MCU | ESP32-S3 mit **4 MB Flash** (Standard); 8- oder 16-MB-Module funktionieren ebenfalls, Arduino-Framework |
| BIQU Panda Status | ESP32-C3-MINI, 4 MB Flash, 25 LEDs an GPIO 5: Build-Umgebung `panda_status` (`pio run -e panda_status`) |
| LED-Streifen | WS2812B / NeoPixel, 5 V, Standard **26 LEDs** |
| LED-Daten | Standard **GPIO 16** (im Web-UI änderbar) |
| Stromversorgung | 5-V-Netzteil passend zur LED-Anzahl (bis zu 60 mA pro LED bei voller Weißlast) |
| USB | USB-C zum ersten Flashen über den UART-Bridge des ESP32-S3-Boards |

### Verdrahtung

```text
ESP32-S3 GPIO16 ───────► LED-Streifen Data In (DI)
ESP32-S3 GND ──────────► LED-Streifen GND
5-V-Netzteil + ────────► LED-Streifen VCC
5-V-Netzteil GND ──────► ESP32-S3 GND (gemeinsame Masse!)
```

> [!WARNING]
> ⚡ Den LED-Streifen nicht direkt aus dem ESP32 versorgen. Bei 60 LEDs sind bei voller Weißlast ca. 3,6 A nötig; für 26 LEDs ca. 1,6 A. Die Firmware ist für 4 MB Flash ausgelegt (`partitions.csv` mit zwei 1,5-MB-OTA-Slots und 896-KB-LittleFS-Datenpartition) und läuft auch auf 8- oder 16-MB-Modulen.

---

## Selbst bauen

Voraussetzungen: [PlatformIO](https://platformio.org/) (`pio`) und [Node.js](https://nodejs.org/) (für die Web-Oberfläche). Die fertige Weboberfläche wird als gzip-komprimierte Asset-Datei in die Firmware eingebettet.

```bash
# 1. Web-Oberfläche bauen und einbetten
cd web
npm install
npm run build
cd ..
python scripts/embed_web.py     # erzeugt src/web_assets.h und src/web_assets.cpp

# 2. Firmware bauen
pio run -e esp32s3

# Alternativ fuer BIQU / BIGTREETECH Panda Status (ESP32-C3, 25 LEDs an GPIO 5)
pio run -e panda_status

# 3. Per USB flashen (Port anpassen)
pio run -e esp32s3 -t upload --upload-port COM5
pio run -e panda_status -t upload --upload-port COM5
```

Die fertige Firmware liegt unter `.pio/build/esp32s3/firmware.bin`. Der erste Flash erfolgt per USB, spätere Updates per **OTA** in der Weboberfläche (Seite *Firmware*).

Bei jedem neuen GitHub-Release (veröffentlichtes Release oder manuell gestarteter Workflow *Release Firmware*) baut GitHub Actions die Firmwaren und hängt die Factory-Images `BambuTagger-GlowBuddy.bin` (ESP32-S3) sowie `BambuTagger-GlowBuddy-Biqu.bin` (BIQU Panda Status, ESP32-C3) an das Release an. Die Factory-Images enthalten Bootloader, Partitionstabelle, OTA-Daten und App und werden ab Adresse `0x0` per USB geflasht. Für OTA-Updates über die Weboberfläche werden zusätzlich `firmware.bin` (ESP32-S3) und `firmware-biqu.bin` (BIQU Panda Status) veröffentlicht:

```bash
esptool.py --chip esp32s3 --port COM5 --baud 460800 write_flash 0x0 BambuTagger-GlowBuddy.bin
```

---

## Erste Einrichtung

1. Nach dem ersten Start (oder nach einem Werksreset) öffnet die Statusleuchte ihren Hotspot:
   - **WLAN:** `BambuTagger-GlowBuddy`
   - **Passwort:** `987654321`
   - **Adresse:** `http://192.168.4.1`
2. Mit Smartphone oder PC verbinden und die Seite öffnen (Captive Portal leitet meist automatisch weiter).
3. **Netzwerk:** Heim-WLAN (2,4 GHz) auswählen, Passwort eingeben, speichern. Das Gerät startet neu.
4. Danach ist es unter `http://BambuTagger-GlowBuddy.local` (Hostname im Netzwerk-Tab änderbar) oder seiner IP-Adresse erreichbar.
5. **Drucker:** Auf der Seite *Drucker* den Modus wählen:
   - **Lokal (LAN):** IP-Adresse/Hostname, Seriennummer und 8-stelligen Zugangscode (LAN-Only-Modus) eintragen. Die Kommunikation bleibt komplett im lokalen Netz.
   - **Global (Cloud):** Bambu-Labor E-Mail, MakerWorld-Benutzername und Seriennummer eintragen, anmelden, ggf. E-Mail-Code bestätigen, danach „Speichern & verbinden“.
6. **LEDs:** Auf der Seite *LEDs & Farben* Farben, Helligkeit und Animationen anpassen.

Fällt das Heim-WLAN aus, öffnet die Statusleuchte automatisch wieder ihren Hotspot. Der Hotspot kann auf der Netzwerk-Seite auch dauerhaft aktiviert werden.

---

## Web-Oberfläche

| Seite | Funktionen |
| --- | --- |
| **Übersicht** | Live-Druckerdaten (Fortschritt, Restzeit, Düse, Bett, Schicht, MQTT), Schnellzugriff auf Licht, Helligkeit und Nachtmodus, LED-Zustand; im Demo-Modus Regler für Zustand, Fortschritt, Temperaturen und Restzeit |
| **LEDs & Farben** | 12 Zustandsfarben (Farbwähler + Hex), Helligkeit, Nachtmodus, Animationsrichtungen, P1-Serienmodus, Auto-Off-Timeout, LED-Anzahl und GPIO-Pin |
| **Drucker** | Lokaler/Globaler MQTT-Modus, Zugangscode, Cloud-Anmeldung inkl. Bestätigungscode und Token-Erneuerung, Fernsteuerungs-MQTT mit Topics und Befehlsübersicht |
| **Netzwerk** | WLAN-Scan und -Wechsel, Hostname (mDNS), Hotspot-Einstellungen und Status |
| **Firmware** | Geräteinfo, RAM/PSRAM/App-Partition, OTA-Upload mit Fortschritt, Systemprotokoll, Neustart, Werkseinstellungen |

Rechts (bzw. mobil über den Button **Vorschau**) zeigt die **Live-Vorschau** den LED-Streifen mit dem aktuellen oder einem gewählten Testzustand. Über **Gerät verbinden** in der Seitenleiste kann sich die geöffnete Demo-Seite auch mit einer echten Statusleuchte im selben Netzwerk verbinden (`http://BambuTagger-GlowBuddy.local`).

Ohne erreichbares Gerät startet die Web-App automatisch im **Demo-Modus** (`http://…/?demo=1` erzwingt ihn). Dort werden alle Seiten und die LED-Vorschau mit einem simulierten Drucker getestet.

---

## LED-Zustände

| Zustand | Farbe (Standard) | Animation |
| --- | --- | --- |
| Bereit (`idle`) | Grün `#025502` | Ruhige Welle mit Atmen und leichtem Funkeln |
| Druckt (`printing`) | Grün `#00FF00` | Fortschrittsbalken mit wanderndem weißen Kopf |
| Download (`downloading`) | Violett `#8C00FF` | Fortschrittsbalken mit Kopf und Funkeln |
| Pausiert (`paused`) | Gelb `#FFFF00` | Sanftes Pulsieren |
| Fehler (`error`) | Rot `#FF0000` | Blinken |
| Heizt (`heating`) | Orange `#FF9147` | Wandernde Welle |
| Kühlt (`cooling`) | Cyan `#00FFFF` | Gegenläufige Welle |
| Fertig (`finished`) | Grün `#00FF00` | Ruhiges Pulsieren mit Funkeln |
| Nivelliert (`leveling`) | Grün `#00FF00` | Wandernde Welle |
| Reinigt (`cleaning`) | Dunkelgrün `#008080` | Wandernde Welle |
| Kalibriert (`calibrating`) | Grün `#00FF00` | Wandernde Welle |
| Referenziert (`homing`) | Dunkelgrün `#008080` | Wandernde Welle |
| Auto-Off (`auto_off`) | — | Alle LEDs aus |

Regenbogen läuft, solange kein Drucker verbunden ist oder der Zustand unbekannt ist. Die Richtung der Animationen lässt sich pro Gruppe umkehren. Die Farben werden in der LED-Seite direkt angepasst.

---

## MQTT-Fernsteuerung

Die Fernsteuerung nutzt einen frei wählbaren MQTT-Broker (Standard: `broker.hivemq.com:1883`).

| Topic | Richtung | Inhalt |
| --- | --- | --- |
| `bambuled/<device_id>/cmd` | eingehend | JSON-Befehl mit `command` und `id` |
| `bambuled/<device_id>/status` | ausgehend | Gerätestatus inkl. Helligkeit, Nachtmodus, Lichtstatus und Farben |
| `bambuled/<device_id>/ack` | ausgehend | Bestätigung eines Befehls |
| `bambuled/<device_id>/printer` | ausgehend | Ausführlicher Druckerstatus |

Befehle:

```json
{"command":"set_brightness","id":"cmd_001","value":150}
{"command":"set_night_mode","id":"cmd_002","enabled":true,"brightness":25}
{"command":"get_status","id":"cmd_003"}
```

`device_id` ist frei konfigurierbar; leer bedeutet automatisch die Chip-ID.

---

## HTTP-API (Auszug)

Alle Endpunkte liegen unter `/api/` und senden CORS-Header.

| Methode & Pfad | Beschreibung |
| --- | --- |
| `GET /api/meta` | Geräteinfo (Version, Chip, MAC, Speicher) |
| `GET /api/status` | Kompletter Status inkl. Drucker, LED-Konfiguration, Vorschauzustand und OTA-Status |
| `GET /api/config` | Konfiguration (Passwörter nur als `…Set`-Flags) |
| `PUT /api/config/led` | LED-Farben, Helligkeit, Nachtmodus, Richtungen, Hardware, P1-Modus, Auto-Off |
| `PUT /api/config/printer` | MQTT-Modus, Druckerdaten, Cloud-Daten, Fernsteuerung |
| `PUT /api/config/wifi` / `PUT /api/config/ap` | WLAN- bzw. Hotspot-Einstellungen |
| `POST /api/wifi/scan` | WLAN-Scan |
| `POST /api/lights` | Licht an/aus (`{ "enabled": true }`) |
| `POST /api/preview` | Vorschauzustand setzen (`{ "state": "printing" }` oder `null`) |
| `POST /api/auth/login` / `verify` / `renew` | Bambu-Cloud-Anmeldung und Token-Erneuerung |
| `POST /api/ota` | Firmware-Upload (multipart, Feld `firmware`) |
| `GET /api/ota/check` | Neuestes GitHub-Release prüfen (`firmware.bin`, Vergleich mit `STATUS_VERSION`) |
| `POST /api/ota/github` | Firmware vom GitHub-Release laden und installieren, danach Neustart |
| `POST /api/system/reboot` / `POST /api/system/reset` | Neustart / Werkseinstellungen (`{ "confirm": "RESET" }`) |
| `GET /api/logs` | Systemprotokoll (Ringpuffer, 80 Zeilen) |

---

## Projektstruktur

```text
BambuTagger-GlowBuddy/
├── platformio.ini              # PlatformIO-Projekt (ESP32-S3, Arduino, LittleFS)
├── partitions.csv              # 4-MB-Layout: 2 × 1,5 MB OTA + 896 KB LittleFS
├── scripts/embed_web.py        # bettet web/dist gzip-komprimiert in die Firmware ein
├── src/
│   ├── main.cpp                # Setup, LED-Task, Netzwerk-Task
│   ├── LEDAnimations.*         # LED-Zustände/Animationen, Licht-Animation, Vorschau-Override
│   ├── PrinterState.*          # Bambu-Statusauswertung (Temperatur, Fortschritt, Timeouts)
│   ├── NetworkManager.*        # WLAN, Hotspot, Bambu-MQTT (lokal/global), Fernsteuerung
│   ├── Settings.*              # Einstellungen + Tokens in LittleFS
│   ├── web_server.*            # REST-API, OTA, captive Portal, Asset-Auslieferung
│   ├── logbuf.*                # Ringpuffer für das Systemprotokoll
│   ├── web_assets.*            # generiert von scripts/embed_web.py
│   └── version.h
└── web/                        # React + TypeScript + Vite Web-Oberfläche
    ├── src/pages/              # Übersicht, LEDs, Drucker, Netzwerk, Firmware
    ├── src/components/         # LED-Streifen-Vorschau, StatusRail, UI-Bausteine
    └── src/lib/                # API-Backend, Demo-Backend, Store, Typen
```

Die Firmware basiert auf der Logik des ursprünglichen **BambuLED** (LED-Animationen, Printer-State, MQTT) und ersetzt dessen eingebettete HTML-Seite durch eine moderne React-Oberfläche im Stil von **BambuTagger-Knomi**.

---

## Fehlersuche

- **Keine LEDs leuchten:** Stromversorgung und gemeinsame Masse prüfen, GPIO-Pin und LED-Anzahl auf der LED-Seite kontrollieren; WS2812B Data In muss am ersten LED-Eingang anliegen.
- **Falsche Farben / Reihenfolge:** Es wird `NEO_GRB + NEO_KHZ800` verwendet (WS2812B). Bei anderen Chips ggf. LED-Typ in `LEDAnimations.cpp` anpassen.
- **Drucker bleibt „Verbinde …“:** IP, Seriennummer und Zugangscode prüfen; der Drucker muss im LAN-Only-Modus erreichbar sein. Bei Global-Modus zuerst anmelden, dann „Speichern & verbinden“ (Neustart).
- **WLAN wird nicht gefunden:** Nur 2,4 GHz wird unterstützt. Hotspot-Fallback nutzen und im Netzwerk-Tab wechseln.
- **Gerät nicht unter `BambuTagger-GlowBuddy.local` erreichbar:** IP-Adresse direkt verwenden; Hostname muss 3–31 Zeichen lang sein und mit einem Buchstaben beginnen.
- **Firmware-Update:** Nur `.bin`-Dateien bis 1,5 MB über die Firmware-Seite hochladen; während des Updates nicht vom Strom trennen.

---

## Lizenz & Danksagung

Dieses Projekt steht unter der **GNU Affero General Public License v3.0 (AGPL-3.0)** (siehe [LICENSE](LICENSE)).

- LED-Logik und Druckerstatus-Auswertung basieren auf **BambuLED** von VID-PRO / NASA-0007.
- Web-Design, Struktur und Komponenten sind inspiriert von **[BambuTagger-Knomi](https://github.com/VID-PRO/BambuTagger-Knomi)**.
- Bambuddy-Statusdaten und Bambu-Lab-MQTT-Protokoll werden ohne Gewähr genutzt; kein offizielles Produkt von Bambu Lab.

---

<p align="center">
  <sub>Mit ♥ für die 3D-Druck-Community gebaut · <a href="https://www.bambutagger.de">bambutagger.de</a> · <a href="https://ko-fi.com/bambutagger">Unterstützung via Ko-fi</a></sub>
</p>
