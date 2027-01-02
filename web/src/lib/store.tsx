import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { HttpBackend, probeDevice, type Backend } from './backend';
import { MockBackend } from './mock';
import type {
  ApUpdate,
  AuthResult,
  ConfigResponse,
  DemoControls,
  LedUpdate,
  LogLine,
  PrinterUpdate,
  StatusResponse,
  WifiNetwork,
  WifiUpdate,
} from './types';

const DEVICE_KEY = 'bambutagger-glowbuddy.remoteDevice';

export interface ToastItem {
  id: number;
  kind: 'ok' | 'error' | 'info';
  text: string;
}

interface StatusContextValue {
  ready: boolean;
  backend: Backend | null;
  mode: 'live' | 'remote' | 'demo';
  status: StatusResponse | null;
  config: ConfigResponse | null;
  connected: boolean;
  lastError: string | null;
  toasts: ToastItem[];
  toast(text: string, kind?: ToastItem['kind']): void;
  dismissToast(id: number): void;
  refresh(): Promise<void>;
  setPreview(state: string | null): Promise<void>;
  updateLed(patch: LedUpdate): Promise<boolean>;
  setLights(enabled: boolean): Promise<void>;
  updatePrinter(update: PrinterUpdate): Promise<boolean>;
  updateWifi(update: WifiUpdate): Promise<boolean>;
  updateAp(update: ApUpdate): Promise<boolean>;
  scanWifi(): Promise<WifiNetwork[]>;
  authLogin(email: string, password: string): Promise<AuthResult>;
  authVerify(email: string, code: string): Promise<AuthResult>;
  authRenew(email: string, password: string): Promise<AuthResult>;
  uploadFirmware(file: File, onProgress: (pct: number) => void): Promise<void>;
  checkRelease(): Promise<import('./types').ReleaseInfo>;
  updateFromGithub(): Promise<{ tag?: string }>;
  reboot(): Promise<void>;
  factoryReset(): Promise<void>;
  getLogs(): Promise<LogLine[]>;
  connectRemote(url: string): Promise<boolean>;
  switchToDemo(): void;
  demoSim: DemoControls | null;
  setDemoSim(patch: Partial<DemoControls>): void;
}

