import { ArrowDown, ArrowUp, ImagePlus, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { Elimination } from "@/lib/stats";
import { survivors } from "@/lib/elimination";
import { NarrationVoicePicker } from "../narration-voice-picker";

type Props = { data: Elimination; update: (data: Elimination) => void };
const toggles = [
  ["opening", "Opening hook"],
  ["showImages", "Flags and portraits"],
  ["countdown", "Countdown"],
  ["animateEliminations", "Animated eliminations"],
  ["showRemaining", "Remaining counter"],
  ["showScores", "Reveal scores"],
  ["showProgress", "Round progress"],
  ["winnerReveal", "Winner reveal"],
  ["celebration", "Crown and confetti"],
  ["suspenseSounds", "Suspense sounds"],
  ["eliminationSounds", "Elimination sound"],
  ["narration", "Kokoro narration"],
  ["spokenResults", "Narrate results"],
  ["autoSeo", "YouTube details"],
] as const;
export function EliminationEffects({ data, update }: Props) {
  return (
    <details open>
      <summary className="py-4 font-semibold cursor-pointer">Battle effects and narration</summary>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 pb-5">
        {toggles.map(([k, label]) => (
          <div key={k} className="flex items-center justify-between gap-2">
            <label htmlFor={k}>{label}</label>
            <Switch
              id={k}
              checked={data[k]}
              disabled={(k === "celebration" && !data.winnerReveal) || (k === "spokenResults" && !data.narration)}
              onCheckedChange={(v) => update({ ...data, [k]: v })}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-4 pb-4 sm:grid-cols-3">
        {(
          [
            ["roundSeconds", "Round", 2, 10, 1],
            ["resultSeconds", "Results", 1.5, 5, 0.5],
            ["winnerSeconds", "Winner", 2, 7, 0.5],
          ] as const
        ).map(([k, label, min, max, step]) => (
          <label key={k} className="grid gap-2">
            {label} · {data[k]}s
            <input
              className="accent-primary w-full"
              type="range"
              min={min}
              max={max}
              step={step}
              value={data[k]}
              onChange={(e) => update({ ...data, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      {data.narration && (
        <div className="pb-4">
          <p className="text-xs text-muted-foreground pb-3">
            Longer narration extends the timing. Leave a round’s voice line blank to read its rule.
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
const field = "block rounded-lg bg-background border border-border w-full min-w-0 text-sm text-foreground";
const icon = "grid size-8 place-items-center hover:bg-muted rounded-md disabled:opacity-20";
const add = "inline-flex items-center gap-1 text-primary font-medium min-h-10 disabled:opacity-40";
type Rule = Elimination["rules"][number];
export function EliminationEditor({
  data,
  update,
  addPhoto,
}: Props & { addPhoto: (index: number, file: File) => void }) {
  const { items, rules } = data;
  const stages = survivors(data);
  const editRule = (i: number, change: Partial<Rule>) =>
    update({ ...data, rules: rules.map((r, j) => (i === j ? { ...r, ...change } : r)) });
  const patch = (i: number, change: Partial<Elimination["items"][number]>) =>
    update({ ...data, items: items.map((r, j) => (i === j ? { ...r, ...change } : r)) });
  function move(i: number, to?: number) {
    const order = rules.map((_, n) => n);
    order.splice(i, 1);
    if (to !== undefined) order.splice(to, 0, i);
    update({
      ...data,
      rules: order.map((n) => rules[n]),
      items: items.map((item) => ({ ...item, scores: order.map((n) => item.scores[n]) })),
    });
  }
  const issue = stages.findIndex(
    ({ before, after }, i) =>
      !after.length || before.length === after.length || (i === rules.length - 1 && after.length !== 1),
  );
  return (
    <div className="text-sm pb-4">
      {data.opening && (
        <label className="block mb-5 text-xs text-muted-foreground">
          Opening hook
          <input
            className={field + " mt-1"}
            maxLength={90}
            value={data.hook}
            placeholder="Automatic from video title and contender count"
            onChange={(e) => update({ ...data, hook: e.target.value })}
          />
        </label>
      )}
      <div className="flex items-center justify-between">
        <strong>Rounds · {rules.length}/12</strong>
        <button
          className={add}
          disabled={rules.length >= Math.min(12, items.length - 1)}
          onClick={() =>
            update({
              ...data,
              rules: [...rules, { label: "New test", threshold: 1, unit: "", operator: "gte", speech: "" }],
              items: items.map((item) => ({ ...item, scores: [...item.scores, 0] })),
            })
          }
        >
          <Plus size={15} /> Add round
        </button>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Each rule must remove at least one contender. Finish with one winner. Update custom voice lines when changing a
        rule.
      </p>
      {issue >= 0 && (
        <p className="text-destructive text-xs pb-3">
          Round {issue + 1} ·{" "}
          {stages[issue].after.length === 0
            ? "Everyone is out. Loosen the threshold."
            : stages[issue].before.length === stages[issue].after.length
              ? "No one is eliminated. Change or remove this rule."
              : "More than one contender remains. Add a rule or adjust the threshold."}
        </p>
      )}
      {stages.map(({ before, after, rule: r }, i) => {
        const invalid =
          before.length === after.length || !after.length || (i === rules.length - 1 && after.length !== 1);
        return (
          <details key={i} className="mb-2 rounded-xl border border-border bg-card" open={i === 0}>
            <summary className="flex items-center gap-2 px-3 py-2 cursor-pointer">
              <span className="font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="flex-1 min-w-0 truncate font-medium">
                {r.label}{" "}
                <span className="text-muted-foreground">
                  {r.operator === "gte" ? "≥" : "≤"} {r.threshold} {r.unit}
                </span>
              </span>
              <span
                className={
                  "text-xs tabular-nums rounded-md px-2 py-1 " +
                  (invalid ? "text-destructive bg-destructive/10" : "text-primary bg-primary/10")
                }
              >
                {before.length} → {after.length}
              </span>
              <span className="text-xs underline">Edit</span>
            </summary>
            <div className="px-3 pb-3 grid gap-2 text-xs text-muted-foreground">
              <label>
                Metric
                <input
                  className={field}
                  maxLength={32}
                  value={r.label}
                  onChange={(e) => editRule(i, { label: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label>
                  Keep
                  <select
                    className={field + " h-10"}
                    value={r.operator}
                    onChange={(e) => editRule(i, { operator: e.target.value as Rule["operator"] })}
                  >
                    <option value="gte">At least</option>
                    <option value="lte">At most</option>
                  </select>
                </label>
                <label>
                  Threshold
                  <input
                    className={field}
                    type="number"
                    step="any"
                    value={r.threshold}
                    onChange={(e) => editRule(i, { threshold: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Unit
                  <input
                    className={field}
                    maxLength={14}
                    value={r.unit}
                    onChange={(e) => editRule(i, { unit: e.target.value })}
                  />
                </label>
              </div>
              {data.narration && (
                <label>
                  Voice line (optional)
                  <input
                    className={field}
                    maxLength={100}
                    placeholder="Read the rule automatically"
                    value={r.speech}
                    onChange={(e) => editRule(i, { speech: e.target.value })}
                  />
                </label>
              )}
              <div className="flex items-center gap-1">
                <button className={icon} aria-label="Move round up" disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ArrowUp size={16} />
                </button>
                <button
                  className={icon}
                  aria-label="Move round down"
                  disabled={i === rules.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  className="ml-auto text-destructive disabled:opacity-30"
                  disabled={rules.length === 1}
                  onClick={() => move(i)}
                >
                  Remove round
                </button>
              </div>
            </div>
          </details>
        );
      })}
      <div className="flex items-center justify-between mt-4">
        <strong>Contenders · {items.length}/50</strong>
        <button
          className={add}
          disabled={items.length >= 50}
          onClick={() =>
            update({ ...data, items: [...items, { name: "Entry " + (items.length + 1), scores: rules.map(() => 0) }] })
          }
        >
          <Plus size={15} /> Add contender
        </button>
      </div>
      <p className="text-xs text-muted-foreground mb-2">
        Enter one value per round. R1 is the first rule. Choose a picture or use initials.
      </p>
      <div className="max-h-80 overflow-auto border rounded-xl border-border">
        <table className="w-full text-xs text-left">
          <thead className="sticky top-0 bg-card z-10">
            <tr>
              <th className="p-2">Name</th>
              {rules.map((r, i) => (
                <th key={i} className="p-2 min-w-16" title={r.label}>
                  R{i + 1}
                </th>
              ))}
              <th aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i} className="border-t border-border">
                <td className="min-w-40">
                  <div className="flex items-center pl-1">
                    {data.showImages && (
                      <>
                        <label
                          className="grid place-items-center size-8 shrink-0 text-primary"
                          title={item.image ?? "Add picture"}
                        >
                          <input
                            className="sr-only"
                            type="file"
                            accept="image/*"
                            aria-label={"Picture for " + item.name}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) addPhoto(i, f);
                              e.target.value = "";
                            }}
                          />
                          <ImagePlus size={16} />
                        </label>
                        {item.image && (
                          <button
                            className="text-muted-foreground"
                            aria-label={"Clear picture for " + item.name}
                            onClick={() => patch(i, { image: undefined })}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </>
                    )}
                    <input
                      aria-label={"Contender " + (i + 1)}
                      maxLength={24}
                      value={item.name}
                      onChange={(e) => patch(i, { name: e.target.value })}
                    />
                  </div>
                </td>
                {item.scores.map((score, j) => (
                  <td key={j}>
                    <input
                      type="number"
                      step="any"
                      aria-label={item.name + " round " + (j + 1)}
                      value={score}
                      onChange={(e) =>
                        patch(i, { scores: item.scores.map((v, k) => (j === k ? Number(e.target.value) : v)) })
                      }
                    />
                  </td>
                ))}
                <td>
                  <button
                    className={icon}
                    disabled={items.length <= 2}
                    aria-label={"Remove " + item.name}
                    onClick={() => update({ ...data, items: items.filter((_, n) => i !== n) })}
                  >
                    <X size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
