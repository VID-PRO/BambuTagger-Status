import type {
  ApUpdate,
  AuthResult,
  ConfigResponse,
  DemoControls,
  LedColor,
  LedConfig,
  LedUpdate,
  LogLine,
  PrinterUpdate,
  StatusResponse,
  WifiNetwork,
  WifiUpdate,
} from './types';
import type { Backend } from './backend';

export const DEFAULT_COLORS: LedColor[] = [
  { r: 2, g: 85, b: 2 },
  { r: 0, g: 255, b: 0 },
  { r: 140, g: 0, b: 255 },
  { r: 255, g: 255, b: 0 },
  { r: 255, g: 0, b: 0 },
  { r: 255, g: 145, b: 71 },
  { r: 0, g: 255, b: 255 },
  { r: 0, g: 255, b: 0 },
  { r: 0, g: 255, b: 0 },
  { r: 0, g: 128, b: 128 },
  { r: 0, g: 255, b: 0 },
  { r: 0, g: 128, b: 128 },
];

function defaultLed(): LedConfig {
  return {
    ledCount: 26,
    ledPin: 16,
    brightness: 255,
    nightModeEnabled: true,
    nightModeBrightness: 25,
    lightsEnabled: true,
    p1SeriesMode: false,
    idleTimeoutEnabled: true,
    idleTimeoutMinutes: 30,
    colors: DEFAULT_COLORS.map((c) => ({ ...c })),
    directions: { rainbow: true, idle: true, printing: true, download: true },
  };
}

function defaultConfig(): ConfigResponse {
  return {
    led: defaultLed(),
    printer: {
      mode: 'local',
      host: '192.168.1.50',
      serial: '01S00C123456789',
      accessCodeSet: true,
      email: '',
      username: '',
      hasToken: false,
      hasValidAuth: false,
      tokenExpired: false,
      remote: {
        enabled: false,
        server: 'broker.hivemq.com',
        port: 1883,
        deviceId: 'bambuled-demo',
        username: '',
        passwordSet: false,
        connected: false,
        topics: {
          command: 'bambuled/bambuled-demo/cmd',
          status: 'bambuled/bambuled-demo/status',
          ack: 'bambuled/bambuled-demo/ack',
          printer: 'bambuled/bambuled-demo/printer',
        },
      },
    },
    wifi: {
      ssid: 'Demo-WLAN',
      passSet: true,
      hostname: 'BambuTagger-GlowBuddy',
      apAlwaysOn: false,
      apSsid: 'BambuTagger-GlowBuddy',
      apPassSet: true,
    },
  };
}

function defaultSim(): DemoControls {
  return {
    status: 'printing',
    progress: 42,
    downloadProgress: 65,
    remainingMin: 28,
    nozzle: 218,
    nozzleTarget: 220,
    bed: 59,
    bedTarget: 60,
    layerCur: 84,
    layerTotal: 200,
    filename: 'Benchy_SpoolBuddy_PLA.3mf',
    lightsOn: true,
  };
}

export class MockBackend implements Backend {
  kind: 'demo' = 'demo';
  baseUrl = '';
  sim: DemoControls;
  private config: ConfigResponse;
  private preview: string | null = null;
  private logs: LogLine[] = [];
  private start = performance.now();

  private constructor() {
    this.config = defaultConfig();
    this.sim = defaultSim();
    this.addLog('I', 'Demo-Modus gestartet – simulierter Bambu Lab Drucker');
  }

  static async create(): Promise<MockBackend> {
    const m = new MockBackend();
    await new Promise<void>((r) => window.setTimeout(r, 250));
    return m;
  }

  private addLog(level: LogLine['level'], msg: string) {
    this.logs.push({ t: (performance.now() - this.start) / 1000, level, msg });
    if (this.logs.length > 80) this.logs.shift();
  }

  private ledStatus(): LedConfig {
    return {
      ...this.config.led,
      colors: this.config.led.colors.map((c) => ({ ...c })),
      directions: { ...this.config.led.directions },
      lightsEnabled: this.sim.lightsOn && this.config.led.lightsEnabled,
    };
  }

  async getConfig(): Promise<ConfigResponse> {
    return JSON.parse(JSON.stringify(this.config)) as ConfigResponse;
  }

