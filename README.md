<p align="center">
  <img src="Logo/klein.png" alt="BambuTagger" width="220">
</p>

<h1 align="center">BambuTagger-GlowBuddy</h1>

<p align="center">
  <strong>ESP32-S3 status light for Bambu Lab 3D printers</strong><br>
  WS2812B LED strip · Live preview in the browser · Complete Wi-Fi configuration
</p>

<p align="center">
  <a href="https://www.bambutagger.de"><img alt="BambuTagger" src="https://img.shields.io/badge/BambuTagger-Project-00C64D?style=flat-square"></a>
  <img alt="Platform" src="https://img.shields.io/badge/Platform-ESP32--S3-2D2D2D?style=flat-square">
  <img alt="Framework" src="https://img.shields.io/badge/Framework-Arduino-2D2D2D?style=flat-square">
  <img alt="Web UI" src="https://img.shields.io/badge/Web_UI-React_%2B_Vite-61DAFB?style=flat-square">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat-square"></a>
  <a href="https://ko-fi.com/bambutagger"><img alt="Ko-fi" src="https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white"></a>
</p>

**English** | [Deutsch](README-de.md)

<p align="center">
  <a href="docs/screenshots/mockup.png"><img src="docs/screenshots/mockup.png" alt="BambuTagger-GlowBuddy mockup: 3D-printed P2S riser with glowing green LED strip in the front recess on the right half" width="760"></a><br>
  <sub><b>Mockup</b> — GlowBuddy riser for the P2S with LED strip in the front recess on the right half.</sub>
</p>

> [!NOTE]
> Not an official product of Bambu Lab. The firmware uses the printer's local status data via MQTT (LAN) or optionally the Bambu Cloud.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <a href="docs/screenshots/leds.png"><img src="docs/screenshots/leds.png" alt="LEDs and colors with state colors, brightness and night mode" width="380"></a><br>
      <sub><b>LEDs &amp; colors</b> — 12 state colors, brightness, night mode and animation direction</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/screenshots/printer.png"><img src="docs/screenshots/printer.png" alt="Printer configuration with local MQTT and cloud login" width="380"></a><br>
      <sub><b>Printer &amp; MQTT</b> — local/global mode, cloud login and remote control</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="docs/screenshots/network.png"><img src="docs/screenshots/network.png" alt="Network with Wi-Fi scan, hostname and hotspot" width="380"></a><br>
      <sub><b>Network &amp; hotspot</b> — Wi-Fi scan, hostname (mDNS) and hotspot settings</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/screenshots/firmware.png"><img src="docs/screenshots/firmware.png" alt="Firmware page with system info, GitHub update and log" width="380"></a><br>
      <sub><b>Firmware &amp; OTA</b> — system info, GitHub update, log and factory settings</sub>
    </td>
  </tr>
</table>

All screenshots come from the demo mode (`?demo=1`) of the embedded web interface.

---

## Features

| Area | Details |
| --- | --- |
| **LED status display** | 12 printer states with their own colors and animations: Idle, Printing, Download, Paused, Error, Heating, Cooling, Finished, Leveling, Cleaning, Calibrating, Homing |
| **Live preview** | The LED strip is animated in real time in the web interface – including progress bar, waves, pulsing and rainbow |
| **Preview states** | Every state can be tested directly on the real LED strip (Live / preview state) |
| **Colors & brightness** | Colors for all 12 states via color picker or hex value, global brightness, night mode with its own brightness |
| **Animation direction** | Rainbow, idle, printing and download each forward or reverse |
| **Hardware** | LED count (1–300) and data GPIO (0–48) configurable directly in the web interface |
| **Behavior** | P1 series mode, auto-off after configurable idle timeout, light on/off with fade animation |
| **Bambu Lab MQTT** | Locally via TLS (port 8883, user `bblp`, access code) or globally via the Bambu Cloud |
| **Remote control** | Own MQTT broker with command/status/ack/printer topics (brightness, night mode, status query) |
| **Network** | Wi-Fi scan and switching, mDNS hostname, hotspot fallback with captive portal (captive-portal DNS) |
| **Maintenance** | OTA update directly in the browser, system log, reboot, factory settings |
| **Demo mode** | Without hardware: the web app simulates a Bambu Lab printer including states, progress and temperatures |
| **German & responsive** | Fully German-language interface for smartphone, tablet and desktop |

