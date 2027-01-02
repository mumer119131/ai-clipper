import React from "react";
import type { Elimination } from "../src/lib/stats";
import { eliminationPlan } from "../src/lib/elimination";

const display = '"Clip Barlow Condensed", sans-serif';
const ink = "#132437",
  mint = "#006c56",
  gold = "#ffbd44";
const ease = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;
const fmt = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 6 });
const small: React.CSSProperties = {
  fontSize: "3cqw",
  fontWeight: 800,
  letterSpacing: ".32cqw",
  textTransform: "uppercase",
};
const pos = (top: number): React.CSSProperties => ({
  position: "absolute",
  top: top + "cqw",
  left: "6%",
  width: "88%",
  textAlign: "center",
});
function layout(size: number, i: number) {
  const cols = Math.min(size, Math.ceil(Math.sqrt(size)));
  const rows = Math.ceil(size / cols);
  const width = Math.min(88 / cols, 80 / rows, 43);
  const row = Math.floor(i / cols);
  return {
    width,
    x: 50 + width * ((i % cols) - (Math.min(cols, size - row * cols) - 1) / 2),
    y: 94 + width * (row - (rows - 1) / 2),
  };
}
export function EliminationFrame({
  data,
  frame,
  picture,
}: {
  data: Elimination;
  frame: number;
  picture: (s: string) => React.ReactNode;
}) {
  const plan = eliminationPlan(data);
  const intro = frame < plan.stages[0].start,
    won = data.winnerReveal && frame >= plan.final;
  const index = plan.stages.findLastIndex((s) => frame >= s.start);
  const stage = plan.stages[Math.max(0, index)];
  const { before, after, reveal, rule } = stage;
  const age = frame - reveal;
  const progress = data.animateEliminations ? ease((age - 13) / 19) : Number(age >= 0);
  const left = age < 0 ? before.length : after.length;
  const seconds = Math.ceil(-age / 30);
  const badge = (i: number, size: number) => {
    const item = data.items[i];
    return (
      <div
        style={{
          width: size + "cqw",
          height: size + "cqw",
          display: "grid",
          placeItems: "center",
          borderRadius: "50%",
          overflow: "hidden",
          background: ink,
          color: "white",
          boxShadow: "0 .4cqw 1cqw #11223322",
          fontWeight: 800,
          fontSize: size * 0.39 + "cqw",
        }}
      >
        {data.showImages && item.image ? picture(item.image) : item.name.slice(0, 2).toUpperCase()}
      </div>
    );
  };
  const winner = data.items[plan.winner];
  const t = frame - plan.final;
  const threshold = (rule.operator === "gte" ? "≥ " : "≤ ") + fmt(rule.threshold) + " " + rule.unit;
  const label = intro ? plan.hook : rule.label;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: won
          ? "radial-gradient(circle at 50% 45%,#fff3bf,#fcf8ed 48%,#efede7)"
          : "radial-gradient(circle at 50% 44%,#fff,#eff4f2 70%,#e1ede8)",
        color: ink,
        overflow: "hidden",
      }}
    >
      {won ? (
        <div
          style={{
            ...pos(35),
            display: "grid",
            justifyItems: "center",
            gap: "5cqw",
            transform: "scale(" + (0.77 + 0.23 * ease(t / 18)) + ")",
          }}
        >
          <div style={{ ...small, color: mint, marginBottom: data.celebration ? "9cqw" : 0 }}>Last one standing</div>
          <div
            style={{
              position: "relative",
              padding: "1.1cqw",
              borderRadius: "50%",
              background: gold,
              boxShadow: "0 2cqw 6cqw #e7a53544",
            }}
          >
            {badge(plan.winner, 36)}
            {data.celebration && (
              <>
                <svg
                  viewBox="0 0 80 46"
                  style={{
                    position: "absolute",
                    width: "18cqw",
                    left: "10cqw",
                    top: "-6cqw",
                    transform: "translateY(" + -4 * (1 - ease(t / 16)) + "cqw) rotate(-8deg)",
                  }}
                >
                  <path d="M4 6L24 21 40 2 56 21 76 6 69 42H11Z" fill={gold} stroke="#ae6900" strokeWidth="3" />
                </svg>
                {Array.from({ length: 32 }, (_, i) => {
                  const a = i * 2.4,
                    r = 22 + ease(t / 26) * (10 + (i % 6) * 2);
                  return (
                    <div
                      key={i}
                      style={{
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: "1cqw",
                        height: "2.4cqw",
                        background: [gold, mint, "#ef6644"][i % 3],
                        opacity: 1 - ease((t - 24) / 30),
                        transform:
                          "translate(" +
                          Math.cos(a) * r +
                          "cqw," +
                          (Math.sin(a) * r + t * t * 0.004) +
                          "cqw) rotate(" +
                          (i * 55 + t * 5) +
                          "deg)",
                      }}
                    />
                  );
                })}
              </>
            )}
          </div>
          <div
            style={{
              fontFamily: display,
              fontWeight: 800,
              fontSize: Math.min(15, 153 / winner.name.length) + "cqw",
              overflowWrap: "anywhere",
              maxWidth: "100%",
            }}
          >
            {winner.name}
          </div>
          <div style={{ fontSize: "4cqw", fontWeight: 700 }}>
            {data.rules.length} {data.rules.length === 1 ? "round" : "rounds"} won
          </div>
        </div>
      ) : (
        <>
          <div
            style={{
              ...pos(23),
              ...small,
              color: mint,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{intro ? "Elimination battle" : "Round " + (index + 1) + " / " + plan.stages.length}</span>
            {data.showRemaining && (
              <span style={{ background: ink, color: "white", padding: "1.4cqw 2.4cqw", borderRadius: "8cqw" }}>
                {left} left
              </span>
            )}
          </div>
          <div
            style={{
              ...pos(31),
              fontWeight: 800,
              fontFamily: display,
              textWrap: "balance",
              overflowWrap: "anywhere",
              fontSize: (intro ? (label.length > 65 ? 5.3 : 7.1) : Math.min(9, 150 / label.length)) + "cqw",
              lineHeight: 1.03,
            }}
          >
            {label}
            {!intro && (
              <div style={{ marginTop: "1cqw", color: mint, fontSize: Math.min(7.5, 150 / threshold.length) + "cqw" }}>
                {threshold}
              </div>
            )}
          </div>
          {before.map((id, i) => {
            const item = data.items[id],
              to = after.indexOf(id),
              out = to === -1;
            const a = layout(before.length, i),
              b = out ? a : layout(after.length, to);
            const mix = (x: number, y: number) => x + (y - x) * progress;
            const size = mix(a.width, b.width) * 0.92;
            const exit = out ? (data.animateEliminations ? ease((age - 3 - (i % 5)) / 15) : progress) : 0;
            if (exit >= 1) return null;
            const score = data.showScores && age >= 0;
            const entry = intro ? ease((frame - (28 * i) / before.length) / 15) : 1;
            const focus = intro
              ? Math.max(0, 1 - Math.abs(((frame - 42) / Math.max(1, stage.start - 42)) * before.length - i) / 1.4)
              : 0;
            const number = score ? fmt(item.scores[index]) : "";
            return (
              <div
                key={id}
                style={{
                  position: "absolute",
                  top: mix(a.y, b.y) + "cqw",
                  left: mix(a.x, b.x) + "cqw",
                  width: size + "cqw",
                  height: size + "cqw",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "column",
                  gap: size * 0.05 + "cqw",
                  borderRadius: size * 0.16 + "cqw",
                  background: age < 0 ? (focus > 0.45 ? "#d3f8e9" : "#ffffff") : out ? "#ffcdc5" : "#c9f5e3",
                  boxShadow: "0 .45cqw 1.35cqw #0a393212, inset 0 0 0 .17cqw #143a3617",
                  opacity: (1 - exit) * (0.25 + 0.75 * entry),
                  transform:
                    "translate(-50%,-50%) translateY(" +
                    (exit * 6 + (1 - entry) * 4) +
                    "cqw) scale(" +
                    (1 - exit * 0.7 - 0.25 * (1 - entry) + focus * 0.06) +
                    ") rotate(" +
                    (out ? exit * (i % 2 ? 12 : -12) : 0) +
                    "deg)",
                }}
              >
                {badge(id, size * (score ? 0.4 : 0.48))}
                <div
                  style={{
                    fontWeight: 800,
                    textAlign: "center",
                    fontFamily: display,
                    fontSize: size * Math.min(item.name.length > 8 ? 0.16 : 0.2, 2.8 / item.name.length) + "cqw",
                    lineHeight: 1,
                    overflowWrap: "anywhere",
                    width: "95%",
                  }}
                >
                  {item.name}
                </div>
                {score && (
                  <strong
                    style={{
                      fontSize: size * Math.min(0.14, 1.4 / number.length) + "cqw",
                      color: out ? "#a62716" : mint,
                    }}
                  >
                    {number}
                  </strong>
                )}
                {out && age >= 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "5%",
                      right: "9%",
                      color: "#af2514",
                      fontWeight: 800,
                      fontSize: size * 0.25 + "cqw",
                    }}
                  >
                    ×
                  </span>
                )}
              </div>
            );
          })}
          <div style={{ ...pos(137), fontSize: "4.2cqw", fontWeight: 800, lineHeight: 1.15, overflowWrap: "anywhere" }}>
            {intro ? (
              data.title
            ) : age >= 0 ? (
              data.showRemaining ? (
                before.length - after.length + " eliminated"
              ) : (
                "Round complete"
              )
            ) : data.countdown && seconds <= 3 ? (
              <span style={{ fontSize: "7cqw", color: mint }}>{seconds}</span>
            ) : (
              "Who will survive?"
            )}
          </div>
          {data.showProgress && (
            <div style={{ ...pos(149), display: "flex", gap: "1cqw" }}>
              {plan.stages.map((s, i) => (
                <div key={i} style={{ height: ".85cqw", flex: 1, borderRadius: "1cqw", background: "#d1dedb" }}>
                  <div
                    style={{
                      background: mint,
                      width: Math.min(100, Math.max(0, (100 * (frame - s.start)) / (s.end - s.start))) + "%",
                      height: "100%",
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
