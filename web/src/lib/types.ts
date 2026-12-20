export interface LedColor {
  r: number;
  g: number;
  b: number;
}

export interface LedDirections {
  rainbow: boolean;
  idle: boolean;
  printing: boolean;
  download: boolean;
}

export interface LedConfig {
  ledCount: number;
  ledPin: number;
  brightness: number;
  nightModeEnabled: boolean;
  nightModeBrightness: number;
  lightsEnabled: boolean;
  p1SeriesMode: boolean;
  idleTimeoutEnabled: boolean;
  idleTimeoutMinutes: number;
  colors: LedColor[];
  directions: LedDirections;
}

export interface RemoteConfig {
  enabled: boolean;
  server: string;
  port: number;
  deviceId: string;
  username: string;
  passwordSet: boolean;
  connected: boolean;
  topics: {
    command: string;
    status: string;
    ack: string;
    printer: string;
  };
}

export interface PrinterPublicConfig {
  mode: 'local' | 'global';
  host: string;
  serial: string;
  accessCodeSet: boolean;
  email: string;
  username: string;
  hasToken: boolean;
  hasValidAuth: boolean;
  tokenExpired: boolean;
  remote: RemoteConfig;
}

export interface WifiPublicConfig {
  ssid: string;
  passSet: boolean;
  hostname: string;
  apAlwaysOn: boolean;
  apSsid: string;
  apPassSet: boolean;
}

export interface ConfigResponse {
  led: LedConfig;
  printer: PrinterPublicConfig;
  wifi: WifiPublicConfig;
}

export type LedStateName =
  | 'idle'
  | 'printing'
  | 'downloading'
  | 'paused'
  | 'error'
  | 'recoverable_error'
  | 'heating'
  | 'cooling'
  | 'finished'
  | 'leveling'
  | 'cleaning'
  | 'calibrating'
  | 'homing'
  | 'auto_off';

export interface ReleaseInfo {
  current: string;
  latest: string;
  update: boolean;
  size?: number;
}

export interface DeviceInfo {
  name: string;
  version: string;
  build: string;
  chip: string;
  mac: string;
  uptimeSec: number;
  heapFree: number;
  heapTotal: number;
  psramFree: number;
  psramTotal: number;
  flashUsed: number;
  flashTotal: number;
}

export interface NetworkInfo {
  mode: 'sta' | 'ap' | 'ap_sta' | 'offline';
  staConnected: boolean;
  ssid: string;
  ip: string;
  rssi: number;
  hostname: string;
  apActive: boolean;
  apSsid: string;
  apIp: string;
  apClients: number;
}

export interface PrinterLive {
  configured: boolean;
  link: 'disabled' | 'connecting' | 'connected';
  isConnected: boolean;
  mqttConnected: boolean;
  remoteConnected: boolean;
  status: string;
  rawGcodeState: string;
  progress: number;
  downloadProgress: number;
  remainingTime: number;
  bedTemp: number;
  nozzleTemp: number;
  targetBedTemp: number;
  targetNozzleTemp: number;
  isHeating: boolean;
  isCooling: boolean;
  currentLayer: number;
  totalLayers: number;
  hasError: boolean;
  errorMessage: string;
  filename: string;
  updatedAgoSec: number;
  mqttMode: 'local' | 'global';
}

export interface StatusResponse {
  meta: DeviceInfo;
  network: NetworkInfo;
  printer: PrinterLive;
  led: LedConfig;
  preview: string | null;
  ota: { active: boolean; progress: number; error: string };
  nowMs: number;
}

export interface WifiNetwork {
  ssid: string;
  rssi: number;
  auth: number;
  channel: number;
}

export type PrinterUpdate = {
  mode?: 'local' | 'global';
  host?: string;
  serial?: string;
  accessCode?: string;
  email?: string;
  username?: string;
  remote?: {
    enabled?: boolean;
    server?: string;
    port?: number;
    deviceId?: string;
    username?: string;
    password?: string;
  };
};

export type WifiUpdate = { ssid?: string; pass?: string; hostname?: string };
export type ApUpdate = { apAlwaysOn?: boolean; apSsid?: string; apPass?: string };
export type LedUpdate = Partial<Omit<LedConfig, 'colors' | 'directions'>> & {
  colors?: LedColor[];
  directions?: Partial<LedDirections>;
};

export type AuthResult = { success: boolean; error: string; hasTokens?: boolean; needVerify?: boolean };

export interface LogLine {
  t: number;
  level: 'I' | 'W' | 'E';
  msg: string;
}

export interface DemoControls {
  status: LedStateName;
  progress: number;
  downloadProgress: number;
  remainingMin: number;
  nozzle: number;
  nozzleTarget: number;
  bed: number;
  bedTarget: number;
  layerCur: number;
  layerTotal: number;
  filename: string;
  lightsOn: boolean;
}
