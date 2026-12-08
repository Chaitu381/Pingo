import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, Lightbulb, Loader2, Palette, Power, Sun, SunMedium, Wifi, WifiOff } from 'lucide-react';

export type LightReport = { online?: boolean; is_on?: boolean; r?: number; g?: number; b?: number; temp?: number; brightness?: number; error?: string };
export type LightCommand = { action: 'on' | 'off' } | { action: 'rgb'; r: number; g: number; b: number } | { action: 'brightness'; brightness: number } | { action: 'temp'; kelvin: number };
type RGB = [number, number, number];
type Mode = 'colour' | 'white';

// ---- colour helpers -------------------------------------------------------
const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): RGB => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function hsvToRgb(h: number, s: number, v = 1): RGB {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255].map(Math.round) as RGB;
}
function rgbToHs([r, g, b]: RGB): { h: number; s: number } {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0 };
}
// Mirror of the bulb driver: vivid colours become their pure hue, pastels keep full scale.
function snap(c: RGB): RGB {
  const { h, s } = rgbToHs(c);
  return s >= .5 ? hsvToRgb(h, 1) : hsvToRgb(h, s);
}
// White mode: an arc from warm candle light to cool daylight.
const WHITE_START = 225, WHITE_SPAN = 270;
const WARM: RGB = [255, 147, 41], NEUTRAL: RGB = [255, 236, 214], COOL: RGB = [190, 214, 255];
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB;
const K_MIN = 2200, K_MAX = 6500;
const kelvinAt = (t: number) => Math.round((K_MIN + t * (K_MAX - K_MIN)) / 100) * 100;
const tOfKelvin = (k: number) => Math.min(1, Math.max(0, (k - K_MIN) / (K_MAX - K_MIN)));
const whiteAt = (t: number): RGB => (t < .5 ? mix(WARM, NEUTRAL, t * 2) : mix(NEUTRAL, COOL, (t - .5) * 2)).map(Math.round) as RGB;

// Vivid hues render accurately on WiZ RGB bulbs; whites use the bulb's native colour temperature.
const PRESETS: { name: string; rgb: RGB; kelvin?: number }[] = [
  { name: 'Violet', rgb: hsvToRgb(268, 1) }, { name: 'Magenta', rgb: hsvToRgb(308, 1) }, { name: 'Red', rgb: [255, 0, 0] },
  { name: 'Amber', rgb: [255, 140, 0] }, { name: 'Yellow', rgb: [255, 214, 0] }, { name: 'Green', rgb: [0, 255, 60] },
  { name: 'Cyan', rgb: [0, 220, 255] }, { name: 'Blue', rgb: [0, 60, 255] }, { name: 'Warm white', rgb: whiteAt(tOfKelvin(2700)), kelvin: 2700 },
];

type Props = {
  name: string; reported: LightReport; online: boolean; pending: boolean; busy: boolean; readOnly: boolean; commandError: string;
  send: (cmd: LightCommand) => Promise<boolean>;
};

