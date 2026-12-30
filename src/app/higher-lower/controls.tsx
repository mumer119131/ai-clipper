import { ArrowDown, ArrowUp, ImagePlus, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { Quiz } from "@/lib/stats";
import { quizPairs } from "@/lib/higher-lower";
import { NarrationVoicePicker } from "../narration-voice-picker";
import population from "../../../public/stats/population.json";

type Props = { data: Quiz; update: (next: Quiz) => void };
const field = "block rounded-md border border-border bg-card text-sm";
const options = [
  ["quizIntro", "Animated intro"],
  ["showImages", "Pictures and flags"],
  ["increasingDifficulty", "Easy to hard order"],
  ["difficultyLabels", "Difficulty labels"],
  ["showProgress", "Round counter and progress"],
  ["countdown", "Countdown timer"],
  ["animateAnswer", "Animate the reveal"],
  ["scorePrompt", "Answer key and score prompt"],
  ["autoSeo", "Automatic YouTube details"],
  ["narration", "Kokoro narration"],
  ["spokenAnswers", "Read answers aloud"],
] as const;

export function QuizEffects({ data, update }: Props) {
  return (
    <details open>
      <summary className="cursor-pointer py-4 font-semibold">Quiz effects</summary>
      <div className="grid gap-x-6 gap-y-4 pb-5 sm:grid-cols-2">
        {options.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <label htmlFor={key}>{label}</label>
            <Switch
              id={key}
              checked={data[key]}
              disabled={key === "spokenAnswers" && !data.narration}
              onCheckedChange={(on) => update({ ...data, [key]: on })}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-4 pb-4 sm:grid-cols-2">
        <label className="grid gap-2">
          Guess time · {Math.max(data.narration ? 3 : 2, data.guessSeconds)}s
          <input
            className="accent-primary"
            type="range"
            min={data.narration ? 3 : 2}
            max={8}
            value={Math.max(data.narration ? 3 : 2, data.guessSeconds)}
            onChange={(e) => update({ ...data, guessSeconds: Number(e.target.value) })}
          />
        </label>
        <label className="grid gap-2">
          Answer time · {data.answerSeconds}s
          <input
            className="accent-primary"
            type="range"
            min={1.5}
            max={5}
            step={0.5}
            value={data.answerSeconds}
            onChange={(e) => update({ ...data, answerSeconds: Number(e.target.value) })}
          />
        </label>
      </div>
      <p className="pb-4 text-xs text-muted-foreground">
        Hiding the timer keeps the guess time. Narrated questions get at least three seconds.
      </p>
      {data.narration && (
        <div className="grid gap-3 pb-5">
          <p className="text-xs text-muted-foreground">Choose a voice for the intro, questions and score prompt.</p>
          <NarrationVoicePicker
            value={data.narrationVoice}
            onChange={(narrationVoice) => update({ ...data, narrationVoice })}
          />
        </div>
      )}
    </details>
  );
}

export function QuizEditor({
  data,
  update,
  photos,
  addPhoto,
}: Props & {
  photos: (string | undefined)[];
  addPhoto: (i: number, file: File) => void;
}) {
  const order = quizPairs(data.items, data.increasingDifficulty);
  function move(i: number, j: number) {
    const items = data.items.slice();
    items.splice(j * 2, 0, ...items.splice(i * 2, 2));
    update({ ...data, items });
  }
  return (
    <div className="space-y-3 pb-5 text-sm">
      <div className="flex items-center justify-between">
        <strong>Questions · {order.length}/10</strong>
        <button
          type="button"
          className="flex items-center gap-1 text-primary disabled:opacity-40"
          disabled={order.length >= 10}
          onClick={() =>
            update({
              ...data,
              items: [...data.items, { name: "Reference", value: 100 }, { name: "Challenger", value: 80 }],
            })
          }
        >
          <Plus size={16} /> Add pair
        </button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Viewers guess whether the hidden value is higher or lower.{" "}
        {data.increasingDifficulty
          ? "Closer pairs play later. Turn off Easy to hard order under Quiz effects to move pairs manually."
          : "Pairs play in the order shown."}
      </p>
      {quizPairs(data.items, false).map(({ reference, challenger, index, level, answer }) => {
        const offset = index * 2;
        const invalid =
          reference.value === challenger.value ||
          reference.name.trim().toLowerCase() === challenger.name.trim().toLowerCase();
        return (
          <details key={index} open={index === 0 || invalid} className="rounded-xl border border-border">
            <summary className="cursor-pointer p-3">
              <span className="font-medium">
                {reference.name} / {challenger.name}
              </span>
              <span className="mt-1 block pl-4 text-xs text-muted-foreground">
                {invalid
                  ? "Use different names and values"
                  : "Plays #" + (order.findIndex((q) => q.index === index) + 1) + " · " + level + " · " + answer}
              </span>
            </summary>
            <div className="grid gap-2 px-2 sm:grid-cols-2">
              {[reference, challenger].map((item, n) => {
                const i = offset + n;
                const change = (patch: Partial<typeof item>) =>
                  update({ ...data, items: data.items.map((row, j) => (i === j ? { ...row, ...patch } : row)) });
                const side = n ? "Hidden" : "Visible";
                return (
                  <div key={i} className="min-w-0 rounded-xl border border-border bg-muted/30 p-3">
                    <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className={n ? "size-2 rounded-full bg-orange-400" : "size-2 rounded-full bg-blue-400"} />
                      {side} value
                    </div>
                    <div className="flex items-center gap-3">
                      <label
                        className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-cover bg-center hover:ring-2 hover:ring-primary"
                        style={photos[i] ? { backgroundImage: 'url("' + photos[i] + '")' } : undefined}
                      >
                        {!photos[i] && <ImagePlus size={18} />}
                        <input
                          aria-label={side + " picture"}
                          className="sr-only"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) addPhoto(i, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <input
                        className={field + " font-semibold"}
                        maxLength={24}
                        aria-label={side + " name"}
                        value={item.name}
                        onChange={(e) => change({ name: e.target.value })}
                      />
                    </div>
                    <input
                      className={field + " mt-2 w-full"}
                      type="number"
                      step="any"
                      min={0}
                      aria-label={side + " value"}
                      value={item.value}
                      onChange={(e) => change({ value: Number(e.target.value) })}
                    />
                    <div className="mt-3 flex items-center gap-2 text-xs">
                      <select
                        aria-label={side + " flag"}
                        value={population.items.some((row) => row.image === item.image) ? item.image : ""}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2"
                        onChange={(e) => change({ image: e.target.value || undefined })}
                      >
                        <option value="">No flag / custom</option>
                        {population.items.map((row) => (
                          <option key={row.image} value={row.image}>
                            {row.name} flag
                          </option>
                        ))}
                      </select>
                      <label className="p-1 text-primary">
                        Upload
                        <input
                          type="file"
                          className="sr-only"
                          accept="image/png,image/jpeg,image/webp"
                          aria-label={side + " upload"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) addPhoto(i, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {item.image && (
                        <button aria-label={"Remove " + side + " picture"} onClick={() => change({ image: undefined })}>
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 p-3 text-xs text-primary">
              <button
                onClick={() => {
                  const items = data.items.slice();
                  items.splice(offset, 2, challenger, reference);
                  update({ ...data, items });
                }}
              >
                Swap sides
              </button>
              {!data.increasingDifficulty && (
                <>
                  <button
                    aria-label="Move earlier"
                    disabled={index === 0}
                    className="disabled:opacity-30"
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    aria-label="Move later"
                    disabled={index === order.length - 1}
                    className="disabled:opacity-30"
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                </>
              )}
              <button
                className="ml-auto text-destructive disabled:opacity-30"
                disabled={order.length === 1}
                onClick={() => update({ ...data, items: data.items.filter((_, i) => Math.floor(i / 2) !== index) })}
              >
                Remove pair
              </button>
            </div>
          </details>
        );
      })}
    </div>
  );
}
