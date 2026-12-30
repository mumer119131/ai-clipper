import React from "react";
import { quizPlan } from "../src/lib/higher-lower";
import type { Quiz } from "../src/lib/stats";

const navy = "#132444";
const blue = "#244ae4";
const mint = "#93f6cb";
const peach = "#ffad8b";
const display = '"Clip Barlow Condensed", sans-serif';
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
const ease = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;
const row: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between" };
const label: React.CSSProperties = {
  textTransform: "uppercase",
  letterSpacing: ".28cqw",
  fontWeight: 800,
  fontSize: "3.2cqw",
};

function Arrow({ up }: { up: boolean }) {
  return (
    <svg
      width="5cqw"
      height="5cqw"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      style={{ transform: up ? undefined : "rotate(180deg)" }}
    >
      <path d="M12 22V3M3 12l9-9 9 9" />
    </svg>
  );
}

export function QuizFrame({
  data,
  frame,
  picture,
}: {
  data: Quiz;
  frame: number;
  picture: (src: string) => React.ReactNode;
}) {
  const plan = quizPlan(data);
  const total = plan.questions.length;
  const index = Math.max(0, Math.min(total - 1, Math.floor((frame - plan.intro) / plan.duration)));
  const q = plan.questions[index];
  const intro = frame < plan.intro;
  const final = frame >= plan.final && data.scorePrompt;
  const revealed = frame >= q.reveal;
  const higher = q.answer === "Higher";
  const accent = higher ? mint : peach;
  const remaining = (q.reveal - frame) / plan.guess;
  const pop = data.animateAnswer ? ease((frame - q.reveal + 1) / 10) : 1;
  const exact = compact.format(q.reference.value) === compact.format(q.challenger.value);
  function panel(item: Quiz["items"][number], hidden: boolean, dark: boolean) {
    const value = exact ? String(item.value) : compact.format(item.value);
    return (
      <div
        style={{
          ...row,
          padding: "5cqw",
          gap: "4cqw",
          borderRadius: "5cqw",
          height: "44cqw",
          background: dark ? navy : "white",
          color: dark ? "white" : navy,
          boxShadow: "0 1cqw 3cqw #15377110",
        }}
      >
        {data.showImages && item.image && (
          <div style={{ width: "20cqw", height: "20cqw", borderRadius: "50%", overflow: "hidden", flexShrink: 0 }}>
            {picture(item.image)}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <div
            style={{ fontSize: item.name.length > 14 ? "4cqw" : "5.3cqw", overflowWrap: "anywhere", lineHeight: 1.1 }}
          >
            {item.name}
          </div>
          <div
            style={{
              fontFamily: display,
              fontSize: hidden ? "16cqw" : Math.min(16, 86 / value.length) + "cqw",
              margin: "1cqw 0 2cqw",
              color: dark ? (hidden ? "white" : accent) : blue,
              transformOrigin: "left",
              transform: dark && !hidden ? "scale(" + (0.72 + 0.28 * pop) + ")" : undefined,
            }}
          >
            {hidden ? "?" : value}
          </div>
          <div style={{ ...label, fontSize: data.unit.length > 16 ? "2.55cqw" : "3cqw", opacity: 0.76 }}>
            {data.unit}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: "8cqw 6cqw",
        textAlign: "center",
        fontWeight: 800,
        color: navy,
        background: "radial-gradient(circle at 85% 38%, #deebff, transparent 57%), linear-gradient(#fafaf5,#ebeff7)",
      }}
    >
      <div
        style={{
          fontSize: data.title.length > 34 ? "3.6cqw" : "4.6cqw",
          lineHeight: 1.16,
          height: "14cqw",
          overflowWrap: "anywhere",
        }}
      >
        {data.title}
      </div>
      {intro || final ? (
        <div
          style={{
            marginTop: "14cqw",
            transform: "translateY(" + (1 - ease((final ? frame - plan.final : frame) / 14)) * 6 + "cqw)",
          }}
        >
          <div style={{ ...label, color: blue }}>
            {final ? "Your score" : total + (total === 1 ? " round" : " rounds") + "  /  1 point each"}
          </div>
          <div
            style={{
              fontFamily: display,
              fontSize: "23cqw",
              textTransform: "uppercase",
              lineHeight: 0.93,
              margin: "7cqw 0",
            }}
          >
            {final ? (
              "___ / " + total
            ) : (
              <>
                Higher<div style={{ fontSize: "10cqw", margin: "2cqw" }}>or</div>
                <div style={{ color: blue }}>Lower?</div>
              </>
            )}
          </div>
          {final && (
            <div style={{ ...row, justifyContent: "center", gap: "1.5cqw", marginBottom: "7cqw" }}>
              {plan.questions.map((pair, i) => (
                <div
                  key={i}
                  style={{
                    background: pair.answer === "Higher" ? mint : peach,
                    borderRadius: "2cqw",
                    padding: "2cqw 1cqw",
                    fontSize: "3cqw",
                  }}
                >
                  {i + 1}
                  <div>
                    <Arrow up={pair.answer === "Higher"} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ fontSize: "5cqw" }}>{final ? "Comment your score!" : "Keep score as you play"}</div>
        </div>
      ) : (
        <>
          <div style={{ ...row, ...label, height: "6cqw", color: blue }}>
            <span>{data.showProgress && "Round " + (index + 1) + " / " + total}</span>
            {data.difficultyLabels && <span>{q.level}</span>}
          </div>
          <div style={{ ...row, gap: "1cqw", height: "6cqw", marginBottom: "3cqw" }}>
            {data.showProgress &&
              plan.questions.map((_, i) => (
                <div
                  key={i}
                  style={{ height: ".95cqw", flex: 1, background: i <= index ? blue : "#c4cfdf", borderRadius: "1cqw" }}
                />
              ))}
          </div>
          <div style={{ transform: "translateX(" + (1 - ease((frame - q.start) / 10)) * 5 + "cqw)" }}>
            {panel(q.reference, false, false)}
            <div style={{ ...row, justifyContent: "center", gap: "3cqw", height: "17cqw", position: "relative" }}>
              <div style={{ fontSize: "5.7cqw" }}>{revealed ? "The answer is…" : "Higher or lower?"}</div>
              {!revealed && data.countdown && (
                <div
                  style={{
                    padding: "1cqw",
                    borderRadius: "50%",
                    background: "conic-gradient(" + blue + " " + remaining * 360 + "deg,#c9d6ed 0)",
                  }}
                >
                  <div
                    style={{
                      background: "white",
                      width: "11cqw",
                      lineHeight: "11cqw",
                      borderRadius: "50%",
                      fontSize: "6cqw",
                    }}
                  >
                    {Math.ceil((q.reveal - frame) / 30)}
                  </div>
                </div>
              )}
            </div>
            {panel(q.challenger, !revealed, true)}
          </div>
          <div style={{ ...row, marginTop: "4cqw", gap: "3cqw" }}>
            {["Higher", "Lower"].map(
              (word, i) =>
                (!revealed || q.answer === word) && (
                  <div
                    key={word}
                    style={{
                      ...row,
                      justifyContent: "center",
                      gap: "2cqw",
                      background: i ? peach : mint,
                      borderRadius: "6cqw",
                      height: "12cqw",
                      fontSize: "5.6cqw",
                      flex: 1,
                      transform: revealed ? "scale(" + (0.84 + 0.16 * pop) + ")" : undefined,
                    }}
                  >
                    <Arrow up={!i} />
                    {word}
                  </div>
                ),
            )}
          </div>
        </>
      )}
    </div>
  );
}
