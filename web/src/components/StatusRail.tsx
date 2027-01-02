import { RotateCcw } from 'lucide-react';
import { PREVIEW_STATES, stateLabelDe, STATE_LABELS } from '../lib/format';
import { useStatus } from '../lib/store';
import { LedStrip } from './LedStrip';
import { Badge } from './ui';

export function ConnectionPill() {
  const k = useStatus();
  if (k.mode === 'demo') return <Badge tone="warning" dot>DEMO-MODUS</Badge>;
  if (!k.connected) return <Badge tone="danger" dot>GETRENNT</Badge>;
  return <Badge tone="accent" dot>{k.mode === 'remote' ? 'REMOTE ONLINE' : 'GLOWBUDDY ONLINE'}</Badge>;
}

export function effectiveLedState(k: ReturnType<typeof useStatus>): string {
  if (!k.status) return 'unknown';
  if (k.status.preview) return k.status.preview;
  if (!k.status.printer.isConnected) return 'unknown';
  return k.status.printer.status;
}

export function StatusRail({ compact = false }: { compact?: boolean }) {
  const k = useStatus();
  const s = k.status;
  if (!s) return null;
  const effective = effectiveLedState(k);
  const preview = s.preview;
  const stateText = STATE_LABELS[effective] ?? stateLabelDe(effective);

  return (
    <aside className={`preview-card card ${compact ? 'is-compact' : ''}`} aria-label="Live-Vorschau">
      <header className="preview-head">
        <div>
          <div className="preview-kicker">LIVE-VORSCHAU</div>
          <div className="preview-title">LED-Streifen</div>
        </div>
        <ConnectionPill />
      </header>

      <div className="led-preview-stage">
        <LedStrip
          state={effective}
          led={s.led}
          progress={s.printer.progress}
          downloadProgress={s.printer.downloadProgress || 60}
          connected={s.printer.isConnected || Boolean(preview)}
        />
      </div>

      <div className="preview-state-row">
        <div className="preview-state-copy">
          <span className="state-label">ZUSTAND</span>
          <strong>{stateText}</strong>
        </div>
        {preview ? <Badge tone="accent">VORSCHAU</Badge> : <Badge tone="neutral">{s.led.lightsEnabled ? 'LIVE' : 'AUS'}</Badge>}
      </div>

      <div className="preview-divider" />

      <div className="preview-controls">
        <div className="state-cloud" role="group" aria-label="Vorschau-Zustand wählen">
          <button
            type="button"
            className={`state-chip ${!preview ? 'is-active' : ''}`}
            onClick={() => void k.setPreview(null)}
            title="Echten Zustand vom Gerät anzeigen"
          >
            Live
          </button>
          {PREVIEW_STATES.map((st) => (
            <button
              type="button"
              key={st.key}
              className={`state-chip ${preview === st.key ? 'is-active' : ''}`}
              onClick={() => void k.setPreview(preview === st.key ? null : st.key)}
            >
              {st.label}
            </button>
          ))}
        </div>
        {preview && (
          <button type="button" className="link-btn" onClick={() => void k.setPreview(null)}>
            <RotateCcw size={13} /> Vorschau beenden
          </button>
        )}
        <p className="preview-note">
          {preview
            ? k.mode === 'demo'
              ? 'Simulierte Vorschau – so würde dein LED-Streifen diesen Zustand zeigen.'
              : 'Wird gerade auf dem LED-Streifen angezeigt.'
            : k.mode === 'demo'
              ? 'Live-Simulation im Browser. Über „Gerät verbinden“ spiegelst du eine echte Statusleuchte.'
              : 'Spiegelt den LED-Streifen deiner BambuTagger-GlowBuddy in Echtzeit.'}
        </p>
      </div>
    </aside>
  );
}