---

## Hardware

| Component | Recommendation |
| --- | --- |
| MCU | ESP32-S3 with **4 MB flash** (default); 8 or 16 MB modules also work, Arduino framework |
| BIQU Panda Status | ESP32-C3-MINI, 4 MB flash, 25 LEDs on GPIO 5: build environment `panda_status` (`pio run -e panda_status`) |
| LED strip | WS2812B / NeoPixel, 5 V, default **26 LEDs** |
| LED data | Default **GPIO 16** (changeable in the web UI) |
| Power supply | 5 V power supply sized to the number of LEDs (up to 60 mA per LED at full white load) |
| USB | USB-C for initial flashing via the UART bridge of the ESP32-S3 board |

### Wiring

```text
ESP32-S3 GPIO16 ───────► LED strip Data In (DI)
ESP32-S3 GND ──────────► LED strip GND
5 V power supply + ────► LED strip VCC
5 V power supply GND ──► ESP32-S3 GND (common ground!)
```

> [!WARNING]
> ⚡ Do not power the LED strip directly from the ESP32. With 60 LEDs, about 3.6 A are required at full white load; for 26 LEDs about 1.6 A. The firmware is designed for 4 MB flash (`partitions.csv` with two 1.5 MB OTA slots and an 896 KB LittleFS data partition) and also runs on 8 or 16 MB modules.

---

## Building it yourself

