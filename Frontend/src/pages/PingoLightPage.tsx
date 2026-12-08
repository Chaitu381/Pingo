import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

type Status = { success: boolean; online?: boolean; is_on?: boolean; brightness?: number; r?: number; g?: number; b?: number; error?: string };
const colors = { Red: "#ff0000", Green: "#00ff00", Blue: "#0000ff", Yellow: "#ffff00", Purple: "#800080", White: "#ffffff", Orange: "#ff8000", Cyan: "#00ffff" };
function hex(r: number, g: number, b: number) { return "#" + [r,g,b].map(v => v.toString(16).padStart(2,"0")).join(""); }
export function PingoLightPage() {
  const [draft, setDraft] = useState("");
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [color, setColor] = useState("#ff0000");
  const [brightness, setBrightness] = useState(100);
  const [error, setError] = useState("");
  const [commandError, setCommandError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  async function request(key: string, action: string, body?: object) {
    const response = await fetch(`/pingo-api/device/bulb/${action}/`, { method: body === undefined ? "GET" : "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(7000) });
    const data: Status = await response.json().catch(() => { throw new Error(`Lighting API returned an invalid response (${response.status}). Check the Pingo proxy and backend.`); });
    if (!response.ok || !data.success) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }
  useEffect(() => {
    if (!token) return;
    let active = true;
    let polling = false;
    async function poll() {
      if (pending.current || polling) return;
      polling = true;
      const version = generation.current;
      try {
        const result = await request(token, "status");
        if (active && version === generation.current) { setStatus(result); setError(""); }
      } catch (e) { if (active && version === generation.current) { setStatus(null); setError(e instanceof Error ? e.message : "Cannot reach bulb"); } }
      finally { polling = false; }
    }
    void poll();
    const interval = window.setInterval(() => void poll(), 3000);
    return () => { active = false; window.clearInterval(interval); };
  }, [token]);
  async function command(action: string, body: object) {
    if (pending.current || !token) return;
    pending.current = true; generation.current++; setBusy(true); setCommandError("");
    try {
      await request(token, action, body);
      try { setStatus(await request(token, "status")); setError(""); }
      catch (e) { setStatus(null); setError(`Command acknowledged, but status refresh failed: ${e instanceof Error ? e.message : "Unknown error"}`); }
    } catch (e) { setCommandError(e instanceof Error ? e.message : "Lighting command failed"); }
    finally { pending.current = false; setBusy(false); }
  }
  function applyColor(value: string) { setColor(value); void command("rgb", {r: parseInt(value.slice(1,3),16), g: parseInt(value.slice(3,5),16), b: parseInt(value.slice(5,7),16)}); }
  const actual = status && typeof status.r === "number" && typeof status.g === "number" && typeof status.b === "number" ? hex(status.r,status.g,status.b) : null;
  return <main className="min-h-screen bg-slate-100 p-6"><section className="mx-auto max-w-xl space-y-5 rounded-2xl bg-white p-6 shadow">
    <Link to="/login" className="text-sm text-blue-700">Back to Bollard portal</Link>
    <h1 className="text-2xl font-bold">Pingo Lighting</h1><p className="text-sm text-slate-600">Control the same physical WiZ bulb as Pingo voice. Status refreshes every three seconds.</p>
    {!token ? <form className="space-y-3" onSubmit={e => {e.preventDefault(); setToken(draft.trim()); setDraft("");}}><label className="block">Lighting access token<input type="password" autoComplete="off" required minLength={32} value={draft} onChange={e=>setDraft(e.target.value)} className="mt-1 w-full rounded border p-2" /></label><button className="rounded bg-slate-900 px-4 py-2 text-white">Connect</button></form> : <>
    <div className="rounded border p-4" aria-live="polite"><strong>{status ? (status.is_on ? "Online · On" : "Online · Off") : "Status unavailable"}</strong><p>Reported RGB: {actual || "Not reported"} {actual && <span className="inline-block h-4 w-4 rounded border" style={{background: actual}} />}</p><p>Reported brightness: {typeof status?.brightness === "number" ? `${Math.round(status.brightness*100/255)}%` : "Unknown"}</p></div>
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-50"><div className="flex gap-3"><button className="rounded bg-slate-900 px-4 py-2 text-white" onClick={()=>void command("on",{})}>On</button><button className="rounded border px-4 py-2" onClick={()=>void command("off",{})}>Off</button></div>
    <div className="grid grid-cols-4 gap-2">{Object.entries(colors).map(([name,value])=><button key={name} className="rounded border p-2 text-sm" onClick={()=>applyColor(value)}><span className="mx-auto mb-1 block h-6 w-6 rounded-full border" style={{background:value}}/>{name}</button>)}</div>
    <label className="flex items-center gap-3">Custom RGB<input type="color" value={color} onChange={e=>setColor(e.target.value)}/><button className="rounded border px-3 py-1" onClick={()=>applyColor(color)}>Apply</button></label>
    <label className="block">Brightness: {brightness}%<input className="block w-full" type="range" min="0" max="100" value={brightness} onChange={e=>setBrightness(Number(e.target.value))}/></label><button className="rounded border px-3 py-2" onClick={()=>void command("brightness",{brightness:Math.round(brightness*255/100)})}>Apply brightness</button></fieldset>
    <button disabled={busy} className="text-sm underline" onClick={()=>{generation.current++;setToken("");setStatus(null);setError("");setCommandError("");}}>Disconnect</button></>}
    {commandError && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{commandError}</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}
  </section></main>;
}
