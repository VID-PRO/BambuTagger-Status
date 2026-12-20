import { useEffect, useRef, useState } from 'react';
import type { LedColor, LedConfig } from '../lib/types';

function clamp(v: number, lo = 0, hi = 255) {
  return Math.max(lo, Math.min(hi, v));
}

function rgb(c: LedColor, mul: number): string {
  return `rgb(${clamp(c.r * mul)}, ${clamp(c.g * mul)}, ${clamp(c.b * mul)})`;
}

function stateColorIndex(state: string): number {
  switch (state) {
    case 'printing':
    case 'RUNNING':
      return 1;
    case 'downloading':
      return 2;
    case 'paused':
    case 'PAUSE':
      return 3;
    case 'error':
    case 'FAILED':
    case 'recoverable_error':
      return 4;
    case 'heating':
      return 5;
    case 'cooling':
      return 6;
    case 'finished':
    case 'FINISH':
      return 7;
    case 'leveling':
      return 8;
    case 'cleaning':
      return 9;
    case 'calibrating':
      return 10;
    case 'homing':
      return 11;
    default:
      return 0;
  }
}

function dirOf(state: string, led: LedConfig): number {
  if (state === 'downloading') return led.directions.download ? 1 : -1;
  if (state === 'printing' || state === 'RUNNING') return led.directions.printing ? 1 : -1;
  return led.directions.idle ? 1 : -1;
}

export function computeLedColors(
  state: string,
  led: LedConfig,
  progress: number,
  downloadProgress: number,
  connected: boolean,
  t: number,
  count: number,
): string[] {
  const out: string[] = new Array(count).fill('rgb(0, 0, 0)');
  if (!led.lightsEnabled) return out;
  const b = clamp(led.nightModeEnabled ? led.nightModeBrightness : led.brightness) / 255;
  const color = (idx: number): LedColor => led.colors[idx] ?? { r: 255, g: 255, b: 255 };

  if (!connected || state === 'unknown' || state === 'initializing' || state === '') {
    const dir = led.directions.rainbow ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const hue = (((i / count) * 360 + t * 70 * dir) % 360 + 360) % 360;
      out[i] = `hsl(${hue}, 100%, ${Math.round(18 + 32 * b)}%)`;
    }
    return out;
  }

  if (state === 'auto_off') return out;

  if (state === 'printing' || state === 'RUNNING' || state === 'downloading') {
    const isDl = state === 'downloading';
    const pct = Math.max(0, Math.min(100, isDl ? downloadProgress : progress));
    const litCount = Math.max(1, Math.round((pct / 100) * count));
    const dir = dirOf(state, led);
    const c = color(isDl ? 2 : 1);
    const headSpeed = 6;
    const head = Math.floor((t * headSpeed) % litCount);
    for (let i = 0; i < count; i++) {
      const progressPos = dir > 0 ? i : count - 1 - i;
      if (progressPos < litCount) {
        out[i] = progressPos === head ? rgb({ r: 255, g: 255, b: 255 }, b) : rgb(c, b);
      }
    }
    return out;
  }

  if (state === 'paused' || state === 'PAUSE') {
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3));
    const c = color(3);
    for (let i = 0; i < count; i++) out[i] = rgb(c, b * pulse);
    return out;
  }

  if (state === 'recoverable_error') {
    const c = color(Math.floor(t * 2) % 2 === 0 ? 3 : 4);
    for (let i = 0; i < count; i++) out[i] = rgb(c, b);
    return out;
  }

  if (state === 'error' || state === 'FAILED') {
    const on = Math.floor(t * 4) % 2 === 0;
    const c = color(4);
    for (let i = 0; i < count; i++) out[i] = on ? rgb(c, b) : 'rgb(0, 0, 0)';
    return out;
  }

  if (state === 'finished' || state === 'FINISH') {
    const c = color(7);
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3));
    const spark = Math.floor((t * 8) % count);
    for (let i = 0; i < count; i++) out[i] = rgb(c, b * pulse);
    if (spark >= 0 && spark < count) out[spark] = rgb({ r: 255, g: 255, b: 255 }, b);
    return out;
  }

  if (state === 'heating' || state === 'cooling' || state === 'leveling' || state === 'cleaning' || state === 'calibrating' || state === 'homing') {
    const idx = stateColorIndex(state);
    const c = color(idx);
    const dir = dirOf(state, led);
    const speed = state === 'cooling' ? 3.5 : 4.5;
    for (let i = 0; i < count; i++) {
      const wave = 0.5 + 0.5 * Math.sin(i * 0.55 - t * speed * dir + (idx % 3) * 1.1);
      const intensity = 0.25 + 0.75 * wave;
      out[i] = rgb(c, b * intensity);
    }
    return out;
  }

  // idle: breathing wave with gentle sparkle
  {
    const c = color(0);
    const dir = dirOf(state, led);
    for (let i = 0; i < count; i++) {
      const w = 0.5 + 0.5 * Math.sin(i * 0.5 + t * 3.2 * dir) * 0.55 + 0.25 * Math.sin(i * 0.22 + t * 1.2);
      const breath = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.7));
      out[i] = rgb(c, b * Math.max(0.15, Math.min(1, w * breath)));
    }
    const spark = Math.floor((t * 5) % (count * 2));
    if (spark < count) out[dir > 0 ? spark : count - 1 - spark] = rgb(c, b * 1.2);
    return out;
  }
}

export function LedStrip({
  state,
  led,
  progress,
  downloadProgress,
  connected,
}: {
  state: string;
  led: LedConfig;
  progress: number;
  downloadProgress: number;
  connected: boolean;
}) {
  const total = Math.max(1, Math.min(300, led.ledCount || 26));
  const shown = Math.min(total, 60);
  const [tick, setTick] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    let last = 0;
    const loop = (now: number) => {
      if (now - last > 40) {
        last = now;
        setTick((v) => v + 1);
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, []);
  void tick;
  const t = performance.now() / 1000;
  const effectiveProgress = state === 'printing' || state === 'RUNNING' ? Math.max(progress, 8) : progress;
  const effectiveDownload = state === 'downloading' ? Math.max(downloadProgress, 12) : downloadProgress;
  const colors = computeLedColors(state, led, effectiveProgress, effectiveDownload, connected, t, shown);
  return (
    <div className="led-strip-wrap">
      <div className="led-strip" role="img" aria-label={`LED-Streifen: ${led.ledCount} LEDs`}>
        {colors.map((c, i) => (
          <span key={i} className="led-dot" style={{ background: c, boxShadow: c === 'rgb(0, 0, 0)' ? 'none' : `0 0 8px ${c}` }} />
        ))}
      </div>
      <div className="led-strip-caption">
        <span>{led.ledCount} LEDs · GPIO {led.ledPin}</span>
        <span>{Math.round(((led.nightModeEnabled ? led.nightModeBrightness : led.brightness) / 255) * 100)} %</span>
      </div>
    </div>
  );
}
