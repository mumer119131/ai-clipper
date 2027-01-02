import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { statsPresetSchema, type StudioData, type StatsStyle } from "@/lib/stats";
import { deleteStatsPreset, readStatsPreset, saveStatsPreset } from "./actions";

export type Preset = { id: string; name: string };
const button = "min-h-10 rounded-lg bg-muted px-3 text-sm font-medium hover:bg-muted/70 disabled:opacity-50";

export function StatsPresets({ initial, channelId, data, unavailable, apply, busy, setBusy }: {
  initial: Preset[]; channelId: string; data: StudioData; unavailable: boolean;
  apply: (style: StatsStyle) => void; busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const [list, setList] = useState(initial);
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const current = list.find(item => item.id === selected);
  const kind = "trueScale" in data ? "scale" : "elimination" in data ? "elimination" : "map" in data ? "map" : "quiz" in data ? "quiz" : "rounds" in data ? "battle" : "years" in data ? "race" : "tower";
  async function run(action: "load" | "save" | "update" | "delete") {
    if (busy || (action !== "save" && !current)) return;
    if (action === "delete" && !window.confirm('Delete preset “' + current!.name + '”?')) return;
    if (action === "update" && !window.confirm('Replace the settings in “' + current!.name + '”?')) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "delete") {
        await deleteStatsPreset(channelId, kind, selected);
        setList(list.filter(p => p.id !== selected));
        setSelected("");
        setMessage("Preset deleted.");
      } else if (action === "load") {
        const style = await readStatsPreset(channelId, kind, selected);
        if (!style) return setMessage("Preset no longer available. Refresh this page.");
        apply(style);
        setMessage(style.background === "custom" ? "Preset applied. Select your audio file again." : "Preset applied.");
      } else {
        const result = await saveStatsPreset(channelId, kind, action === "update" ? selected : null,
          action === "update" ? current!.name : name, statsPresetSchema(kind).parse(data));
        if (!result.preset) return setMessage(result.error);
        const saved = result.preset;
        setList([...list.filter(p => p.id !== saved.id), saved].sort((a,b) => a.name.localeCompare(b.name)));
        setSelected(saved.id);
        setSaving(false);
        setName("");
        setMessage("Preset saved.");
      }
    } catch {
      setMessage("Could not access this preset. Check your channel and refresh the page.");
    } finally {
      setBusy(false);
    }
  }
  return <fieldset disabled={busy} className="min-w-0 border-b border-border py-4">
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Stats preset" className="h-10 min-w-0 flex-1 basis-36 rounded-lg border border-border bg-card px-2 text-sm"
        value={selected} onChange={event => { setSelected(event.target.value); setMessage(""); setSaving(false); }}>
        <option value="">Choose a preset</option>
        {list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {current && <>
        <button className={button + " text-primary"} disabled={unavailable} onClick={() => run("load")}>Apply</button>
        <button className={button} disabled={unavailable} onClick={() => run("update")}>Update</button>
        <button className={button} aria-label="Delete preset" onClick={() => run("delete")}><Trash2 size={16} /></button>
      </>}
      <button className={button + " inline-flex items-center gap-2"} disabled={unavailable} onClick={() => { setSaving(!saving); setMessage(""); }}>
        <Save size={15} />{saving ? "Cancel" : "Save as preset"}
      </button>
    </div>
    {saving && <div className="mt-3 flex gap-2">
      <input aria-label="Preset name" placeholder="Preset name" className="border border-border bg-card text-sm" maxLength={60}
        value={name} onChange={event => setName(event.target.value)} onKeyDown={e => {
          if (e.key === "Enter" && name.trim() && !unavailable) { e.preventDefault(); void run("save"); }
        }} />
      <button className={button + " text-primary"} disabled={!name.trim() || unavailable} onClick={() => run("save")}>Save</button>
    </div>}
    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Presets save this channel’s branding and settings. Ranking data and audio files stay separate.</p>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </fieldset>;
}