  async getStatus(): Promise<StatusResponse> {
    const s = this.sim;
    const now = (performance.now() - this.start) / 1000;
    const led = this.ledStatus();
    return {
      meta: {
        name: 'BambuTagger-GlowBuddy',
        version: '1.0.0',
        build: 'Demo Build',
        chip: 'ESP32-S3 (Simulation)',
        mac: '8C:4F:00:DE:MO:01',
        uptimeSec: Math.floor(now + 182),
        heapFree: 241000,
        heapTotal: 327680,
        psramFree: 0,
        psramTotal: 0,
        flashUsed: 1398100,
        flashTotal: 4718592,
      },
      network: {
        mode: 'sta',
        staConnected: true,
        ssid: this.config.wifi.ssid,
        ip: '192.168.1.87',
        rssi: -54,
        hostname: this.config.wifi.hostname,
        apActive: this.config.wifi.apAlwaysOn,
        apSsid: this.config.wifi.apSsid,
        apIp: this.config.wifi.apAlwaysOn ? '192.168.4.1' : '',
        apClients: 0,
      },
      printer: {
        configured: true,
        link: 'connected',
        isConnected: true,
        mqttConnected: true,
        remoteConnected: this.config.printer.remote.enabled,
        status: s.lightsOn ? s.status : 'auto_off',
        rawGcodeState:
          s.status === 'printing' ? 'RUNNING' : s.status === 'paused' ? 'PAUSE' : s.status === 'finished' ? 'FINISH' : s.status === 'error' ? 'FAILED' : 'IDLE',
        progress: s.progress,
        downloadProgress: s.downloadProgress,
        remainingTime: s.remainingMin,
        bedTemp: s.bed,
        nozzleTemp: s.nozzle,
        targetBedTemp: s.bedTarget,
        targetNozzleTemp: s.nozzleTarget,
        isHeating: s.status === 'heating',
        isCooling: s.status === 'cooling',
        currentLayer: s.layerCur,
        totalLayers: s.layerTotal,
        hasError: s.status === 'error',
        errorMessage: s.status === 'error' ? 'Demo-HMS 0300_0001' : '',
        filename: s.filename,
        updatedAgoSec: 1,
        mqttMode: this.config.printer.mode,
      },
      led,
      preview: this.preview,
      ota: { active: false, progress: 0, error: '' },
      nowMs: performance.now(),
    };
  }

  async getLogs(): Promise<LogLine[]> {
    return [...this.logs];
  }

  async updateLed(patch: LedUpdate): Promise<{ config: ConfigResponse; rebootRequired: boolean }> {
    const reboot = (patch.ledCount !== undefined && patch.ledCount !== this.config.led.ledCount) || (patch.ledPin !== undefined && patch.ledPin !== this.config.led.ledPin);
    if (patch.colors) this.config.led.colors = patch.colors.map((c) => ({ ...c }));
    if (patch.directions) this.config.led.directions = { ...this.config.led.directions, ...patch.directions };
    const { colors: _c, directions: _d, ...rest } = patch;
    Object.assign(this.config.led, rest);
    if (patch.lightsEnabled !== undefined) this.sim.lightsOn = patch.lightsEnabled;
    this.addLog('I', 'LED-Konfiguration gespeichert');
    await new Promise<void>((r) => window.setTimeout(r, 120));
    return { config: await this.getConfig(), rebootRequired: reboot };
  }

  async setLights(enabled: boolean): Promise<void> {
    this.sim.lightsOn = enabled;
    this.config.led.lightsEnabled = enabled;
    this.addLog('I', enabled ? 'Licht an' : 'Licht aus');
    await new Promise<void>((r) => window.setTimeout(r, 150));
  }

  async updatePrinter(update: PrinterUpdate): Promise<{ config: ConfigResponse; rebootRequired: boolean }> {
    const p = this.config.printer;
    if (update.mode) p.mode = update.mode;
    if (update.host !== undefined) p.host = update.host;
    if (update.serial !== undefined) p.serial = update.serial.toUpperCase();
    if (update.accessCode) p.accessCodeSet = true;
    if (update.email !== undefined) p.email = update.email;
    if (update.username !== undefined) p.username = update.username;
    if (update.remote) {
      const r = update.remote;
      if (r.enabled !== undefined) p.remote.enabled = r.enabled;
      if (r.server !== undefined) p.remote.server = r.server;
      if (r.port !== undefined) p.remote.port = r.port;
      if (r.deviceId !== undefined) p.remote.deviceId = r.deviceId;
      if (r.username !== undefined) p.remote.username = r.username;
      if (r.password) p.remote.passwordSet = true;
      p.remote.connected = p.remote.enabled;
      p.remote.topics = {
        command: `bambuled/${p.remote.deviceId}/cmd`,
        status: `bambuled/${p.remote.deviceId}/status`,
        ack: `bambuled/${p.remote.deviceId}/ack`,
        printer: `bambuled/${p.remote.deviceId}/printer`,
      };
    }
    this.addLog('I', 'Druckerkonfiguration gespeichert');
    await new Promise<void>((r) => window.setTimeout(r, 150));
    return { config: await this.getConfig(), rebootRequired: update.mode !== undefined || update.host !== undefined || update.serial !== undefined };
  }

