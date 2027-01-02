import { Plus, ArrowDownWideNarrow, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { TrueScale } from "@/lib/stats";
import { models, meters, diameter, factors, multiplier, type ObjectSize } from "@/lib/true-scale";
import { NarrationVoicePicker } from "../narration-voice-picker";
type Props = { data: TrueScale; update: (data: TrueScale) => void };
const field =
  "block mt-1 min-w-0 w-full h-10 rounded-lg bg-background border border-border px-2 text-foreground text-sm";
const button = "flex items-center min-h-10 gap-2 text-sm text-primary font-medium disabled:opacity-40";
const options = [
  ["opening", "Opening hook"],
  ["rotation", "Model rotation"],
  ["showGrid", "Scale grid"],
  ["showStars", "Star field"],
  ["showRuler", "Height ruler"],
  ["showSize", "Measurements"],
  ["showRatio", "Size ratios"],
  ["showProgress", "Progress bar"],
  ["finalComparison", "First vs last"],
  ["narration", "Kokoro narration"],
  ["autoSeo", "YouTube details"],
] as const;
export function ScaleEffects({ data, update }: Props) {
  return (
    <details open>
      <summary className="py-4 font-semibold cursor-pointer">Camera, display and narration</summary>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 pb-5">
        {options.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <label htmlFor={key}>{label}</label>
            <Switch id={key} checked={data[key]} onCheckedChange={(v) => update({ ...data, [key]: v })} />
          </div>
        ))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 pb-4">
        {(
          [
            ["travelSeconds", "Camera travel", 6],
            ["holdSeconds", "Minimum hold", 7],
          ] as const
        ).map(([k, label, max]) => (
          <label key={k} className="grid gap-2">
            {label} · {data[k]}s
            <input
              className="accent-primary w-full"
              type="range"
              min={1}
              step={0.5}
              max={max}
              value={data[k]}
              onChange={(e) => update({ ...data, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      {data.narration && (
        <div className="pb-4">
          <p className="text-xs text-muted-foreground pb-3">
            Longer lines extend the hold. Leave an object’s voice line blank to read its name and size.
          </p>
          <NarrationVoicePicker
            value={data.narrationVoice}
            onChange={(narrationVoice) => update({ ...data, narrationVoice })}
          />
        </div>
      )}
    </details>
  );
}
export function ScaleEditor({ data, update }: Props) {
  const { items } = data;
  const patch = (i: number, values: Partial<ObjectSize>) =>
    update({ ...data, items: items.map((item, j) => (i === j ? { ...item, ...values } : item)) });
  const unsorted = items.some((x, i) => i > 0 && meters(x) < meters(items[i - 1]));
  return (
    <div className="text-xs text-muted-foreground pb-4">
      {data.opening && (
        <label className="block mb-4">
          Opening hook
          <input
            className={field}
            maxLength={90}
            value={data.hook}
            placeholder="Automatically compare the first and last objects"
            onChange={(e) => update({ ...data, hook: e.target.value })}
          />
        </label>
      )}
      <div className="flex items-center justify-between">
        <strong className="text-sm text-foreground">Objects · {items.length}/24</strong>
        <button
          className={button}
          disabled={!unsorted}
          onClick={() => update({ ...data, items: [...items].sort((a, b) => meters(a) - meters(b)) })}
        >
          <ArrowDownWideNarrow size={16} />
          Sort by size
        </button>
      </div>
      <p className="leading-relaxed mb-3">
        Enter height for buildings, people and vehicles, or diameter for spheres. Units convert automatically for
        comparison. Edit the sample narration to match your objects.
      </p>
      {unsorted && <p className="text-destructive pb-3">Choose Sort by size to restore the camera path.</p>}
      {items.map((o, i) => (
        <details key={i} className="mb-2 rounded-xl border border-border bg-card" open={i === 0}>
          <summary className="flex items-center gap-2 px-3 py-3 cursor-pointer">
            <span className="font-mono tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <span className="flex-1 min-w-0 truncate text-foreground font-medium text-sm">
              {o.name || "Unnamed object"}
            </span>
            <span className="tabular-nums">
              {o.size.toLocaleString("en-US", { maximumSignificantDigits: 8 })} {o.measure}
            </span>
            {i > 0 && meters(items[i - 1]) > 0 && (
              <span className="bg-primary/10 text-primary rounded-md px-2 py-1 tabular-nums">
                {multiplier(meters(o) / meters(items[i - 1]))}
              </span>
            )}
            <span className="underline">Edit</span>
          </summary>
          <div className="px-3 pb-3 grid gap-3 grid-cols-2">
            <label>
              Name
              <input
                className={field}
                maxLength={24}
                value={o.name}
                onChange={(e) => patch(i, { name: e.target.value })}
              />
            </label>
            <label>
              3D model
              <select
                value={o.model}
                className={field + " capitalize"}
                onChange={(e) => patch(i, { model: e.target.value as ObjectSize["model"] })}
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m === "person" ? "Person (astronaut)" : m}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {diameter(o.model) ? "Diameter" : "Height"}
              <input
                className={field}
                type="number"
                step="any"
                min={0.000001}
                value={o.size || ""}
                onChange={(e) => patch(i, { size: Number(e.target.value) })}
              />
            </label>
            <label>
              Unit
              <select
                className={field}
                value={o.measure}
                onChange={(e) => patch(i, { measure: e.target.value as ObjectSize["measure"] })}
              >
                {Object.keys(factors).map((m) => (
                  <option key={m} value={m}>
                    {m === "person" ? "Person (astronaut)" : m}
                  </option>
                ))}
              </select>
            </label>
            {data.narration && (
              <label className="col-span-2">
                Voice line (optional)
                <input
                  className={field}
                  maxLength={100}
                  value={o.speech}
                  placeholder="Read name and measurement"
                  onChange={(e) => patch(i, { speech: e.target.value })}
                />
              </label>
            )}
            <button
              disabled={items.length === 2}
              className="flex gap-1 items-center text-destructive disabled:opacity-40"
              onClick={() => update({ ...data, items: items.filter((_, j) => i !== j) })}
            >
              <X size={14} /> Remove
            </button>
          </div>
        </details>
      ))}
      <button
        className={button}
        disabled={items.length >= 24}
        onClick={() => {
          const last = items.at(-1)!;
          update({
            ...data,
            items: [
              ...items,
              {
                name: "Object " + (items.length + 1),
                model: "sphere",
                size: Math.min(1e15, last.size * 2),
                measure: last.measure,
                speech: "",
              },
            ],
          });
        }}
      >
        <Plus size={16} />
        Add object
      </button>
      {data.finalComparison && data.narration && (
        <label className="block mt-3">
          Closing voice line
          <input
            className={field}
            maxLength={100}
            value={data.closing}
            placeholder="Automatic closing line"
            onChange={(e) => update({ ...data, closing: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
