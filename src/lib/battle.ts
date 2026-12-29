import type { Battle } from "./stats";

export function roundWinner(round: Battle["rounds"][number]) {
  if (round.left === round.right) return null;
  return (round.left > round.right) !== round.lowerWins ? 0 : 1;
}

// Every time is a frame index at 30 fps, shared by the preview, renderer and audio.
export function battlePlan(data: Battle) {
  const intro = data.vsIntro ? (data.narration ? 120 : 75) : 0;
  const duration = Math.max(data.narration ? 120 : 0, Math.round(30 * data.secondsPerRound));
  const score = [0, 0];
  const rounds = (data.multipleRounds ? data.rounds : data.rounds.slice(0, 1)).map((round, i) => {
    const start = intro + i * duration;
    const reveal = start + Math.round(duration * (data.roundSuspense ? .57 : data.animatedBars ? .32 : 0));
    const before = [...score];
    const winner = roundWinner(round);
    if (winner !== null) score[winner]++;
    return { start, reveal, before, after: [...score], winner, round };
  });
  const final = intro + duration * rounds.length;
  const end = final + (data.finalResult ? (data.narration ? 120 : 90) : 0);
  const winner = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
  return { intro, duration, rounds, final, end, score, winner };
}

export function battleCommentary(data: Battle) {
  if (!data.narration) return [];
  const { rounds, final, winner } = battlePlan(data);
  const lines = [];
  if (data.vsIntro) lines.push({ frame: 3, text: data.items[0].name + " versus " + data.items[1].name + "." });
  for (const [i, { start, round }] of rounds.entries()) {
    lines.push({ frame: start + 2, text: "Round " + (i + 1) + ". " + round.label + "." });
  }
  if (data.finalResult) lines.push({ frame: final + 3, text: winner === null ? "It's a draw!" : data.items[winner].name + " wins the battle!" });
  return lines;
}

export function battleSounds(data: Battle) {
  const plan = battlePlan(data);
  const cues = [];
  if (data.vsIntro && data.soundEffects) cues.push({ frame: 0, file: "title-swish.wav", duration: 21 });
  for (const { start, reveal } of plan.rounds) {
    if (data.soundEffects) {
      if (data.roundSuspense) for (const offset of [18, 10, 4]) cues.push({ frame: reveal - offset, file: "tick.wav", duration: 2 });
      cues.push({ frame: reveal, file: "pass.wav", duration: 8 });
    }
    if (data.podiumSounds && data.roundSuspense && reveal - start >= 30) cues.push({ frame: reveal - 30, file: "build.wav", duration: 30 });
  }
  if (data.finalResult && data.podiumSounds) cues.push({ frame: plan.final, file: "reveal.wav", duration: 30 });
  return cues;
}
