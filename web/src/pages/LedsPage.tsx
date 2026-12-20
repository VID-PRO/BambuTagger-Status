import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Lightbulb, Moon, Palette, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { PageHeader, PageLoading } from '../components/PageHeader';
import { Button, Callout, Card, Slider, TextField, Toggle } from '../components/ui';
import { LED_STATE_META, hexToRgb, rgbToHex } from '../lib/format';
import { DEFAULT_COLORS } from '../lib/mock';
import { useStatus } from '../lib/store';
import type { LedColor } from '../lib/types';

const DIRECTION_ROWS: { key: 'rainbow' | 'idle' | 'printing' | 'download'; label: string; hint: string }[] = [
  { key: 'rainbow', label: 'Regenbogen', hint: 'Regenbogen-Animation (kein Drucker / unbekannter Zustand).' },
  { key: 'idle', label: 'Bereit & Wellen', hint: 'Leerlauf-Welle sowie die Wellen bei Heizen, Kühlen, Nivellieren usw.' },
  { key: 'printing', label: 'Druckt', hint: 'Fortschrittsbalken beim Drucken.' },
  { key: 'download', label: 'Download', hint: 'Fortschrittsbalken beim Herunterladen/Vorbereiten.' },
];

export function LedsPage() {
  const k = useStatus();
  const s = k.status;
  const cfg = k.config;
  const led = cfg?.led;
  const [count, setCount] = useState('26');
  const [pin, setPin] = useState('16');
  const [countTouched, setCountTouched] = useState(false);
  const [pinTouched, setPinTouched] = useState(false);
  const [savingHw, setSavingHw] = useState(false);
  const [hexDraft, setHexDraft] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!led) return;
    setCount(String(led.ledCount));
    setPin(String(led.ledPin));
  }, [led?.ledCount, led?.ledPin]);

  if (!s || !cfg || !led) return <PageLoading />;

  const countNum = Number(count);
  const pinNum = Number(pin);
  const countError = !Number.isInteger(countNum) || countNum < 1 || countNum > 300 ? '1 bis 300 LEDs erlaubt.' : undefined;
  const pinError = !Number.isInteger(pinNum) || pinNum < 0 || pinNum > 48 || [6, 7, 8, 9, 10, 11].includes(pinNum) ? 'Ungültiger GPIO (0–48, nicht 6–11).' : undefined;
  const hwChanged = countNum !== led.ledCount || pinNum !== led.ledPin;

  const saveHardware = async () => {
    setSavingHw(true);
    try {
      await k.updateLed({ ledCount: countNum, ledPin: pinNum });
    } finally {
      setSavingHw(false);
    }
  };

  const setColor = (index: number, next: LedColor) => {
    const colors = led.colors.map((c, i) => (i === index ? next : c));
    void k.updateLed({ colors });
  };

  const applyHex = (index: number, value: string) => {
    const parsed = hexToRgb(value);
    if (parsed) setColor(index, parsed);
  };

  return (
    <>
      <PageHeader
        eyebrow="LEDS · FARBEN, HELLIGKEIT & ANIMATION"
        title={
          <>
            Jeder Zustand. <span className="accent">Die passende Farbe.</span>
          </>
        }
        lead="Passe alle 12 Druckerzustände an, stelle Helligkeit und Nachtmodus ein und lege fest, wie die Animationen laufen. Änderungen erscheinen sofort auf dem LED-Streifen."
      />

      <Card
        eyebrow="FARBEN"
        title="Zustandsfarben"
        subtitle="Jeder Zustand nutzt eine eigene Farbe; die Vorschau rechts zeigt den aktuell gewählten Zustand."
        action={
          <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => void k.updateLed({ colors: DEFAULT_COLORS.map((c) => ({ ...c })) })}>
            Standardfarben
          </Button>
        }
      >
        <div className="led-color-grid">
          {LED_STATE_META.map((meta) => {
            const color = led.colors[meta.colorIndex] ?? { r: 255, g: 255, b: 255 };
            const hex = rgbToHex(color);
            const draft = hexDraft[meta.colorIndex] ?? hex;
            return (
              <div key={meta.key} className="led-color-row">
                <span className="led-color-swatch" style={{ background: hex }} />
                <div className="led-color-copy">
                  <strong>{meta.label}</strong>
                  <span className="muted small">{meta.key}</span>
                </div>
                <input
                  type="color"
                  className="led-color-input"
                  value={hex}
                  aria-label={`Farbe ${meta.label}`}
                  onChange={(e) => setColor(meta.colorIndex, hexToRgb(e.target.value) ?? color)}
                />
                <input
                  className="input input-sm led-hex-input mono"
                  value={draft}
                  spellCheck={false}
                  aria-label={`Hex-Farbe ${meta.label}`}
                  onChange={(e) => setHexDraft((d) => ({ ...d, [meta.colorIndex]: e.target.value }))}
                  onBlur={(e) => {
                    applyHex(meta.colorIndex, e.target.value);
                    setHexDraft((d) => {
                      const next = { ...d };
                      delete next[meta.colorIndex];
                      return next;
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                />
              </div>
            );
          })}
        </div>
        <p className="field-hint">Tipp: Für die Hex-Felder reicht die Eingabe von <code>#RRGGBB</code> – mit Enter oder Fokuswechsel wird sie übernommen.</p>
      </Card>

      <div className="two-col">
        <Card eyebrow="HELLIGKEIT" title="Licht & Nachtmodus" subtitle="Der Nachtmodus nutzt eine eigene, niedrigere Helligkeit.">
          <Toggle
            label={
              <span className="inline-flex gap-xs">
                <Lightbulb size={14} /> LED-Streifen eingeschaltet
              </span>
            }
            hint="Aus = Streifen dunkel (mit Ausblendanimation)."
            checked={led.lightsEnabled}
            onChange={(v) => void k.setLights(v)}
          />
          <Slider
            label="Helligkeit"
            value={led.brightness}
            min={5}
            max={255}
            step={5}
            format={(v) => `${Math.round((v / 255) * 100)} % (${v})`}
            onChange={(v) => void k.updateLed({ brightness: v })}
            hint="Skaliert alle Zustandsfarben und Animationen."
          />
          <div className="spacer-sm" />
          <Toggle
            label={
              <span className="inline-flex gap-xs">
                <Moon size={14} /> Nachtmodus aktiv
              </span>
            }
            hint="Ersetzt die normale Helligkeit durch die Nacht-Helligkeit."
            checked={led.nightModeEnabled}
            onChange={(v) => void k.updateLed({ nightModeEnabled: v })}
          />
          <Slider
            label="Nacht-Helligkeit"
            value={led.nightModeBrightness}
            min={5}
            max={255}
            step={5}
            format={(v) => `${Math.round((v / 255) * 100)} % (${v})`}
            onChange={(v) => void k.updateLed({ nightModeBrightness: v })}
            disabled={!led.nightModeEnabled}
          />
        </Card>

        <Card eyebrow="ANIMATION" title="Laufrichtung & Verhalten" subtitle="Bestimmt, in welche Richtung Fortschritt und Wellen laufen.">
          <div className="switch-stack">
            {DIRECTION_ROWS.map((row) => {
              const on = led.directions[row.key];
              return (
                <div key={row.key} className="setting-row">
                  <div>
                    <div className="field-label inline-flex gap-xs">
                      {on ? <ArrowUp size={14} /> : <ArrowDown size={14} />} {row.label}
                    </div>
                    <div className="field-hint">{row.hint}</div>
                  </div>
                  <Button
                    variant={on ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => void k.updateLed({ directions: { [row.key]: !on } })}
                  >
                    {on ? 'Vorwärts' : 'Rückwärts'}
                  </Button>
                </div>
              );
            })}
          </div>
          <Toggle
            label="P1-Serie-Modus"
            hint="Verhindert, dass der Kühlzustand während eines laufenden Drucks (Fortschritt 1–99 %) übernimmt."
            checked={led.p1SeriesMode}
            onChange={(v) => void k.updateLed({ p1SeriesMode: v })}
          />
        </Card>
      </div>

      <div className="two-col">
        <Card eyebrow="VERHALTEN" title="Leerlauf & Auto-Off" subtitle="Nach dieser Zeit im Zustand „Bereit“ schaltet der Streifen ab.">
          <Toggle
            label="Auto-Off im Leerlauf"
            hint="Schaltet die LEDs nach der eingestellten Zeit ohne Druckaktivität aus."
            checked={led.idleTimeoutEnabled}
            onChange={(v) => void k.updateLed({ idleTimeoutEnabled: v })}
          />
          <Slider
            label="Timeout"
            value={led.idleTimeoutMinutes}
            min={1}
            max={120}
            step={1}
            format={(v) => `${v} min`}
            disabled={!led.idleTimeoutEnabled}
            onChange={(v) => void k.updateLed({ idleTimeoutMinutes: v })}
            hint="1 bis 120 Minuten."
          />
          <p className="field-hint">
            Der Timer startet, sobald der Drucker in den Zustand <strong>Bereit</strong> wechselt, und wird bei jeder neuen Druckeraktivität zurückgesetzt.
          </p>
        </Card>

        <Card
          eyebrow="HARDWARE"
          title="LED-Streifen"
          subtitle="Anzahl und Daten-Pin werden nach dem Speichern mit einem Neustart übernommen."
          action={<SlidersHorizontal size={18} className="muted" />}
        >
          <div className="form-grid">
            <TextField
              label="Anzahl LEDs"
              type="number"
              min={1}
              max={300}
              value={count}
              onChange={(e) => {
                setCount(e.target.value);
                setCountTouched(true);
              }}
              error={countTouched ? countError : undefined}
              hint="1–300, Standard 26."
            />
            <TextField
              label="Daten-Pin (GPIO)"
              type="number"
              min={0}
              max={48}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setPinTouched(true);
              }}
              error={pinTouched ? pinError : undefined}
              hint="Standard: GPIO 16 (WS2812B Data In)."
            />
          </div>
          <div className="hero-actions">
            <Button icon={<Save size={16} />} onClick={() => void saveHardware()} loading={savingHw} disabled={!hwChanged || Boolean(countError || pinError)}>
              Speichern &amp; neu starten
            </Button>
            <span className="muted small">{hwChanged ? 'Neustart erforderlich, um die Hardware anzuwenden.' : 'Keine Änderungen.'}</span>
          </div>
          {hwChanged && (
            <Callout tone="info" title="Neustart nach dem Speichern">
              Die Firmware startet nach dem Speichern neu, damit der LED-Streifen mit der neuen Länge und dem neuen Pin initialisiert wird.
            </Callout>
          )}
          <div className="info-tiles">
            <div className="info-tile">
              <Palette size={16} />
              <div>
                <strong>Strombedarf</strong>
                <span className="muted small">Bis zu {Math.round((Math.max(1, Number.isFinite(countNum) ? countNum : 26) * 60) / 100) / 10} A bei voller Weißlast – LED-Streifen separat versorgen, GND gemeinsam.</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
