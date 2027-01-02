import { Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { countryNames, mapActions, mapPlan, openingHook } from "@/lib/conflict-map";
import type { ConflictMap } from "@/lib/stats";
import { NarrationVoicePicker } from "../narration-voice-picker";

type Props = { data: ConflictMap; update: (next: ConflictMap) => void };
const field = "block w-full min-w-0 rounded-lg border border-border bg-card p-2 text-sm text-foreground";
const countries = countryNames.map((c) => <option key={c}>{c}</option>);
const options = [
  ["mapIntro", "Opening hook"],
  ["mapSummary", "Closing overview"],
  ["showRoute", "Connection arcs"],
  ["showHistory", "Earlier locations"],
  ["autoZoom", "Camera zoom"],
  ["showGrid", "Globe grid"],
  ["showBomb", "Bomb animation"],
  ["showImpact", "Impact rings"],
  ["showTimeline", "Progress bar"],
  ["showCaption", "Event captions"],
  ["showSource", "Source label"],
  ["autoSeo", "YouTube details"],
  ["narration", "Kokoro narration"],
] as const;
export function MapEffects({ data, update }: Props) {
  return (
    <details open>
      <summary className="cursor-pointer py-4 font-semibold">Map effects and narration</summary>
      <div className="grid gap-x-6 gap-y-4 pb-5 sm:grid-cols-2">
        {options.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <label htmlFor={key}>{label}</label>
            <Switch id={key} checked={data[key]} onCheckedChange={(value) => update({ ...data, [key]: value })} />
          </div>
        ))}
      </div>
      <div className="grid gap-4 pb-4 sm:grid-cols-2">
        <label className="grid gap-2">
          Minimum per event · {data.eventSeconds}s
          <input
            type="range"
            className="accent-primary"
            min={3}
            max={15}
            step={0.5}
            value={data.eventSeconds}
            onChange={(e) => update({ ...data, eventSeconds: Number(e.target.value) })}
          />
        </label>
        <label className="grid gap-2">
          Close-up · {data.zoom}×
          <input
            type="range"
            className="accent-primary"
            min={1}
            max={3}
            step={0.05}
            disabled={!data.autoZoom}
            value={data.zoom}
            onChange={(e) => update({ ...data, zoom: Number(e.target.value) })}
          />
        </label>
      </div>
      <p className="pb-3 text-xs leading-relaxed text-muted-foreground">
        Bomb animations appear for airstrikes and missile strikes only. Narration reads the title, year, country and
        caption. Longer captions get more time.
      </p>
      {data.narration && (
        <div className="pb-4">
          <NarrationVoicePicker
            value={data.narrationVoice}
            onChange={(narrationVoice) => update({ ...data, narrationVoice })}
          />
        </div>
      )}
    </details>
  );
}
export function MapEditor({ data, update }: Props) {
  const plan = mapPlan(data);
  return (
    <div className="space-y-3 pb-5 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Acting country
          <select className={field} value={data.actor} onChange={(e) => update({ ...data, actor: e.target.value })}>
            {countries}
          </select>
        </label>
        <label>
          Reference link
          <input
            className={field}
            type="url"
            maxLength={300}
            placeholder="https://…"
            value={data.reference ?? ""}
            onChange={(e) => update({ ...data, reference: e.target.value || undefined })}
          />
        </label>
      </div>
      {data.mapIntro && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="map-hook">Opening hook · {(plan.intro / 30).toFixed(1)}s</label>
            {data.hook && (
              <button className="text-xs text-primary" onClick={() => update({ ...data, hook: "" })}>
                Use automatic hook
              </button>
            )}
          </div>
          <textarea
            id="map-hook"
            className={field}
            rows={2}
            maxLength={90}
            placeholder={openingHook(data)}
            value={data.hook}
            onChange={(e) => update({ ...data, hook: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Leave blank to generate from the timeline. {data.narration && "Your narrator reads this line."}{" "}
            {data.hook.length}/90
          </p>
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Use modern country names. Arcs connect countries and do not trace actual flights. When changing the example,
        update the title, sources and captions to match.
      </p>
      <div className="flex items-center justify-between pt-2">
        <strong>Timeline · {data.items.length}/20</strong>
        <button
          className="text-xs text-primary"
          onClick={() => {
            if (
              !window.confirm(
                "Replace these events, sources, hook and title? Save the JSON first to keep this timeline.",
              )
            )
              return;
            update({
              ...data,
              hook: "",
              title: "Military actions abroad",
              source: "",
              reference: undefined,
              items: [
                {
                  year: new Date().getFullYear(),
                  name: countryNames.find((c) => c !== data.actor)!,
                  action: "Military operation",
                  caption: "",
                },
              ],
            });
          }}
        >
          Start fresh
        </button>
        <button
          className="text-xs text-primary"
          onClick={() => update({ ...data, items: [...data.items].sort((a, b) => a.year - b.year) })}
        >
          Sort by year
        </button>
      </div>
      {data.items.map((item, i) => {
        const change = (patch: Partial<typeof item>) =>
          update({ ...data, items: data.items.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
        return (
          <details key={i} open={i === 0 || !item.caption} className="rounded-xl border border-border bg-muted/20">
            <summary className="cursor-pointer p-3">
              <span className="mr-3 font-mono text-primary">{item.year}</span>
              <strong>{item.name}</strong> · {item.action}
              <span className="float-right text-xs text-muted-foreground">
                {(plan.events[i].duration / 30).toFixed(1)}s
              </span>
            </summary>
            <div className="grid gap-3 px-3 pb-4">
              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[5rem_1fr_1fr]">
                <label>
                  Year
                  <input
                    type="number"
                    className={field}
                    min={1}
                    max={9999}
                    value={item.year || ""}
                    onChange={(e) => change({ year: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Country
                  <select className={field} value={item.name} onChange={(e) => change({ name: e.target.value })}>
                    {countries}
                  </select>
                </label>
                <label className="col-span-2 sm:col-span-1">
                  Action
                  <select
                    className={field}
                    value={item.action}
                    onChange={(e) => change({ action: e.target.value as typeof item.action })}
                  >
                    {mapActions.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Caption and narration <small className="text-muted-foreground">{item.caption.length}/115</small>
                <textarea
                  className={field}
                  maxLength={115}
                  rows={2}
                  value={item.caption}
                  onChange={(e) => change({ caption: e.target.value })}
                />
              </label>
              <label>
                Event source (optional)
                <input
                  type="url"
                  className={field}
                  maxLength={300}
                  value={item.citation ?? ""}
                  placeholder="https://…"
                  onChange={(e) => change({ citation: e.target.value || undefined })}
                />
              </label>
              <button
                disabled={data.items.length === 1}
                className="flex items-center gap-2 justify-self-end text-xs text-destructive disabled:opacity-40"
                onClick={() => update({ ...data, items: data.items.filter((_, j) => j !== i) })}
              >
                <Trash2 size={14} />
                Remove event
              </button>
            </div>
          </details>
        );
      })}
      <button
        disabled={data.items.length >= 20}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border py-3 text-primary disabled:opacity-40"
        onClick={() =>
          update({
            ...data,
            items: [
              ...data.items,
              {
                year: data.items.at(-1)!.year,
                name: countryNames.find((c) => c !== data.actor)!,
                action: "Military operation",
                caption: "",
              },
            ],
          })
        }
      >
        <Plus size={16} />
        Add event
      </button>
    </div>
  );
}