const StatusContext = createContext<StatusContextValue | null>(null);

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function StatusProvider({ children }: { children: React.ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [connected, setConnected] = useState(true);
  const [lastError, setLastError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [demoSim, setDemoSimState] = useState<DemoControls | null>(null);
  const failRef = useRef(0);
  const ledSeq = useRef(0);
  const toastId = useRef(1);
  const backendRef = useRef<Backend | null>(null);
  backendRef.current = backend;

  const toast = useCallback((text: string, kind: ToastItem['kind'] = 'info') => {
    const id = toastId.current++;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  // ---- backend detection -------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const forcedDemo = params.get('demo') === '1';
      const paramDevice = params.get('device');
      try {
        if (paramDevice) localStorage.setItem(DEVICE_KEY, paramDevice);
        if (forcedDemo) localStorage.removeItem(DEVICE_KEY);
      } catch {
        /* ignore */
      }
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(DEVICE_KEY);
      } catch {
        /* ignore */
      }
      const candidates: { base: string; kind: 'remote' | 'live' }[] = [];
      if (saved && !forcedDemo) candidates.push({ base: saved, kind: 'remote' });
      if (/^https?:$/.test(window.location.protocol) && !forcedDemo) candidates.push({ base: '', kind: 'live' });
      let found: Backend | null = null;
      for (const c of candidates) {
        if (c.base && c.base.replace(/\/+$/, '') === window.location.origin) continue;
        const meta = await probeDevice(c.base, c.kind === 'live' ? 2500 : 1600);
        if (meta) {
          found = new HttpBackend(c.base, c.kind);
          break;
        }
      }
      if (!found) {
        const mock = await MockBackend.create();
        found = mock;
        if (!cancelled) setDemoSimState(mock.sim);
      }
      if (!cancelled) setBackend(found);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- initial load + polling --------------------------------------------
  useEffect(() => {
    if (!backend) return;
    let cancelled = false;
    failRef.current = 0;
    (async () => {
      try {
        const cfg = await backend.getConfig();
        if (!cancelled) setConfig(cfg);
      } catch (e) {
        if (!cancelled) setLastError(errText(e));
      }
      try {
        const st = await backend.getStatus();
        if (!cancelled) {
          setStatus(st);
          setConnected(true);
        }
      } catch (e) {
        if (!cancelled) setLastError(errText(e));
      }
      if (!cancelled) setReady(true);
    })();

    let stopped = false;
    let timer = 0;
    const tick = async () => {
      if (stopped) return;
      if (document.hidden) {
        timer = window.setTimeout(tick, 800);
        return;
      }
      try {
        const s = await backend.getStatus();
        if (stopped) return;
        failRef.current = 0;
        setStatus(s);
        setConnected(true);
        setLastError(null);
      } catch (e) {
        failRef.current++;
        if (failRef.current >= 2 && !stopped) {
          setConnected(false);
          setLastError(errText(e));
        }
      }
      if (!stopped) timer = window.setTimeout(tick, backend.kind === 'demo' ? 250 : 500);
    };
    timer = window.setTimeout(tick, 250);
    const onVisible = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [backend]);

  const refresh = useCallback(async () => {
    const b = backendRef.current;
    if (!b) return;
    try {
      const [s, c] = await Promise.all([b.getStatus(), b.getConfig()]);
      setStatus(s);
      setConfig(c);
      setConnected(true);
      setLastError(null);
    } catch (e) {
      setLastError(errText(e));
    }
  }, []);

  const requireBackend = useCallback((): Backend => {
    if (!backendRef.current) throw new Error('Backend nicht bereit');
    return backendRef.current;
  }, []);

  const setPreview = useCallback(
    async (state: string | null) => {
      const b = requireBackend();
      try {
        await b.setPreview(state);
        setStatus((s) => (s ? { ...s, preview: state } : s));
        await refresh();
      } catch (e) {
        toast(errText(e), 'error');
      }
    },
    [refresh, requireBackend, toast],
  );

  const updateLed = useCallback(
    async (patch: LedUpdate) => {
      const b = requireBackend();
      const seq = ++ledSeq.current;
      let previous: ConfigResponse['led'] | null = null;
      setConfig((c) => {
        if (!c) return c;
        previous = c.led;
        return {
          ...c,
          led: {
            ...c.led,
            ...patch,
            colors: patch.colors ?? c.led.colors,
            directions: patch.directions ? { ...c.led.directions, ...patch.directions } : c.led.directions,
          },
        };
      });
      try {
        const r = await b.updateLed(patch);
        if (seq === ledSeq.current) setConfig(r.config);
        if (r.rebootRequired) toast('LED-Hardware geändert – Gerät startet neu …', 'info');
        if (b.kind === 'demo' && patch.lightsEnabled !== undefined) {
          (b as MockBackend).sim.lightsOn = patch.lightsEnabled;
        }
        return r.rebootRequired;
      } catch (e) {
        if (seq === ledSeq.current) {
          setConfig((c) => (c && previous ? { ...c, led: previous } : c));
        }
        toast(errText(e), 'error');
        return false;
      }
    },
    [requireBackend, toast],
  );

  const setLights = useCallback(
    async (enabled: boolean) => {
      const b = requireBackend();
      setConfig((c) => (c ? { ...c, led: { ...c.led, lightsEnabled: enabled } } : c));
      setStatus((s) => (s ? { ...s, led: { ...s.led, lightsEnabled: enabled } } : s));
      try {
        await b.setLights(enabled);
        if (b.kind === 'demo') (b as MockBackend).sim.lightsOn = enabled;
        window.setTimeout(() => void refresh(), b.kind === 'demo' ? 150 : 1300);
      } catch (e) {
        toast(errText(e), 'error');
        void refresh();
      }
    },
    [refresh, requireBackend, toast],
  );

  const updatePrinter = useCallback(
    async (update: PrinterUpdate) => {
      const b = requireBackend();
      try {
        const r = await b.updatePrinter(update);
        setConfig(r.config);
        await refresh();
        if (r.rebootRequired) toast('Druckerkonfiguration gespeichert – Gerät startet neu …', 'info');
        else toast('Druckerkonfiguration gespeichert', 'ok');
        return r.rebootRequired;
      } catch (e) {
        toast(errText(e), 'error');
        return false;
      }
    },
    [refresh, requireBackend, toast],
  );

  const updateWifi = useCallback(
    async (update: WifiUpdate) => {
      const b = requireBackend();
      try {
        const r = await b.updateWifi(update);
        setConfig(r.config);
        await refresh();
        if (r.rebootRequired) toast('WLAN gespeichert – Gerät startet neu …', 'info');
        return r.rebootRequired;
      } catch (e) {
        toast(errText(e), 'error');
        return false;
      }
    },
    [refresh, requireBackend, toast],
  );

  const updateAp = useCallback(
    async (update: ApUpdate) => {
      const b = requireBackend();
      try {
        const r = await b.updateAp(update);
        setConfig(r.config);
        await refresh();
        if (r.rebootRequired) toast('Hotspot gespeichert – Gerät startet neu …', 'info');
        return r.rebootRequired;
      } catch (e) {
        toast(errText(e), 'error');
        return false;
      }
    },
    [refresh, requireBackend, toast],
  );

  const scanWifi = useCallback(() => requireBackend().scanWifi(), [requireBackend]);

  const authLogin = useCallback(
    async (email: string, password: string) => {
      const b = requireBackend();
      const r = await b.authLogin(email, password);
      await refresh();
      if (r.success && r.hasTokens) toast('Anmeldung erfolgreich', 'ok');
      else if (r.success && r.needVerify) toast('Bestätigungscode wurde per E-Mail gesendet', 'info');
      else toast(r.error || 'Anmeldung fehlgeschlagen', 'error');
      return r;
    },
    [refresh, requireBackend, toast],
  );

  const authVerify = useCallback(
    async (email: string, code: string) => {
      const b = requireBackend();
      const r = await b.authVerify(email, code);
      await refresh();
      if (r.success && r.hasTokens) toast('Verifizierung erfolgreich – Token gespeichert', 'ok');
      else toast(r.error || 'Verifizierung fehlgeschlagen', 'error');
      return r;
    },
    [refresh, requireBackend, toast],
  );

  const authRenew = useCallback(
    async (email: string, password: string) => {
      const b = requireBackend();
      const r = await b.authRenew(email, password);
      await refresh();
      if (r.success && r.hasTokens) toast('Token erneuert', 'ok');
      else toast(r.error || 'Token-Erneuerung fehlgeschlagen', 'error');
      return r;
    },
    [refresh, requireBackend, toast],
  );

  const uploadFirmware = useCallback(
    async (file: File, onProgress: (pct: number) => void) => {
      const b = requireBackend();
      await b.uploadFirmware(file, onProgress);
    },
    [requireBackend],
  );

  const checkRelease = useCallback(
    () => requireBackend().checkRelease(),
    [requireBackend],
  );

  const updateFromGithub = useCallback(
    () => requireBackend().updateFromGithub(),
    [requireBackend],
  );

  const reboot = useCallback(async () => {
    const b = requireBackend();
    try {
      await b.reboot();
      toast('Neustart wird durchgeführt …', 'info');
    } catch (e) {
      toast(errText(e), 'error');
    }
  }, [requireBackend, toast]);

  const factoryReset = useCallback(async () => {
    const b = requireBackend();
    try {
      await b.factoryReset();
      ledSeq.current++;
      try {
        const [cfg, st] = await Promise.all([b.getConfig(), b.getStatus()]);
        setConfig(cfg);
        setStatus(st);
      } catch {
        /* device is rebooting */
      }
      if (b instanceof MockBackend) setDemoSimState(b.sim);
      toast('Werkseinstellungen wiederhergestellt – Gerät startet neu', 'ok');
    } catch (e) {
      toast(errText(e), 'error');
    }
  }, [requireBackend, toast]);

  const getLogs = useCallback(() => requireBackend().getLogs(), [requireBackend]);

  const connectRemote = useCallback(
    async (url: string) => {
      const cleaned = url.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(cleaned)) {
        toast('Bitte eine vollständige Adresse angeben, z. B. http://bambuled.local', 'error');
        return false;
      }
      const meta = await probeDevice(cleaned, 2500);
      if (!meta) {
        toast(`Kein BambuTagger-GlowBuddy unter ${cleaned} erreichbar.`, 'error');
        return false;
      }
      try {
        localStorage.setItem(DEVICE_KEY, cleaned);
      } catch {
        /* ignore */
      }
      const b = new HttpBackend(cleaned, 'remote');
      setReady(false);
      setStatus(null);
      setDemoSimState(null);
      setBackend(b);
      toast(`Mit ${meta.name} unter ${cleaned} verbunden`, 'ok');
      return true;
    },
    [toast],
  );

  const switchToDemo = useCallback(() => {
    try {
      localStorage.removeItem(DEVICE_KEY);
    } catch {
      /* ignore */
    }
    (async () => {
      const mock = await MockBackend.create();
      setReady(false);
      setStatus(null);
      setConfig(null);
      setDemoSimState(mock.sim);
      setBackend(mock);
      toast('Demo-Modus aktiviert', 'info');
    })();
  }, [toast]);

  const setDemoSim = useCallback((patch: Partial<DemoControls>) => {
    const b = backendRef.current;
    if (!b || b.kind !== 'demo' || !b.setDemoSim) return;
    b.setDemoSim(patch);
    setDemoSimState({ ...(b as MockBackend).sim });
    void (async () => {
      try {
        const s = await b.getStatus();
        setStatus(s);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  useEffect(() => {
    if (backend?.kind !== 'demo' || !backend.setDemoSim) return;
    const t = window.setInterval(() => setDemoSimState({ ...(backend as MockBackend).sim }), 300);
    return () => window.clearInterval(t);
  }, [backend]);

  const value = useMemo<StatusContextValue>(
    () => ({
      ready,
      backend,
      mode: backend?.kind ?? 'live',
      status,
      config,
      connected,
      lastError,
      toasts,
      toast,
      dismissToast,
      refresh,
      setPreview,
      updateLed,
      setLights,
      updatePrinter,
      updateWifi,
      updateAp,
      scanWifi,
      authLogin,
      authVerify,
      authRenew,
      uploadFirmware,
      checkRelease,
      updateFromGithub,
      reboot,
      factoryReset,
      getLogs,
      connectRemote,
      switchToDemo,
      demoSim,
      setDemoSim,
    }),
    [
      ready, backend, status, config, connected, lastError, toasts, toast, dismissToast, refresh, setPreview,
      updateLed, setLights, updatePrinter, updateWifi, updateAp, scanWifi, authLogin, authVerify, authRenew,
      uploadFirmware, checkRelease, updateFromGithub, reboot, factoryReset, getLogs, connectRemote, switchToDemo, demoSim, setDemoSim,
    ],
  );

  return <StatusContext.Provider value={value}>{children}</StatusContext.Provider>;
}

export function useStatus(): StatusContextValue {
  const ctx = useContext(StatusContext);
  if (!ctx) throw new Error('useStatus must be used within StatusProvider');
  return ctx;
}