export function LightStudio({ name, reported, online, pending, busy, readOnly, commandError, send }: Props) {
  const reportedRgb: RGB | null = [reported.r, reported.g, reported.b].every(v => typeof v === 'number') ? [reported.r!, reported.g!, reported.b!] : null;
  const hardware = online && reported.online === true;
  const isOn = hardware && reported.is_on === true;
  const reportedPct = typeof reported.brightness === 'number' ? Math.round(reported.brightness / 255 * 100) : 100;

  const [mode, setMode] = useState<Mode>(() => typeof reported.temp === 'number' ? 'white' : 'colour');
  const [draft, setDraft] = useState<RGB | null>(null);
  const [draftT, setDraftT] = useState<number | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [draftAngle, setDraftAngle] = useState<number | null>(null);
  const dragRef = useRef(false); // immediate, so no pointer moves are lost before re-render
  const sentAt = useRef(0);
  const queued = useRef<LightCommand[]>([]);
  const [queueSize, setQueueSize] = useState(0);
  const wheel = useRef<HTMLDivElement>(null);

  const colour: RGB = draft ?? reportedRgb ?? [124, 58, 237];
  const brightness = pct ?? reportedPct;
  const { h: hue } = rgbToHs(colour);
  const disabled = readOnly || !online;

  // Commands are queued server-side one at a time; keep only the latest of each kind locally.
  const dispatch = (cmd: LightCommand) => {
    if (disabled) return;
    const kind = (c: LightCommand) => (c.action === 'on' || c.action === 'off' ? 'power' : c.action === 'rgb' || c.action === 'temp' ? 'colour' : c.action);
    queued.current = [...queued.current.filter(c => kind(c) !== kind(cmd)), cmd];
    setQueueSize(queued.current.length);
  };
  useEffect(() => {
    if (pending || busy || !queued.current.length || disabled) return;
    const [next, ...rest] = queued.current;
    queued.current = rest; setQueueSize(rest.length);
    sentAt.current = Date.now();
    void send(next);
  }, [pending, busy, queueSize, disabled, send]);
  // Keep the user's choice on screen until the bulb confirms it, so the handle never
  // snaps back to the previous colour while a command is in flight.
  const confirmed = (draft === null || (draftT !== null ? reported.temp === kelvinAt(draftT)
      : reportedRgb !== null && reported.temp === undefined && draft.every((v, i) => Math.abs(v - reportedRgb[i]) <= 4)))
    && (pct === null || Math.abs(reportedPct - pct) <= 1);
  const settled = !dragging && !pending && !busy && queueSize === 0;
  useEffect(() => {
    if (!settled || (draft === null && pct === null)) return;
    const clear = () => { setDraft(null); setDraftT(null); setDraftAngle(null); setPct(null); };
    // Confirmed: hand over to reported state. Not confirmed (e.g. command failed): give it time.
    const timer = window.setTimeout(clear, confirmed ? 0 : Math.max(0, sentAt.current + 6000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [settled, confirmed, draft, pct]);

  // ---- wheel interaction --------------------------------------------------
  const angleFrom = (e: PointerEvent) => {
    const box = wheel.current!.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2);
    return { angle: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, dist: Math.hypot(dx, dy) / (box.width / 2) };
  };
  const whiteT = (angle: number) => {
    const t = ((angle - WHITE_START + 360) % 360);
    return t > WHITE_SPAN ? (t > WHITE_SPAN + (360 - WHITE_SPAN) / 2 ? 0 : 1) : t / WHITE_SPAN;
  };
  // Preview the choice locally; returns the command that sets it.
  const pick = (angle: number): LightCommand => {
    setDraftAngle(angle);
    if (mode === 'colour') { const c = hsvToRgb(angle, 1); setDraft(c); setDraftT(null); return { action: 'rgb', r: c[0], g: c[1], b: c[2] }; }
    const t = whiteT(angle); setDraftAngle((WHITE_START + t * WHITE_SPAN) % 360); setDraft(whiteAt(t)); setDraftT(t); return { action: 'temp', kelvin: kelvinAt(t) };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || (e.target as HTMLElement).closest('.ls-power')) return;
    const { angle, dist } = angleFrom(e);
    if (dist < .5) return; // the power button area
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = true; setDragging(true); pick(angle);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => { if (dragRef.current) pick(angleFrom(e).angle); };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = false; setDragging(false);
    dispatch(pick(angleFrom(e).angle));
  };
  const cancel = () => { dragRef.current = false; setDragging(false); };
  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const step = (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 30 : 10);
    const base = mode === 'colour' ? hue : handleAngle;
    dispatch(pick((base + step + 360) % 360));
  };

  // Handle position on the ring.
  const shownT = draftT ?? (draft === null && typeof reported.temp === 'number' ? tOfKelvin(reported.temp) : null);
  let handleAngle = hue;
  if (draftAngle !== null) handleAngle = draftAngle;
  else if (mode === 'white') {
    let best = shownT ?? 0;
    if (shownT === null) { // not in native white: closest point on the arc
      let bestD = Infinity;
      for (let i = 0; i <= 54; i++) { const t = i / 54, w = whiteAt(t), dd = w.reduce((s, v, k) => s + (v - colour[k]) ** 2, 0); if (dd < bestD) { bestD = dd; best = t; } }
    }
    handleAngle = (WHITE_START + best * WHITE_SPAN) % 360;
  }
  const chip = shownT !== null ? `${kelvinAt(shownT)} K` : toHex(colour).toUpperCase();
  const rad = handleAngle * Math.PI / 180, R = 41.5;
  const handleStyle: CSSProperties = { left: `${50 + R * Math.sin(rad)}%`, top: `${50 - R * Math.cos(rad)}%`, background: toHex(colour) };

  const glow = toHex(colour);
  const status = !online ? 'Bollard agent offline' : !hardware ? 'Bulb not responding' : pending || busy || queueSize ? 'Sending to bulb…' : commandError ? commandError : 'In sync with bulb';
  const statusIcon = !online || !hardware ? <WifiOff size={15} /> : pending || busy || queueSize ? <Loader2 size={15} className="ls-spin" /> : <Check size={15} />;

  return (
    <div className={'ls ' + (isOn ? 'is-on' : 'is-off')} style={{ '--glow': glow, '--level': brightness / 100 } as CSSProperties}>
      <div className="ls-head">
        <div className="ls-title"><Lightbulb size={18} /><div><strong>{name}</strong><small>{hardware ? (isOn ? `On · ${brightness}%` : 'Off') : 'Unavailable'}</small></div></div>
        <div className="ls-modes" role="tablist" aria-label="Light mode">
          <button role="tab" aria-selected={mode === 'colour'} className={mode === 'colour' ? 'on' : ''} onClick={() => setMode('colour')}><Palette size={15} />Colour</button>
          <button role="tab" aria-selected={mode === 'white'} className={mode === 'white' ? 'on' : ''} onClick={() => setMode('white')}><SunMedium size={15} />White</button>
        </div>
      </div>

      <div className="ls-stage">
        <div className="ls-halo" aria-hidden="true" />
        <div
          ref={wheel}
          className={'ls-wheel ls-wheel-' + mode + (disabled ? ' is-disabled' : '') + (dragging ? ' is-dragging' : '')}
                    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
          role="slider" tabIndex={disabled ? -1 : 0} aria-label={mode === 'colour' ? 'Colour hue' : 'White temperature'}
          aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(handleAngle)} aria-valuetext={glow} onKeyDown={nudge}
        >
          <div className="ls-ring" />
          <div className={'ls-handle' + (dragging ? ' active' : '')} style={handleStyle} />
          <button
            className="ls-power" disabled={disabled}
            aria-label={isOn ? 'Turn light off' : 'Turn light on'} aria-pressed={isOn}
            onClick={() => dispatch({ action: isOn ? 'off' : 'on' })}
          >
            <Power size={34} strokeWidth={2.4} />
            <span>{isOn ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      <div className="ls-sliders">
        <label className="ls-slider">
          <span className="ls-slider-head"><Sun size={16} />Brightness<b>{brightness}%</b></span>
          <input
            type="range" min={10} max={100} value={brightness} disabled={disabled}
            style={{ '--fill': `${(brightness - 10) / 90 * 100}%` } as CSSProperties}
            onChange={e => { setPct(Number(e.target.value)); sentAt.current = Date.now(); }}
            onPointerUp={() => pct !== null && dispatch({ action: 'brightness', brightness: Math.round(pct / 100 * 255) })}
            onKeyUp={() => pct !== null && dispatch({ action: 'brightness', brightness: Math.round(pct / 100 * 255) })}
          />
        </label>
      </div>

      <div className="ls-presets" role="group" aria-label="Preset colours">
        {PRESETS.map(p => {
          const chosen = p.kelvin ? shownT !== null && kelvinAt(shownT) === p.kelvin : shownT === null && toHex(p.rgb) === toHex(colour);
          return <button key={p.name} disabled={disabled} title={p.name} aria-label={p.name} aria-pressed={chosen} className={chosen ? 'chosen' : ''} style={{ background: toHex(p.rgb) }}
            onClick={() => {
              setDraft(p.rgb); setDraftAngle(null); sentAt.current = Date.now();
              if (p.kelvin) { setDraftT(tOfKelvin(p.kelvin)); setMode('white'); dispatch({ action: 'temp', kelvin: p.kelvin }); }
              else { setDraftT(null); setMode('colour'); dispatch({ action: 'rgb', r: p.rgb[0], g: p.rgb[1], b: p.rgb[2] }); }
            }} />;
        })}
        <label className="ls-custom" title="Custom colour">
          <input type="color" disabled={disabled} aria-label="Custom colour" value={glow}
            onChange={e => { setDraft(snap(fromHex(e.target.value))); setDraftT(null); setDraftAngle(null); }}
            onBlur={e => { const c = snap(fromHex(e.target.value)); dispatch({ action: 'rgb', r: c[0], g: c[1], b: c[2] }); }} />
        </label>
      </div>

      <div className={'ls-foot' + (commandError && !pending ? ' has-error' : '')} role="status">
        {statusIcon}<span>{readOnly ? 'View-only access' : status}</span>
        <span className="ls-chip"><i style={{ background: glow }} />{chip}</span>
        {online ? <Wifi size={15} className="ls-wifi" /> : null}
      </div>
    </div>
  );
}
