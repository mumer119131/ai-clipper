import { Plus, X, ImagePlus } from "lucide-react";
import { raceColors } from "@/lib/race";
import type { Race } from "@/lib/stats";

export function RaceTable({ data, update, photos, addPhoto }: {
  data: Race; update: (data: Race) => void; photos: (string | undefined)[];
  addPhoto: (index: number, file: File) => void;
}) {
  const { items, years } = data;
  function row(index: number, patch: Partial<Race["items"][number]>) {
    update({ ...data, items: items.map((item, i) => i === index ? { ...item, ...patch } : item) });
  }
  function removeYear(index: number) {
    update({ ...data, years: years.filter((_, i) => i !== index),
      items: items.map(item => ({ ...item, values: item.values.filter((_, i) => i !== index) })) });
  }
  return <>
    <div className="my-5 grid gap-4 sm:grid-cols-2">
      <label className="text-xs text-muted-foreground">Show up to
        <select className="mt-1 block h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
          value={data.topN} onChange={e => update({ ...data, topN: Number(e.target.value) })}>
          {Array.from({ length: 14 }, (_, i) => <option key={i} value={i+2}>Top {i+2}</option>)}
        </select>
      </label>
      <label className="text-xs text-muted-foreground">Timeline length <strong className="float-right text-primary">{data.duration}s</strong>
        <input type="range" min={5} max={150} value={data.duration} className="mt-4 w-full accent-primary"
          onChange={e => update({ ...data, duration: Number(e.target.value) })} />
      </label>
      <label className="text-xs text-muted-foreground sm:col-span-2">Source credit (optional)
        <input className="mt-1 border border-border text-sm text-foreground" maxLength={48} value={data.source}
          onChange={e => update({ ...data, source: e.target.value })} />
      </label>
    </div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{items.length} entries · {years.length} years</h2>
      <div className="flex gap-4 text-xs font-semibold text-primary">
        <button className="flex items-center gap-1 disabled:opacity-40" disabled={items.length >= 40}
          onClick={() => update({ ...data, items: [...items, { name: "Entry " + (items.length + 1), values: years.map(() => 0) }] })}><Plus size={15} /> Entry</button>
        <button className="flex items-center gap-1 disabled:opacity-40" disabled={years.length >= 250 || years.at(-1)! >= 9999}
          onClick={() => update({ ...data, years: [...years, years.at(-1)! + 1],
            items: items.map(item => ({ ...item, values: [...item.values, item.values.at(-1)!] })) })}><Plus size={15} /> Year</button>
      </div>
    </div>
    <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Scroll across to edit years. New years start with the previous values. Select a color or picture to change it.</p>
    <div className="max-h-[460px] overflow-auto rounded-lg border border-border">
      <table className="w-max border-separate border-spacing-0 text-xs tabular-nums">
        <thead className="sticky top-0 z-20 bg-card"><tr>
          <th className="sticky left-0 z-10 border-b border-r border-border bg-card px-3 text-left">Entry</th>
          {years.map((year, j) => <th key={j} className="border-b border-border px-2">
            <div className="flex w-24 items-center">
              <input type="number" aria-label={"Year " + (j+1)} className="text-right" value={year} onChange={e => update({ ...data, years: years.map((y, i) => j === i ? Number(e.target.value) : y) })} />
              <button className="p-1 text-muted-foreground hover:text-destructive" disabled={years.length <= 2} aria-label={"Remove year " + year} onClick={() => removeYear(j)}><X size={14}/></button>
            </div>
          </th>)}
        </tr></thead>
        <tbody>{items.map((item, i) => <tr key={i}>
          <td className="sticky left-0 z-10 border-b border-r border-border bg-card px-1">
            <div className="flex w-44 items-center gap-1 sm:w-56">
              <button aria-label={"Remove " + item.name} className="p-1 text-muted-foreground hover:text-destructive" disabled={items.length <= 2}
                onClick={() => update({ ...data, items: items.filter((_, index) => i !== index) })}><X size={14}/></button>
              <label className="relative grid size-4 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full" style={{ background: item.color ?? raceColors[i % raceColors.length] }}>
                <input type="color" className="absolute inset-0 cursor-pointer opacity-0" aria-label={"Color for " + item.name} value={item.color ?? raceColors[i % raceColors.length]} onChange={e => row(i, { color: e.target.value })} />
              </label>
              <label className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-muted bg-cover bg-center" style={{ backgroundImage: photos[i] ? `url("${photos[i]}")` : undefined }}>
                {!photos[i] && <ImagePlus size={14}/>}
                <input className="sr-only" aria-label={"Image for " + item.name} type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) addPhoto(i, file); }} />
              </label>
              <input aria-label={"Entry " + (i+1)} value={item.name} maxLength={24} onChange={e => row(i, { name: e.target.value })}/>
            </div>
          </td>
          {item.values.map((value, j) => <td key={j} className="border-b border-border px-2">
            <input aria-label={item.name + " " + years[j]} type="number" min={0} className="text-right" value={value}
              onChange={e => row(i, { values: item.values.map((v, index) => j === index ? Number(e.target.value) : v) })}/>
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
