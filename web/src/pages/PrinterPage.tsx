import { useEffect, useState } from 'react';
import { Cloud, KeyRound, Lock, LogIn, Radio, Save, Server, ShieldCheck } from 'lucide-react';
import { PageHeader, PageLoading } from '../components/PageHeader';
import { Badge, Button, Callout, Card, MetaRow, Segmented, TextField, Toggle } from '../components/ui';
import { relativeAge, stateLabelDe } from '../lib/format';
import { useStatus } from '../lib/store';

export function PrinterPage() {
  const k = useStatus();
  const s = k.status;
  const cfg = k.config?.printer;

  const [mode, setMode] = useState<'local' | 'global'>('local');
  const [host, setHost] = useState('');
  const [serial, setSerial] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [needVerify, setNeedVerify] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const [rEnabled, setREnabled] = useState(false);
  const [rServer, setRServer] = useState('');
  const [rPort, setRPort] = useState('1883');
  const [rDeviceId, setRDeviceId] = useState('');
  const [rUsername, setRUsername] = useState('');
  const [rPassword, setRPassword] = useState('');
  const [savingRemote, setSavingRemote] = useState(false);

  useEffect(() => {
    if (!cfg) return;
    setMode(cfg.mode);
    setHost(cfg.host);
    setSerial(cfg.serial);
    setEmail(cfg.email);
    setUsername(cfg.username);
    setREnabled(cfg.remote.enabled);
    setRServer(cfg.remote.server);
    setRPort(String(cfg.remote.port));
    setRDeviceId(cfg.remote.deviceId);
    setRUsername(cfg.remote.username);
  }, [cfg?.mode, cfg?.host, cfg?.serial, cfg?.email, cfg?.username, cfg?.remote.enabled, cfg?.remote.server, cfg?.remote.port, cfg?.remote.deviceId, cfg?.remote.username]);

  if (!s || !cfg) return <PageLoading />;
  const p = s.printer;

  const hostError = touched && mode === 'local' && !host.trim() ? 'Bitte IP-Adresse oder Hostname angeben.' : undefined;
  const serialError = touched && !serial.trim() ? 'Bitte die Seriennummer des Druckers angeben.' : undefined;
  const emailError = touched && mode === 'global' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Bitte eine gültige E-Mail-Adresse angeben.' : undefined;
  const portNum = Number(rPort);
  const portError = touched && (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) ? 'Port 1–65535.' : undefined;
  const canSave = Boolean(serial.trim() && !saving && (mode === 'local' ? host.trim() : email.trim()));

  const linkBadge =
    p.link === 'connected' ? (
      <Badge tone="success" dot>Verbunden</Badge>
    ) : p.link === 'connecting' ? (
      <Badge tone="warning" dot>Verbinde …</Badge>
    ) : (
      <Badge tone="muted" dot>Nicht eingerichtet</Badge>
    );

  const save = async () => {
    setTouched(true);
    if (!canSave) return;
    setSaving(true);
    try {
      await k.updatePrinter({
        mode,
        host: host.trim(),
        serial: serial.trim(),
        ...(accessCode.trim() ? { accessCode: accessCode.trim() } : {}),
        email: email.trim(),
        username: username.trim(),
      });
      setAccessCode('');
    } finally {
      setSaving(false);
    }
  };

  const login = async () => {
    if (!email.trim() || !password) {
      k.toast('Bitte E-Mail und Passwort eingeben.', 'error');
      return;
    }
    setAuthBusy(true);
    try {
      const r = await k.authLogin(email.trim(), password);
      setNeedVerify(Boolean(r.success && r.needVerify));
    } finally {
      setAuthBusy(false);
    }
  };

  const verify = async () => {
    if (!verifyCode.trim()) {
      k.toast('Bitte den Bestätigungscode eingeben.', 'error');
      return;
    }
    setAuthBusy(true);
    try {
      const r = await k.authVerify(email.trim(), verifyCode.trim());
      if (r.success) {
        setNeedVerify(false);
        setVerifyCode('');
        setPassword('');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const renew = async () => {
    if (!email.trim() || !password) {
      k.toast('Bitte E-Mail und Passwort für die Erneuerung eingeben.', 'error');
      return;
    }
    setAuthBusy(true);
    try {
      await k.authRenew(email.trim(), password);
    } finally {
      setAuthBusy(false);
    }
  };

  const saveRemote = async () => {
    setTouched(true);
    if (portError) return;
    setSavingRemote(true);
    try {
      await k.updatePrinter({
        remote: {
          enabled: rEnabled,
          server: rServer.trim(),
          port: portNum,
          deviceId: rDeviceId.trim(),
          username: rUsername.trim(),
          ...(rPassword ? { password: rPassword } : {}),
        },
      });
      setRPassword('');
    } finally {
      setSavingRemote(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="DRUCKER · BAMBU MQTT & FERNSTEUERUNG"
        title={
          <>
            Drucker <span className="accent">ins rechte Licht.</span>
          </>
        }
        lead="Die Statusleuchte liest den Druckerstatus lokal per MQTT (LAN) oder über die Bambu Cloud. Zusätzlich kann sie über einen eigenen MQTT-Broker ferngesteuert werden."
      />

      <Card eyebrow="VERBINDUNGSSTATUS" title={cfg.serial ? `Drucker ${cfg.serial}` : 'Noch kein Drucker eingerichtet'} action={linkBadge}>
        {p.configured ? (
          <>
            <div className="meta-grid">
              <MetaRow label="Modus" value={p.mqttMode === 'global' ? 'Global (Bambu Cloud)' : 'Lokal (LAN)'} />
              <MetaRow label="Host" value={cfg.host || '– (Cloud)'} mono />
              <MetaRow label="Seriennummer" value={cfg.serial || '–'} mono />
              <MetaRow label="Zustand" value={p.isConnected ? stateLabelDe(p.status) : '–'} />
              <MetaRow label="Letzte Aktualisierung" value={p.isConnected ? relativeAge(p.updatedAgoSec) : '–'} />
              <MetaRow label="MQTT" value={p.mqttConnected ? 'Verbunden' : 'Getrennt'} />
              <MetaRow label="Zugangscode" value={cfg.accessCodeSet ? 'Gespeichert' : 'Nicht gesetzt'} />
              <MetaRow label="Cloud-Token" value={cfg.mode === 'global' ? (cfg.hasToken ? (cfg.tokenExpired ? 'Abgelaufen' : 'Gespeichert') : 'Nicht angemeldet') : '–'} />
            </div>
            {p.hasError && <Callout tone="danger" title="Druckermeldung">{p.errorMessage || 'Der Drucker meldet einen Fehler.'}</Callout>}
            {!p.isConnected && p.configured && (
              <Callout tone="warning" title="Warte auf Druckerdaten">
                Prüfe, ob der Drucker eingeschaltet ist, im selben WLAN hängt und der Zugangscode (LAN-Only-Modus) stimmt. Nach Änderungen an den Druckerdaten startet die Statusleuchte neu.
              </Callout>
            )}
          </>
        ) : (
          <Callout tone="info" title="Drucker einrichten">
            Trage unten die Druckerdaten ein. Im lokalen Modus verbindet sich die Statusleuchte direkt per TLS-MQTT (Port 8883) mit dem Drucker; der Zugangscode ist der 8-stellige Code aus dem LAN-Only-Modus.
          </Callout>
        )}
      </Card>

      <Card
        eyebrow="MQTT-MODUS"
        title="Druckerverbindung"
        subtitle="Lokal (direkt zum Drucker im LAN) oder Global (Bambu Cloud über den Relay-Server)."
        action={
          <Segmented
            options={[
              { value: 'local' as const, label: 'Lokal (LAN)' },
              { value: 'global' as const, label: 'Global (Cloud)' },
            ]}
            value={mode}
            onChange={(v) => setMode(v)}
          />
        }
      >
        <div className="form-grid">
          <TextField
            label="Seriennummer (SN)"
            placeholder="z. B. 01S00C123456789"
            value={serial}
            onChange={(e) => setSerial(e.target.value.toUpperCase())}
            error={serialError}
            autoComplete="off"
            spellCheck={false}
            className="mono-input"
          />
          {mode === 'local' ? (
            <>
              <TextField
                label="IP-Adresse oder Hostname des Druckers"
                placeholder="z. B. 192.168.1.50"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                error={hostError}
                autoComplete="off"
                spellCheck={false}
              />
              <TextField
                label="Zugangscode (LAN-Only)"
                type="password"
                placeholder={cfg.accessCodeSet ? '•••••••• (gespeichert)' : '8-stelliger Zugangscode'}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                autoComplete="new-password"
                hint="Leer lassen, um den gespeicherten Code zu behalten."
              />
            </>
          ) : (
            <>
              <TextField
                label="Bambu-Labor E-Mail"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={emailError}
                autoComplete="email"
                spellCheck={false}
              />
              <TextField
                label="MakerWorld-Benutzername (UID)"
                placeholder="z. B. 123456789"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                hint="Wird für den globalen MQTT-Benutzernamen (u_<UID>) benötigt."
              />
            </>
          )}
        </div>

        {mode === 'global' && (
          <div className="auth-box">
            <div className="auth-head">
              <span className="help-icon"><Cloud size={16} /></span>
              <div>
                <strong>Bambu-Cloud-Anmeldung</strong>
                <span className="muted small">
                  {cfg.hasToken
                    ? cfg.tokenExpired
                      ? 'Der gespeicherte Token ist abgelaufen – bitte erneuern.'
                      : `Token gespeichert${cfg.hasValidAuth ? ' · gültig' : ''}.`
                    : 'Noch nicht angemeldet. Der Zugang läuft über den Relay-Server des Projekts (maven-led-server.vercel.app).'}
                </span>
              </div>
            </div>
            <div className="form-grid">
              <TextField
                label="Passwort"
                type="password"
                placeholder={cfg.hasToken ? 'Passwort nur zum Anmelden/Erneuern nötig' : 'Bambu-Labor Passwort'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              {needVerify && (
                <TextField
                  label="Bestätigungscode aus der E-Mail"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  autoComplete="one-time-code"
                  hint="Den Code aus der E-Mail von Bambu Lab eingeben."
                />
              )}
            </div>
            <div className="hero-actions">
              {needVerify ? (
                <Button icon={<KeyRound size={16} />} onClick={() => void verify()} loading={authBusy}>
                  Code bestätigen
                </Button>
              ) : (
                <Button icon={<LogIn size={16} />} onClick={() => void login()} loading={authBusy}>
                  Anmelden
                </Button>
              )}
              {cfg.hasToken && (
                <Button variant="outline" icon={<ShieldCheck size={16} />} onClick={() => void renew()} loading={authBusy} disabled={!password}>
                  Token erneuern
                </Button>
              )}
            </div>
            <p className="field-hint">
              Ablauf: 1. Anmelden und ggf. Code bestätigen, 2. unten „Speichern &amp; verbinden“ – dabei startet die Statusleuchte neu und verbindet sich mit der Bambu Cloud.
            </p>
          </div>
        )}

        <div className="hero-actions">
          <Button icon={<Save size={16} />} onClick={() => void save()} loading={saving} disabled={!canSave}>
            Speichern &amp; verbinden
          </Button>
          <span className="muted small">Änderungen an Modus, Host, SN oder Zugangscode starten das Gerät neu.</span>
        </div>

        <div className="help-grid">
          <div className="help-item">
            <span className="help-icon"><KeyRound size={16} /></span>
            <div>
              <strong>Wo finde ich den Zugangscode?</strong>
              <span className="muted small">A1-Reihe: Einstellungen → LAN-Only-Modus. P1-Reihe: Einstellungen → WLAN. X1-Reihe: Einstellungen → Allgemein.</span>
            </div>
          </div>
          <div className="help-item">
            <span className="help-icon"><ShieldCheck size={16} /></span>
            <div>
              <strong>Lokal vs. Global</strong>
              <span className="muted small">Lokal bleibt komplett im LAN (empfohlen). Global nutzt die Bambu Cloud und erfordert eine Anmeldung mit Token.</span>
            </div>
          </div>
        </div>
      </Card>

      <Card
        eyebrow="FERNSTEUERUNG"
        title="Externer MQTT-Broker"
        subtitle="Erlaubt das Steuern von Helligkeit, Nachtmodus und Statusabfragen über einen eigenen MQTT-Broker."
        action={<Badge tone={cfg.remote.enabled ? (cfg.remote.connected ? 'success' : 'warning') : 'neutral'} dot>{cfg.remote.enabled ? (cfg.remote.connected ? 'Verbunden' : 'Verbinde …') : 'Deaktiviert'}</Badge>}
      >
        <Toggle
          label="Fernsteuerung über MQTT aktivieren"
          hint="Veröffentlicht Geräte- und Druckerstatus und abonniert den Command-Topic."
          checked={rEnabled}
          onChange={setREnabled}
        />
        <div className="form-grid form-grid-3">
          <TextField label="Broker-Server" placeholder="z. B. broker.hivemq.com" value={rServer} onChange={(e) => setRServer(e.target.value)} autoComplete="off" spellCheck={false} />
          <TextField label="Port" type="number" min={1} max={65535} value={rPort} onChange={(e) => setRPort(e.target.value)} error={portError} />
          <TextField label="Device-ID" placeholder="z. B. bambuled-garage" value={rDeviceId} onChange={(e) => setRDeviceId(e.target.value)} autoComplete="off" spellCheck={false} hint="Leer = automatisch aus der Chip-ID." />
          <TextField label="Benutzername (optional)" value={rUsername} onChange={(e) => setRUsername(e.target.value)} autoComplete="off" spellCheck={false} />
          <TextField
            label="Passwort (optional)"
            type="password"
            placeholder={cfg.remote.passwordSet ? '•••••••• (gespeichert)' : 'Kein Passwort'}
            value={rPassword}
            onChange={(e) => setRPassword(e.target.value)}
            autoComplete="new-password"
            hint="Leer lassen, um das gespeicherte Passwort zu behalten."
          />
        </div>
        <div className="hero-actions">
          <Button icon={<Save size={16} />} onClick={() => void saveRemote()} loading={savingRemote}>
            Fernsteuerung speichern
          </Button>
          <span className="muted small">Wird ohne Neustart übernommen.</span>
        </div>
        <div className="meta-grid">
          <MetaRow label="Command-Topic" value={cfg.remote.topics.command} mono />
          <MetaRow label="Status-Topic" value={cfg.remote.topics.status} mono />
          <MetaRow label="Ack-Topic" value={cfg.remote.topics.ack} mono />
          <MetaRow label="Printer-Topic" value={cfg.remote.topics.printer} mono />
        </div>
        <Callout tone="info" title="Verfügbare Befehle">
          JSON an den Command-Topic senden, z. B. <code>{'{"command":"set_brightness","id":"cmd1","value":150}'}</code> oder{' '}
          <code>{'{"command":"set_night_mode","id":"cmd2","enabled":true,"brightness":25}'}</code>. Mit <code>get_status</code> wird der Status sofort veröffentlicht.
        </Callout>
      </Card>
    </>
  );
}
