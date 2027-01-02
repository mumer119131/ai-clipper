import React, { useLayoutEffect, useRef } from "react";
import type { TrueScale } from "../src/lib/stats";
import { diameter, scalePlan, scaleView, multiplier, sizeText } from "../src/lib/true-scale";
import { drawModel } from "./scale-models";

const accent = "#74f6d0",
  pale = "#a1b5ca";
const display = '"Clip Barlow Condensed", sans-serif';
const top = (y: number): React.CSSProperties => ({
  position: "absolute",
  top: y + "cqw",
  left: "6cqw",
  width: "87cqw",
});
const eyebrow: React.CSSProperties = {
  fontSize: "2.8cqw",
  letterSpacing: ".34cqw",
  textTransform: "uppercase",
  fontWeight: 700,
  color: accent,
};
export function TrueScaleFrame({ data, frame }: { data: TrueScale; frame: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plan = scalePlan(data);
  const { current, index, screenX, scale, f } = scaleView(plan, frame);
  const intro = frame < current.start,
    final = frame >= plan.final;
  const first = plan.stages[0],
    item = current.item;
  const angle = data.rotation ? frame * 0.0019 : 0.15;
  const h = current.height * scale;
  useLayoutEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.setTransform(10.8, 0, 0, 10.8, 0, 0);
    g.clearRect(0, 0, 100, 178);
    if (data.showStars) {
      for (let i = 1; i <= 230; i++) {
        const drift = Math.log(first.scale / scale) * 0.026;
        const x = (Math.sin(i * 237) * 0.5 + 0.5) * 100;
        const y = (((i * 13.754 + 200 - drift * (i % 5)) % 178) + 178) % 178;
        g.fillStyle = "rgba(193,224,255," + (0.23 + 0.17 * Math.sin(i + frame * 0.041)) + ")";
        g.fillRect(x, y, 0.08 + (i % 4) * 0.05, 0.08 + (i % 4) * 0.05);
      }
    }
    if (data.showGrid) {
      const power = Math.log10(scale);
      const fraction = power - Math.floor(power);
      for (const [step, alpha] of [
        [10 ** fraction, fraction],
        [10 ** (fraction + 1), 1 - fraction],
      ]) {
        g.lineWidth = 0.09;
        g.strokeStyle = "rgba(131,197,214," + alpha * 0.23 + ")";
        g.beginPath();
        for (let i = 0; i * step < 78; i++) {
          g.moveTo(4, 124 - i * step);
          g.lineTo(94, 124 - i * step);
        }
        for (let i = 0; i * step < 98; i++) {
          g.moveTo(4 + i * step, 46);
          g.lineTo(4 + i * step, 124);
        }
        g.stroke();
      }
      g.fillStyle = "#64869c";
      g.fillRect(4, 124, 90, 0.15);
    }
    for (let i = 0; i <= index; i++) {
      const obj = plan.stages[i],
        height = obj.height * scale;
      if (height > 900 || height < 0.08) continue;
      g.globalAlpha = i === index ? Math.min(1, f * 7) : 1;
      drawModel(g, obj.item.model, screenX(obj.x), height, angle);
    }
    g.globalAlpha = 1;
    if (data.showRuler && !intro && h < 75) {
      g.globalAlpha = Math.min(1, f * 2);
      g.strokeStyle = accent;
      g.lineWidth = 0.21;
      g.beginPath();
      g.moveTo(93, 124);
      g.lineTo(93, 124 - h);
      for (let j = 0; j <= 10; j++) {
        const y = 124 - (h * j) / 10;
        g.moveTo(93, y);
        g.lineTo(j % 5 ? 92 : 90.5, y);
      }
      g.stroke();
      g.globalAlpha = 1;
    }
  }, [data, frame, first, plan, scale, angle, screenX, index, f, h, intro]);
  const title = intro ? plan.hook : item.name;
  const other = final ? first : plan.stages[index - 1];
  const ratio = other ? current.height / other.height : 1;
  const dimension = (model: typeof item.model) => (diameter(model) ? "diameter" : "height");
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        color: "#f6fbff",
        background: "radial-gradient(ellipse at 48% 58%,#1b3a52,#0a1c31 47%,#050d1a 85%)",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvas}
        width={1080}
        height={1920}
        style={{
          position: "absolute",
          width: "100%",
          height: "100%",
          maskImage: "linear-gradient(transparent 22%, black 30%,black 70%,transparent 76%)",
        }}
      />
      <div style={{ ...top(23), ...eyebrow, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>{final ? "From first to last" : "TRUE SCALE"}</span>
        {data.showProgress && (
          <span style={{ color: pale }}>
            {String(index + 1).padStart(2, "0")} / {String(plan.stages.length).padStart(2, "0")}
          </span>
        )}
      </div>
      <div
        style={{
          ...top(29),
          fontFamily: display,
          fontWeight: 800,
          lineHeight: 1.01,
          textWrap: "balance",
          overflowWrap: "anywhere",
          fontSize: (intro ? Math.min(8, 475 / title.length) : Math.min(11, 155 / title.length)) + "cqw",
        }}
      >
        {title}
        {!intro && data.showSize && (
          <div
            style={{
              color: accent,
              fontFamily: '"Clip Inter",sans-serif',
              fontWeight: 600,
              fontSize: "4cqw",
              marginTop: "1.8cqw",
            }}
          >
            {sizeText(item)} <span style={{ color: pale, fontWeight: 400 }}>· {dimension(item.model)}</span>
          </div>
        )}
      </div>
      <div style={{ ...top(129), opacity: intro || final ? 1 : 0.25 + 0.75 * f }}>
        {other && data.showRatio && !intro ? (
          <div style={{ display: "flex", alignItems: "center", gap: "3cqw" }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: "10cqw", color: accent }}>
              {multiplier(ratio)}
            </span>
            <span
              style={{
                fontSize: other.item.name.length > 17 ? "3.1cqw" : "3.7cqw",
                lineHeight: 1.2,
                fontWeight: 600,
                overflowWrap: "anywhere",
              }}
            >
              {other.item.name}
              <br />
              <span style={{ color: pale }}>
                {data.showSize ? sizeText(other.item) + " · " : ""}
                {dimension(other.item.model)}
              </span>
            </span>
          </div>
        ) : (
          <div style={{ fontSize: "4.6cqw", fontWeight: 700, lineHeight: 1.14, overflowWrap: "anywhere" }}>
            {data.title}
          </div>
        )}
      </div>
      {data.showProgress && (
        <div style={{ ...top(146), display: "flex", gap: ".8cqw" }}>
          {plan.stages.map((s, i) => (
            <div key={i} style={{ flex: 1, background: "#32495d", height: ".62cqw" }}>
              <div
                style={{
                  width: Math.min(100, Math.max(0, (100 * (frame - s.start)) / (s.end - s.start))) + "%",
                  height: "100%",
                  background: accent,
                }}
              />
            </div>
          ))}
        </div>
      )}
      <div style={{ ...top(150), fontSize: "2.7cqw", color: pale }}>
        {final && first.height * scale * 10.8 < 1 ? "The first object is now smaller than one pixel" : "Sizes to scale · Spacing is illustrative"}
      </div>
    </div>
  );
}
