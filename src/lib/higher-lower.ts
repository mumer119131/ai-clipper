import type { Quiz } from "./stats";

export function quizPairs(items: Quiz["items"], increasing: boolean) {
  const pairs = Array.from({ length: Math.floor(items.length / 2) }, (_, index) => {
    const reference = items[2 * index];
    const challenger = items[2 * index + 1];
    const gap =
      Math.abs(reference.value - challenger.value) / Math.max(reference.value, challenger.value, Number.MIN_VALUE);
    const level = gap >= 0.45 ? "Easy" : gap >= 0.15 ? "Medium" : "Hard";
    const answer = challenger.value > reference.value ? "Higher" : "Lower";
    return { reference, challenger, gap, level, answer, index };
  });
  return increasing ? pairs.sort((a, b) => b.gap - a.gap) : pairs;
}

export function quizPlan(data: Quiz) {
  const intro = data.quizIntro ? (data.narration ? 105 : 66) : 0;
  const guess = Math.max(data.narration ? 90 : 0, data.guessSeconds * 30);
  const hold = Math.round(data.answerSeconds * 30);
  const duration = guess + hold;
  const questions = quizPairs(data.items, data.increasingDifficulty).map((pair, i) => {
    const start = intro + i * duration;
    return { ...pair, start, reveal: start + guess };
  });
  const final = intro + questions.length * duration;
  const end = final + (data.scorePrompt ? (data.narration ? 120 : 90) : 0);
  return { intro, guess, duration, questions, final, end };
}

export function quizCommentary(data: Quiz) {
  if (!data.narration) return [];
  const { questions, final, end } = quizPlan(data);
  const lines = [];
  if (data.quizIntro) lines.push({ frame: 1, text: "Higher or lower? Keep score!" });
  for (const { challenger, start, reveal, answer } of questions) {
    lines.push({
      frame: start + 1,
      text: challenger.name + ". Higher or lower?",
      fallback: "Higher or lower?",
      until: reveal,
    });
    if (data.spokenAnswers)
      lines.push({ frame: reveal, until: reveal + Math.round(data.answerSeconds * 30), text: answer + "!" });
  }
  if (data.scorePrompt)
    lines.push({ frame: final + 1, until: end, text: "How many did you get right? Comment your score!" });
  return lines;
}

export function quizSounds(data: Quiz) {
  const { questions } = quizPlan(data);
  const cues = [];
  if (data.soundEffects && data.quizIntro) cues.push({ frame: 0, file: "title-swish.wav", duration: 21 });
  for (const { start, reveal } of questions) {
    if (data.soundEffects && data.countdown) {
      for (let f = start; f < reveal; f += 30) cues.push({ frame: f, file: "tick.wav", duration: 2 });
    }
    if (data.podiumSounds) cues.push({ frame: reveal, file: "reveal.wav", duration: 30 });
  }
  return cues;
}
