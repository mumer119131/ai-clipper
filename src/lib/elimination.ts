import type { Elimination } from "./stats";

export function survivors(data: Elimination) {
  let active = data.items.map((_, i) => i);
  return data.rules.map((rule, i) => {
    const before = active;
    active = before.filter((index) => {
      const score = data.items[index].scores[i];
      return rule.operator === "gte" ? score >= rule.threshold : score <= rule.threshold;
    });
    return { rule, before, after: active };
  });
}

export function ruleText(rule: Elimination["rules"][number]) {
  return (
    rule.label +
    " " +
    (rule.operator === "gte" ? "at least " : "at most ") +
    rule.threshold.toLocaleString("en-US", { maximumFractionDigits: 6 }) +
    (rule.unit ? " " + rule.unit : "")
  );
}

export function eliminationPlan(data: Elimination) {
  const lines: { frame: number; until: number; text: string }[] = [];
  let cursor = 0;
  function segment(seconds: number, text?: string) {
    const start = cursor;
    const speak = data.narration && text;
    cursor += Math.ceil(
      30 * (speak ? Math.max(seconds, text.length / 13 + 0.85, text.split(/\s+/).length * 0.41 + 0.6) : seconds),
    );
    if (speak) lines.push({ frame: start + 2, until: cursor, text });
    return start;
  }
  const hook = data.hook || data.title + ". " + data.items.length + " contenders. Who will be left?";
  if (data.opening) segment(3, hook);
  const stages = survivors(data).map(({ rule, before, after }, i) => {
    const start = segment(data.roundSeconds, rule.speech || "Round " + (i + 1) + ". " + ruleText(rule) + ".");
    const result = after.length === 1 ? "One left." : after.length + " remain.";
    const reveal = segment(data.resultSeconds, data.spokenResults && data.showRemaining ? result : undefined);
    return { rule, before, after, start, reveal, end: cursor };
  });
  const winner = stages.at(-1)!.after[0];
  const final = cursor;
  if (data.winnerReveal)
    segment(data.winnerSeconds, data.spokenResults ? data.items[winner].name + " wins the challenge!" : undefined);
  return { hook, stages, final, winner, end: cursor, lines };
}

export function eliminationSounds(data: Elimination) {
  const plan = eliminationPlan(data);
  const sounds: { frame: number; file: string; duration: number }[] = [];
  for (const s of plan.stages) {
    if (data.soundEffects) sounds.push({ frame: s.start, file: "title-swish.wav", duration: 21 });
    if (data.suspenseSounds) {
      if (data.countdown)
        for (let f = s.reveal - 60; f >= Math.max(s.start + 1, s.reveal - 90); f -= 30)
          sounds.push({ frame: f, file: "tick.wav", duration: 2 });
      sounds.push({ frame: s.reveal - 30, file: "build.wav", duration: 30 });
    }
    if (data.eliminationSounds) sounds.push({ frame: s.reveal, file: "pass.wav", duration: 14 });
  }
  if (data.winnerReveal && data.podiumSounds) sounds.push({ frame: plan.final, file: "reveal.wav", duration: 30 });
  return sounds.sort((a, b) => a.frame - b.frame);
}