  async updateWifi(update: WifiUpdate): Promise<{ config: ConfigResponse; rebootRequired: boolean }> {
    const w = this.config.wifi;
    if (update.ssid) w.ssid = update.ssid;
    if (update.pass) w.passSet = true;
    if (update.hostname) w.hostname = update.hostname;
    this.addLog('I', `WLAN-Konfiguration gespeichert (${w.ssid})`);
    await new Promise<void>((r) => window.setTimeout(r, 150));
    return { config: await this.getConfig(), rebootRequired: true };
  }

  async updateAp(update: ApUpdate): Promise<{ config: ConfigResponse; rebootRequired: boolean }> {
    const w = this.config.wifi;
    if (update.apAlwaysOn !== undefined) w.apAlwaysOn = update.apAlwaysOn;
    if (update.apSsid) w.apSsid = update.apSsid;
    if (update.apPass) w.apPassSet = true;
    this.addLog('I', 'Hotspot-Konfiguration gespeichert');
    await new Promise<void>((r) => window.setTimeout(r, 150));
    return { config: await this.getConfig(), rebootRequired: true };
  }

  async scanWifi(): Promise<WifiNetwork[]> {
    await new Promise<void>((r) => window.setTimeout(r, 900));
    return [
      { ssid: 'Demo-WLAN', rssi: -48, auth: 3, channel: 6 },
      { ssid: 'Werkstatt-2.4G', rssi: -67, auth: 4, channel: 1 },
      { ssid: 'Nachbarn', rssi: -82, auth: 3, channel: 11 },
    ];
  }

  async setPreview(state: string | null): Promise<void> {
    this.preview = state;
    this.addLog('I', `Vorschauzustand: ${state ?? '(live)'}`);
  }

  private authOk(has: boolean): AuthResult {
    return has ? { success: true, error: 'Anmeldung erfolgreich', hasTokens: true } : { success: true, error: 'Bestätigungscode gesendet', hasTokens: false, needVerify: true };
  }

  async authLogin(_email: string, password: string): Promise<AuthResult> {
    await new Promise<void>((r) => window.setTimeout(r, 600));
    // Demo: "verify" triggers the code step, everything else logs in directly.
    return password.toLowerCase() === 'verify' ? this.authOk(false) : (this.config.printer.hasToken = true, this.config.printer.hasValidAuth = true, this.authOk(true));
  }

  async authVerify(_email: string, _code: string): Promise<AuthResult> {
    await new Promise<void>((r) => window.setTimeout(r, 500));
    this.config.printer.hasToken = true;
    this.config.printer.hasValidAuth = true;
    return this.authOk(true);
  }

  async authRenew(_email: string, _password: string): Promise<AuthResult> {
    return this.authLogin(_email, _password);
  }

  async uploadFirmware(_file: File, onProgress: (pct: number) => void): Promise<void> {
    for (let i = 0; i <= 100; i += 10) {
      onProgress(i);
      await new Promise<void>((r) => window.setTimeout(r, 90));
    }
    this.addLog('I', 'Demo: Firmware-Update abgeschlossen');
  }

  async checkRelease() {
    await new Promise<void>((r) => window.setTimeout(r, 400));
    return { current: 'v1.0.0', latest: '1.0.0', update: false, size: 0 };
  }

  async updateFromGithub(): Promise<{ tag?: string }> {
    await new Promise<void>((r) => window.setTimeout(r, 800));
    throw new Error('Bereits aktuell (Demo).');
  }

  async reboot(): Promise<void> {
    this.addLog('I', 'Neustart angefordert');
    await new Promise<void>((r) => window.setTimeout(r, 300));
  }

  async factoryReset(): Promise<void> {
    this.config = defaultConfig();
    this.sim = defaultSim();
    this.preview = null;
    this.addLog('W', 'Werkseinstellungen wiederhergestellt');
    await new Promise<void>((r) => window.setTimeout(r, 400));
  }

  setDemoSim(patch: Partial<DemoControls>): void {
    this.sim = { ...this.sim, ...patch };
  }
}