Prerequisites: [PlatformIO](https://platformio.org/) (`pio`) and [Node.js](https://nodejs.org/) (for the web interface). The finished web interface is embedded as a gzip-compressed asset file in the firmware.

```bash
# 1. Build and embed the web interface
cd web
npm install
npm run build
cd ..
python scripts/embed_web.py     # creates src/web_assets.h and src/web_assets.cpp

# 2. Build the firmware
pio run -e esp32s3

# Alternatively for BIQU / BIGTREETECH Panda Status (ESP32-C3, 25 LEDs on GPIO 5)
pio run -e panda_status

# 3. Flash via USB (adjust port)
pio run -e esp32s3 -t upload --upload-port COM5
pio run -e panda_status -t upload --upload-port COM5
```

The finished firmware is located at `.pio/build/esp32s3/firmware.bin`. The first flash is done via USB, later updates via **OTA** in the web interface (page *Firmware*).

With every new GitHub release (published release or manually started *Release Firmware* workflow), GitHub Actions builds the firmwares and attaches the factory images `BambuTagger-GlowBuddy.bin` (ESP32-S3) and `BambuTagger-GlowBuddy-Biqu.bin` (BIQU Panda Status, ESP32-C3) to the release. The factory images contain bootloader, partition table, OTA data and app and are flashed from address `0x0` via USB. For OTA updates via the web interface, `firmware.bin` (ESP32-S3) and `firmware-biqu.bin` (BIQU Panda Status) are additionally published:

```bash
esptool.py --chip esp32s3 --port COM5 --baud 460800 write_flash 0x0 BambuTagger-GlowBuddy.bin
```

---

## Initial setup

1. After the first start (or after a factory reset), the status light opens its hotspot:
   - **Wi-Fi:** `BambuTagger-GlowBuddy`
   - **Password:** `987654321`
   - **Address:** `http://192.168.4.1`
2. Connect with a smartphone or PC and open the page (captive portal usually forwards automatically).
3. **Network:** Select home Wi-Fi (2.4 GHz), enter the password, save. The device restarts.
4. After that, it is reachable at `http://BambuTagger-GlowBuddy.local` (hostname changeable in the Network tab) or its IP address.
5. **Printer:** On the *Printer* page, choose the mode:
   - **Local (LAN):** Enter IP address/hostname, serial number and 8-digit access code (LAN-only mode). Communication stays entirely on the local network.
   - **Global (Cloud):** Enter Bambu Lab email, MakerWorld username and serial number, log in, confirm email code if necessary, then "Save & connect".
6. **LEDs:** On the *LEDs & Colors* page, adjust colors, brightness and animations.

If the home Wi-Fi fails, the status light automatically reopens its hotspot. The hotspot can also be permanently enabled on the Network page.

---

## Web interface

| Page | Functions |
| --- | --- |
| **Overview** | Live printer data (progress, remaining time, nozzle, bed, layer, MQTT), quick access to light, brightness and night mode, LED state; in demo mode controls for state, progress, temperatures and remaining time |
| **LEDs & Colors** | 12 state colors (color picker + hex), brightness, night mode, animation directions, P1 series mode, auto-off timeout, LED count and GPIO pin |
| **Printer** | Local/global MQTT mode, access code, cloud login including confirmation code and token renewal, remote-control MQTT with topics and command overview |
| **Network** | Wi-Fi scan and switching, hostname (mDNS), hotspot settings and status |
| **Firmware** | Device info, RAM/PSRAM/app partition, OTA upload with progress, system log, reboot, factory settings |

On the right (or on mobile via the **Preview** button), the **live preview** shows the LED strip with the current or a selected test state. Via **Connect device** in the sidebar, the open demo page can also connect to a real status light on the same network (`http://BambuTagger-GlowBuddy.local`).

Without a reachable device, the web app starts automatically in **demo mode** (`http://…/?demo=1` forces it). There, all pages and the LED preview can be tested with a simulated printer.

---

## LED states

| State | Color (default) | Animation |
| --- | --- | --- |
| Idle (`idle`) | Green `#025502` | Calm wave with breathing and light sparkle |
| Printing (`printing`) | Green `#00FF00` | Progress bar with moving white head |
| Download (`downloading`) | Violet `#8C00FF` | Progress bar with head and sparkle |
| Paused (`paused`) | Yellow `#FFFF00` | Gentle pulsing |
| Error (`error`) | Red `#FF0000` | Flashing |
| Heating (`heating`) | Orange `#FF9147` | Moving wave |
| Cooling (`cooling`) | Cyan `#00FFFF` | Counter-moving wave |
| Finished (`finished`) | Green `#00FF00` | Calm pulsing with sparkle |
| Leveling (`leveling`) | Green `#00FF00` | Moving wave |
| Cleaning (`cleaning`) | Dark green `#008080` | Moving wave |
| Calibrating (`calibrating`) | Green `#00FF00` | Moving wave |
| Homing (`homing`) | Dark green `#008080` | Moving wave |
| Auto-off (`auto_off`) | — | All LEDs off |

The rainbow runs as long as no printer is connected or the state is unknown. The direction of the animations can be reversed per group. Colors are adjusted directly on the LED page.

---

## MQTT remote control

Remote control uses a freely selectable MQTT broker (default: `broker.hivemq.com:1883`).

| Topic | Direction | Content |
| --- | --- | --- |
| `bambuled/<device_id>/cmd` | incoming | JSON command with `command` and `id` |
| `bambuled/<device_id>/status` | outgoing | Device status including brightness, night mode, light state and colors |
| `bambuled/<device_id>/ack` | outgoing | Acknowledgement of a command |
| `bambuled/<device_id>/printer` | outgoing | Detailed printer status |

Commands:

```json
{"command":"set_brightness","id":"cmd_001","value":150}
{"command":"set_night_mode","id":"cmd_002","enabled":true,"brightness":25}
{"command":"get_status","id":"cmd_003"}
```

`device_id` is freely configurable; empty means the chip ID is used automatically.

---

## HTTP API (excerpt)

All endpoints are under `/api/` and send CORS headers.

| Method & path | Description |
| --- | --- |
| `GET /api/meta` | Device info (version, chip, MAC, memory) |
| `GET /api/status` | Complete status including printer, LED configuration, preview state and OTA status |
| `GET /api/config` | Configuration (passwords only as `…Set` flags) |
| `PUT /api/config/led` | LED colors, brightness, night mode, directions, hardware, P1 mode, auto-off |
| `PUT /api/config/printer` | MQTT mode, printer data, cloud data, remote control |
| `PUT /api/config/wifi` / `PUT /api/config/ap` | Wi-Fi or hotspot settings |
| `POST /api/wifi/scan` | Wi-Fi scan |
| `POST /api/lights` | Light on/off (`{ "enabled": true }`) |
| `POST /api/preview` | Set preview state (`{ "state": "printing" }` or `null`) |
| `POST /api/auth/login` / `verify` / `renew` | Bambu Cloud login and token renewal |
| `POST /api/ota` | Firmware upload (multipart, field `firmware`) |
| `GET /api/ota/check` | Check latest GitHub release (`firmware.bin`, comparison with `STATUS_VERSION`) |
| `POST /api/ota/github` | Download and install firmware from the GitHub release, then reboot |
| `POST /api/system/reboot` / `POST /api/system/reset` | Reboot / factory settings (`{ "confirm": "RESET" }`) |
| `GET /api/logs` | System log (ring buffer, 80 lines) |

---

## Project structure

```text
BambuTagger-GlowBuddy/
├── platformio.ini              # PlatformIO project (ESP32-S3, Arduino, LittleFS)
├── partitions.csv              # 4 MB layout: 2 × 1.5 MB OTA + 896 KB LittleFS
├── scripts/embed_web.py        # embeds web/dist gzip-compressed into the firmware
├── src/
│   ├── main.cpp                # Setup, LED task, network task
│   ├── LEDAnimations.*         # LED states/animations, light animation, preview override
│   ├── PrinterState.*          # Bambu status parsing (temperature, progress, timeouts)
│   ├── NetworkManager.*        # Wi-Fi, hotspot, Bambu MQTT (local/global), remote control
│   ├── Settings.*              # Settings + tokens in LittleFS
│   ├── web_server.*            # REST API, OTA, captive portal, asset delivery
│   ├── logbuf.*                # Ring buffer for the system log
│   ├── web_assets.*            # generated by scripts/embed_web.py
│   └── version.h
└── web/                        # React + TypeScript + Vite web interface
    ├── src/pages/              # Overview, LEDs, Printer, Network, Firmware
    ├── src/components/         # LED strip preview, StatusRail, UI building blocks
    └── src/lib/                # API backend, demo backend, store, types
```

The firmware is based on the logic of the original **BambuLED** (LED animations, printer state, MQTT) and replaces its embedded HTML page with a modern React interface in the style of **BambuTagger-Knomi**.

---

## Troubleshooting

- **No LEDs light up:** Check the power supply and common ground, verify the GPIO pin and LED count on the LED page; WS2812B Data In must be connected to the first LED input.
- **Wrong colors / order:** `NEO_GRB + NEO_KHZ800` is used (WS2812B). For other chips, adjust the LED type in `LEDAnimations.cpp` if necessary.
- **Printer stays at "Connecting …":** Check IP, serial number and access code; the printer must be reachable in LAN-only mode. In global mode, log in first, then "Save & connect" (restart).
- **Wi-Fi not found:** Only 2.4 GHz is supported. Use the hotspot fallback and switch in the Network tab.
- **Device not reachable at `BambuTagger-GlowBuddy.local`:** Use the IP address directly; the hostname must be 3–31 characters long and start with a letter.
- **Firmware update:** Only upload `.bin` files up to 1.5 MB via the Firmware page; do not disconnect power during the update.

---

## License & acknowledgements

This project is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** (see [LICENSE](LICENSE)).

- LED logic and printer status parsing are based on **BambuLED** by VID-PRO / NASA-0007.
- Web design, structure and components are inspired by **[BambuTagger-Knomi](https://github.com/VID-PRO/BambuTagger-Knomi)**.
- Bambuddy status data and the Bambu Lab MQTT protocol are used without warranty; not an official product of Bambu Lab.

---

<p align="center">
  <sub>Built with ♥ for the 3D printing community · <a href="https://www.bambutagger.de">bambutagger.de</a> · <a href="https://ko-fi.com/bambutagger">Support via Ko-fi</a></sub>
</p>
