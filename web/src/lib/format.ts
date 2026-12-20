import type { LedStateName } from './types';

/** Formatting helpers for the Status UI. */

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

export function formatTemp(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '–';
  return `${Math.round(value)}°`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUptime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} T ${h} Std`;
  if (h > 0) return `${h} Std ${m} Min`;
  return `${m} Min ${s % 60} Sek`;
}

export function relativeAge(seconds: number): string {
  if (seconds < 0) return '–';
  if (seconds < 2) return 'gerade eben';
  if (seconds < 60) return `vor ${Math.round(seconds)} Sek`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `vor ${m} Min`;
  return `vor ${Math.floor(m / 60)} Std`;
}

export const STATE_LABELS: Record<string, string> = {
  idle: 'Bereit',
  printing: 'Druckt',
  downloading: 'Download',
  paused: 'Pausiert',
  error: 'Fehler',
  recoverable_error: 'Fehler (pausiert)',
  heating: 'Heizt',
  cooling: 'Kühlt',
  finished: 'Fertig',
  leveling: 'Nivelliert',
  cleaning: 'Reinigt',
  calibrating: 'Kalibriert',
  homing: 'Referenziert',
  auto_off: 'Auto-Off',
  unknown: 'Unbekannt',
  initializing: 'Startet',
  IDLE: 'Bereit',
  RUNNING: 'Druckt',
  PAUSE: 'Pausiert',
  PREPARE: 'Vorbereitung',
  FINISH: 'Fertig',
  FAILED: 'Fehlgeschlagen',
};

export function stateLabelDe(state: string): string {
  return STATE_LABELS[state] ?? (state || 'Unbekannt');
}

export function stateTone(state: string): 'accent' | 'success' | 'warning' | 'danger' | 'neutral' {
  switch (state) {
    case 'printing':
    case 'RUNNING':
      return 'success';
    case 'paused':
    case 'PAUSE':
    case 'heating':
    case 'cooling':
    case 'downloading':
    case 'PREPARE':
      return 'warning';
    case 'error':
    case 'recoverable_error':
    case 'FAILED':
      return 'danger';
    case 'finished':
    case 'FINISH':
      return 'accent';
    case 'idle':
    case 'IDLE':
      return 'accent';
    default:
      return 'neutral';
  }
}

export const LED_STATE_META: { key: string; label: string; colorIndex: number }[] = [
  { key: 'idle', label: 'Bereit', colorIndex: 0 },
  { key: 'printing', label: 'Druckt', colorIndex: 1 },
  { key: 'downloading', label: 'Download', colorIndex: 2 },
  { key: 'paused', label: 'Pausiert', colorIndex: 3 },
  { key: 'error', label: 'Fehler', colorIndex: 4 },
  { key: 'heating', label: 'Heizt', colorIndex: 5 },
  { key: 'cooling', label: 'Kühlt', colorIndex: 6 },
  { key: 'finished', label: 'Fertig', colorIndex: 7 },
  { key: 'leveling', label: 'Nivelliert', colorIndex: 8 },
  { key: 'cleaning', label: 'Reinigt', colorIndex: 9 },
  { key: 'calibrating', label: 'Kalibriert', colorIndex: 10 },
  { key: 'homing', label: 'Referenziert', colorIndex: 11 },
];

export const PREVIEW_STATES: { key: LedStateName; label: string }[] = [
  { key: 'idle', label: 'Bereit' },
  { key: 'printing', label: 'Druckt' },
  { key: 'paused', label: 'Pausiert' },
  { key: 'downloading', label: 'Download' },
  { key: 'heating', label: 'Heizt' },
  { key: 'cooling', label: 'Kühlt' },
  { key: 'finished', label: 'Fertig' },
  { key: 'error', label: 'Fehler' },
  { key: 'leveling', label: 'Nivelliert' },
  { key: 'cleaning', label: 'Reinigt' },
  { key: 'calibrating', label: 'Kalibriert' },
  { key: 'homing', label: 'Referenziert' },
  { key: 'auto_off', label: 'Auto-Off' },
];

export function rgbToHex(c: { r: number; g: number; b: number }): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
