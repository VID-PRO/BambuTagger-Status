import { ArrowRight, Lightbulb, Moon, Power, SlidersHorizontal } from 'lucide-react';
import { PageHeader, PageLoading } from '../components/PageHeader';
import { effectiveLedState } from '../components/StatusRail';
import { Badge, Button, Callout, Card, ProgressBar, Segmented, Slider, Toggle } from '../components/ui';
import { formatDuration, formatTemp, relativeAge, stateLabelDe, stateTone, STATE_LABELS, LED_STATE_META } from '../lib/format';
import { useStatus } from '../lib/store';
import type { DemoControls } from '../lib/types';

function StatTile({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'accent' | 'warning' | 'danger' }) {
  return (
    <div className="stat-tile">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone ? `tone-text-${tone}` : ''}`}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

const DEMO_STATES: { value: DemoControls['status']; label: string }[] = [
  { value: 'printing', label: 'Druckt' },
  { value: 'paused', label: 'Pausiert' },
  { value: 'downloading', label: 'Download' },
  { value: 'heating', label: 'Heizt' },
  { value: 'cooling', label: 'Kühlt' },
  { value: 'idle', label: 'Bereit' },
  { value: 'finished', label: 'Fertig' },
  { value: 'error', label: 'Fehler' },
  { value: 'leveling', label: 'Nivelliert' },
  { value: 'cleaning', label: 'Reinigt' },
  { value: 'calibrating', label: 'Kalibriert' },
  { value: 'homing', label: 'Referenziert' },
  { value: 'auto_off', label: 'Auto-Off' },
];

export function OverviewPage() {
  const k = useStatus();
  const s = k.status;
  const cfg = k.config;
  if (!s || !cfg) return <PageLoading />;
  const p = s.printer;
  const led = s.led;
  const effective = effectiveLedState(k);
  const connected = p.link === 'connected';
  const tone = stateTone(effective);
  const sim = k.demoSim;
  const activeColor = k.mode === 'demo' && sim ? (sim.lightsOn ? sim.status : 'auto_off') : effective;
  const colorMeta = LED_STATE_META.find((m) => m.key === activeColor) ?? LED_STATE_META[0];
  const activeColorRgb = led.colors[colorMeta.colorIndex] ?? { r: 255, g: 255, b: 255 };
  const brightnessPct = Math.round(((led.nightModeEnabled ? led.nightModeBrightness : led.brightness) / 255) * 100);

  return (
    <>
      <PageHeader
        eyebrow="ÜBERSICHT"
        title={
          <>
            Dein Drucker. <span className="accent">Im richtigen Licht.</span>
          </>
        }
        lead="Live-Druckerdaten, LED-Steuerung und Vorschau des Status-Streifens – an einem Ort."
      />

      {!connected ? (
        <Card className="hero-status">
          <div className="hero-status-top">
            <div>
              <div className="eyebrow">DRUCKER</div>
              <h2 className="hero-name">{p.configured ? cfg.printer.host || 'Bambu Lab Drucker' : 'Kein Drucker eingerichtet'}</h2>
              {p.configured && <div className="muted small">MQTT-Modus: {p.mqttMode === 'global' ? 'Global (Cloud)' : 'Lokal (LAN)'} · SN {cfg.printer.serial || '–'}</div>}
            </div>
            <Badge tone={p.configured ? 'warning' : 'muted'} dot>
              {p.configured ? 'Verbinde …' : 'Nicht konfiguriert'}
            </Badge>
          </div>
          {!p.configured ? (
            <Callout tone="info" title="Noch kein Drucker verbunden">
              Richte deinen Bambu-Lab-Drucker auf der Drucker-Seite ein – lokal per IP, Seriennummer und Zugangscode oder im Global-Modus über Bambu Cloud.{' '}
              <a className="inline-link" href="#/printer">
                Drucker einrichten <ArrowRight size={13} />
              </a>
            </Callout>
          ) : (
            <Callout tone="info" title="Warte auf Druckerdaten …">
              Die LED zeigt so lange den Regenbogen, bis Statusdaten ankommen. Prüfe auf der Drucker-Seite IP, Seriennummer und Zugangscode.
            </Callout>
          )}
        </Card>
      ) : (
        <>
          <Card className="hero-status">
            <div className="hero-status-top">
              <div>
                <div className="eyebrow">DRUCKER</div>
                <h2 className="hero-name">{p.filename || 'Bambu Lab Drucker'}</h2>
                <div className="muted small">
                  {cfg.printer.host || '–'} · SN {cfg.printer.serial || '–'} · {relativeAge(p.updatedAgoSec)} aktualisiert
                </div>
              </div>
              <div className="hero-status-right">
                <Badge tone={tone} dot>
                  {stateLabelDe(p.status)}
                </Badge>
              </div>
            </div>
            <div className="hero-progress-row">
              <ProgressBar value={p.progress} tone={p.status === 'paused' ? 'warning' : p.status === 'error' ? 'danger' : 'accent'} />
              <span className="hero-progress-num">{p.progress}%</span>
            </div>
            <div className="hero-meta-row">
              <span>{p.totalLayers > 0 ? `Schicht ${p.currentLayer} / ${p.totalLayers}` : 'Keine Schichtdaten'}</span>
              <span>{p.status === 'finished' ? 'Druck abgeschlossen' : p.remainingTime > 0 ? `Restzeit ${formatDuration(p.remainingTime)}` : '–'}</span>
            </div>
          </Card>

          <div className="stat-grid">
            <StatTile label="Fortschritt" value={`${p.progress}%`} sub={p.status === 'finished' ? 'Fertig' : `${p.currentLayer} von ${p.totalLayers || '–'} Schichten`} />
            <StatTile
              label="Restzeit"
              value={p.remainingTime > 0 ? formatDuration(p.remainingTime) : '–'}
              sub={p.status === 'finished' ? 'Abgeschlossen' : 'Geschätzt'}
            />
            <StatTile label="Düse" value={formatTemp(p.nozzleTemp)} sub={p.targetNozzleTemp > 0 ? `Ziel ${formatTemp(p.targetNozzleTemp)}` : 'Kein Ziel'} tone={p.targetNozzleTemp > p.nozzleTemp + 2 ? 'warning' : undefined} />
            <StatTile label="Druckbett" value={formatTemp(p.bedTemp)} sub={p.targetBedTemp > 0 ? `Ziel ${formatTemp(p.targetBedTemp)}` : 'Kein Ziel'} tone={p.targetBedTemp > p.bedTemp + 2 ? 'warning' : undefined} />
            <StatTile label="Download" value={`${p.downloadProgress}%`} sub="Datei-Vorbereitung" />
            <StatTile label="MQTT" value={p.mqttConnected ? 'Verbunden' : 'Getrennt'} sub={p.mqttMode === 'global' ? 'Global (Cloud)' : 'Lokal (LAN)'} tone={p.mqttConnected ? undefined : 'danger'} />
            <StatTile label="LED-Zustand" value={STATE_LABELS[effective] ?? stateLabelDe(effective)} sub={`${led.ledCount} LEDs · ${brightnessPct}% Helligkeit`} tone={tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : 'accent'} />
            <StatTile label="Fernsteuerung" value={cfg.printer.remote.enabled ? (cfg.printer.remote.connected ? 'Verbunden' : 'Offline') : 'Aus'} sub={cfg.printer.remote.enabled ? cfg.printer.remote.server : 'MQTT-Steuerung deaktiviert'} />
          </div>

          {p.hasError && (
            <Callout tone="danger" title="Druckermeldung">
              {p.errorMessage || 'Der Drucker meldet einen Fehler.'}
            </Callout>
          )}
        </>
      )}

      <div className="two-col">
        <Card
          eyebrow="LED-STREIFEN"
          title="Schnellzugriff"
          subtitle="Änderungen werden sofort auf dem Streifen angewendet."
          action={
            <a className="inline-link" href="#/leds">
              LEDs &amp; Farben <ArrowRight size={14} />
            </a>
          }
        >
          <Toggle
            label={
              <span className="inline-flex gap-xs">
                <Power size={14} /> Licht eingeschaltet
              </span>
            }
            hint="Schaltet den LED-Streifen mit einer kurzen Animation aus oder ein."
            checked={led.lightsEnabled}
            onChange={(v) => void k.setLights(v)}
          />
          <div className="spacer-sm" />
          <Slider
            label="Helligkeit"
            value={led.brightness}
            min={5}
            max={255}
            step={5}
            format={(v) => `${Math.round((v / 255) * 100)} %`}
            onChange={(v) => void k.updateLed({ brightness: v })}
          />
          <div className="setting-row">
            <div>
              <div className="field-label inline-flex gap-xs">
                <Moon size={14} /> Nachtmodus
              </div>
              <div className="field-hint">Dimmt den Streifen auf die Nacht-Helligkeit.</div>
            </div>
            <Toggle checked={led.nightModeEnabled} onChange={(v) => void k.updateLed({ nightModeEnabled: v })} label="" />
          </div>
          {led.nightModeEnabled && (
            <Slider
              label="Nacht-Helligkeit"
              value={led.nightModeBrightness}
              min={5}
              max={255}
              step={5}
              format={(v) => `${Math.round((v / 255) * 100)} %`}
              onChange={(v) => void k.updateLed({ nightModeBrightness: v })}
            />
          )}
          <p className="field-hint">
            Aktueller Zustand: <strong>{STATE_LABELS[effective] ?? stateLabelDe(effective)}</strong> · Farbe{' '}
            <span className="led-color-dot" style={{ background: `rgb(${activeColorRgb.r}, ${activeColorRgb.g}, ${activeColorRgb.b})` }} />{' '}
            <span className="mono">
              #{[activeColorRgb.r, activeColorRgb.g, activeColorRgb.b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}
            </span>
          </p>
        </Card>

        <Card eyebrow="ANZEIGE" title="Farben & Vorschau" subtitle="Teste jeden Zustand direkt auf dem LED-Streifen.">
          <p className="card-text">
            Wähle rechts in der Vorschau einen Zustand oder passe auf der LED-Seite Farben, Animationsrichtungen und Helligkeit für alle 12 Druckerzustände an.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-md" href="#/leds">
              <span>LEDs konfigurieren</span>
            </a>
            <a className="btn btn-ghost btn-md" href="#/printer">
              <span>Drucker &amp; MQTT</span>
            </a>
          </div>
          <div className="info-tiles">
            <div className="info-tile">
              <Lightbulb size={16} />
              <div>
                <strong>Aktive Farbe</strong>
                <span className="muted small">
                  {colorMeta.label} · RGB {activeColorRgb.r}, {activeColorRgb.g}, {activeColorRgb.b}
                </span>
              </div>
            </div>
            <div className="info-tile">
              <SlidersHorizontal size={16} />
              <div>
                <strong>Streifen</strong>
                <span className="muted small">{led.ledCount} LEDs auf GPIO {led.ledPin}</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {k.mode === 'demo' && sim && (
        <Card
          eyebrow="DEMO-MODUS"
          title="Live-Simulation"
          subtitle="Steuere den simulierten Drucker, um Vorschau und LED-Animationen zu testen."
          action={<SlidersHorizontal size={18} className="muted" />}
        >
          <div className="field-label">Druckerzustand</div>
          <Segmented
            className="wrap"
            options={DEMO_STATES.map((x) => ({ value: x.value, label: x.label }))}
            value={sim.status}
            onChange={(v) => k.setDemoSim({ status: v })}
          />
          <div className="sim-grid">
            <Slider label="Fortschritt" value={sim.progress} min={0} max={100} format={(v) => `${v}%`} onChange={(v) => k.setDemoSim({ progress: v, layerCur: Math.round((v / 100) * sim.layerTotal) })} />
            <Slider label="Download" value={sim.downloadProgress} min={0} max={100} format={(v) => `${v}%`} onChange={(v) => k.setDemoSim({ downloadProgress: v })} />
            <Slider label="Restzeit" value={sim.remainingMin} min={0} max={300} step={5} format={(v) => formatDuration(v)} onChange={(v) => k.setDemoSim({ remainingMin: v })} />
            <Slider label="Düsentemperatur" value={Math.round(sim.nozzle)} min={0} max={300} format={(v) => `${v} °C`} onChange={(v) => k.setDemoSim({ nozzle: v })} />
            <Slider label="Betttemperatur" value={Math.round(sim.bed)} min={0} max={110} format={(v) => `${v} °C`} onChange={(v) => k.setDemoSim({ bed: v })} />
            <Slider label="LED-Helligkeit" value={cfg.led.brightness} min={5} max={255} step={5} format={(v) => `${Math.round((v / 255) * 100)} %`} onChange={(v) => void k.updateLed({ brightness: v })} />
          </div>
          <p className="field-hint">
            Hinweis: Im Demo-Modus bleiben Änderungen nur in diesem Browser gespeichert. Mit einer echten Statusleuchte verbindest du dich über „Gerät verbinden“ in der Seitenleiste.
          </p>
        </Card>
      )}
    </>
  );
}
