import React, { useLayoutEffect, useRef } from "react";
import {
  geoGraticule10,
  geoDistance,
  geoInterpolate,
  geoOrthographic,
  geoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import type { ConflictMap } from "../src/lib/stats";
import { coordinates, mapPlan, hookParts } from "../src/lib/conflict-map";
import borders from "./map-borders.json";

// Natural Earth 1:110m, Admin 0. Orthographic projection clips the far hemisphere.
const land = Object.entries(borders) as [string, GeoPermissibleObjects][];
const grid = geoGraticule10();
const coral = "#ff805f",
  mint = "#7ee8d7";
const clamp = (n: number) => Math.min(1, Math.max(0, n));
function ease(n: number) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}
const display = '"Clip Barlow Condensed", sans-serif';
const kicker: React.CSSProperties = {
  fontSize: "3cqw",
  fontWeight: 700,
  letterSpacing: ".38cqw",
  textTransform: "uppercase",
};
const base: React.CSSProperties = { position: "absolute", left: "6%", width: "88%" };

// Leave 240px at 1080x1920 for platform navigation and status overlays.
const header = { ...base, top: "12.5%" };

export function MapFrame({
  data,
  frame,
  orbit = [0, 0],
}: {
  data: ConflictMap;
  frame: number;
  orbit?: [number, number];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plan = mapPlan(data);
  const intro = frame < plan.intro,
    recap = data.mapSummary && frame >= plan.final;
  const event = plan.events.find((e) => frame < e.end) ?? plan.events.at(-1)!;
  const { index, item, start, impact } = event;
  const age = frame - impact;
  const origin = coordinates(data.actor);
  const dest = coordinates(item.name);
  const last = index === 0 ? origin : coordinates(data.items[index - 1].name);
  const travel = ease((frame - start) / (impact - start));
  const focus = geoInterpolate(last, dest)(travel);
  const exit = ease((frame - plan.final) / 39);
  const spin = intro ? (1 - ease(frame / plan.intro)) * 46 : 0;
  const center = recap ? geoInterpolate(dest, origin)(exit * 0.5) : focus;
  const approach = ease((frame - impact + 12) / 38) * 0.7 + ease((frame - impact) / (event.end - impact)) * 0.3;
  const pullBack = index === 0 ? 0 : 1 - ease((frame - start) / 18);
  const zoom = data.autoZoom ? 1 + (data.zoom - 1) * (intro ? 0 : Math.max(pullBack, approach)) * (1 - exit) : 1;
  const radius = 376 * zoom;
  const [ox, oy] = orbit;
  const heading = center[0] + spin + ox;
  const pitch = Math.max(-88, Math.min(88, center[1] + oy));
  const airborne = item.action === "Airstrike" || item.action === "Missile strike";
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const x = 540,
      y = 575;
    const projection = geoOrthographic().scale(radius).translate([x, y]).rotate([-heading, -pitch]).precision(0.65);
    const path = geoPath(projection, ctx);
    ctx.clearRect(0, 0, 1080, 1150);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.shadowColor = "#1d97d3";
    ctx.shadowBlur = 55;
    ctx.fillStyle = "#0a2848";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    const history = new Set(
      data.showHistory || recap ? data.items.slice(0, recap ? undefined : index).map((i) => i.name) : [],
    );
    for (const [name, geometry] of land) {
      ctx.beginPath();
      path(geometry);
      ctx.fillStyle =
        name === data.actor
          ? mint
          : !intro && !recap && name === item.name && age >= -9
            ? coral
            : history.has(name)
              ? "#bf6957"
              : "#45779a";
      ctx.fill();
      ctx.strokeStyle = "#0b3049";
      ctx.lineWidth = 1.55;
      ctx.stroke();
    }
    if (data.showGrid) {
      ctx.beginPath();
      path(grid);
      ctx.strokeStyle = "rgba(180,232,255,.16)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const shade = ctx.createRadialGradient(x - radius * 0.26, y - radius * 0.35, radius * 0.04, x, y, radius);
    shade.addColorStop(0, "#c7f6ff22");
    shade.addColorStop(0.56, "#01203a05");
    shade.addColorStop(0.9, "#000a2088");
    shade.addColorStop(1, "#03182ab0");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 1080, 1150);
    const strokeRoute = (end: [number, number], t: number, bright: boolean) => {
      const line = geoInterpolate(origin, end);
      ctx.beginPath();
      path({ type: "LineString", coordinates: Array.from({ length: 81 }, (_, j) => line((j * t) / 80)) });
      ctx.strokeStyle = bright ? "#ffe0b3" : "#ffb39880";
      ctx.lineWidth = bright ? 4 : 2;
      ctx.setLineDash(bright ? [13, 8] : []);
      ctx.lineDashOffset = -frame * 1.8;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (data.showRoute && !intro) {
      if (recap) for (const name of history) strokeRoute(coordinates(name), 1, false);
      else strokeRoute(dest, travel, true);
    }
    const dot = (point: [number, number], color: string, active: boolean) => {
      if (geoDistance([heading, pitch], point) > Math.PI / 2) return;
      const [px, py] = projection(point)!;
      ctx.save();
      ctx.translate(px, py);
      if (active && data.showImpact && age >= 0 && age < 37) {
        const t = age / 37;
        const fire = ctx.createRadialGradient(0, 0, 0, 0, 0, 118 * (0.2 + Math.sqrt(t)));
        fire.addColorStop(0, "#fff6cf");
        fire.addColorStop(0.3, "#ff9953");
        fire.addColorStop(1, "#ff532000");
        ctx.globalAlpha = (1 - t) ** 2;
        ctx.fillStyle = fire;
        ctx.fillRect(-160, -160, 320, 320);
        for (let j = 0; j < 2; j++) {
          const u = clamp((age - j * 6) / 30);
          ctx.beginPath();
          ctx.arc(0, 0, 12 + 124 * Math.sqrt(u), 0, Math.PI * 2);
          ctx.lineWidth = 5 * (1 - u) + 0.1;
          ctx.strokeStyle = "#ffcc88";
          ctx.stroke();
        }
        for (let j = 0; j < 15; j++) {
          const a = j * 2.4,
            r = (50 + ((j * 83) % 77)) * (1 - (1 - t) ** 3);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r, Math.sin(a) * r + 30 * t * t, 3 + (j % 4), 0, Math.PI * 2);
          ctx.fillStyle = "#ffb66f";
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(0, 0, active ? 14 : 8, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      if (active && data.showBomb && airborne && age >= -21 && age < 0) {
        const t = 1 + age / 21;
        ctx.translate(80 * (1 - t), -295 * (1 - t * t));
        ctx.rotate(0.33);
        ctx.fillStyle = "#ffcc94";
        ctx.strokeStyle = "#341e21";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-18, -48);
        ctx.lineTo(18, -48);
        ctx.lineTo(8, -24);
        ctx.lineTo(-8, -24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 33, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ed5b37";
        ctx.fillRect(-15, 7, 30, 8);
      }
      ctx.restore();
    };
    dot(origin, mint, false);
    for (const name of history) dot(coordinates(name), coral, false);
    if (!intro && !recap && age >= -21) dot(dest, coral, true);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#72d1fcaa";
    ctx.stroke();
  }, [data, frame, age, radius, heading, pitch, index, item, travel, origin, dest, intro, recap, airborne]);
  const span =
    data.items[0].year === data.items.at(-1)!.year
      ? String(data.items[0].year)
      : data.items[0].year + " – " + data.items.at(-1)!.year;
  const count = new Set(data.items.map((e) => e.name)).size;
  const { lead, question } = hookParts(data);
  const headline = recap ? count + " " + (count === 1 ? "country" : "countries") : item.name;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "radial-gradient(ellipse at 50% 48%,#103856,#061324 54%,#040d19)",
        color: "#f4fbff",
      }}
    >
      <canvas
        ref={canvas}
        width={1080}
        height={1150}
        style={{
          position: "absolute",
          top: "32cqw",
          width: "100%",
          height: "106.48cqw",
          maskImage: "linear-gradient(transparent,black 20%,black 72%,transparent 87%)",
        }}
      />
      {intro ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 1 - ease((frame - plan.intro + 8) / 8),
            pointerEvents: "none",
          }}
        >
          <div style={{ ...header, ...kicker, color: mint, display: "flex", alignItems: "center", gap: "2cqw" }}>
            <span style={{ width: "2cqw", height: "2cqw", background: coral, borderRadius: "50%" }} />
            Selected military actions
          </div>
          <div
            style={{
              ...base,
              top: "calc(12.5% + 5cqw)",
              fontFamily: display,
              fontWeight: 800,
              fontSize: question.length > 65 ? "6cqw" : lead || question.length > 45 ? "7.6cqw" : "9cqw",
              lineHeight: 1,
              textWrap: "balance",
              overflowWrap: "anywhere",
              textShadow: "0 1cqw 3cqw #061324",
              transform: "translateY(" + (1 - ease(frame / 14)) * 2 + "cqw)",
            }}
          >
            {lead && (
              <div style={{ color: coral, fontSize: lead.length > 22 ? "6.4cqw" : "7.6cqw", marginBottom: "1.5cqw" }}>
                {lead}
              </div>
            )}
            <div style={{ opacity: lead ? ease((frame - (data.narration ? 25 : 8)) / 13) : 1 }}>{question}</div>
          </div>
          <div style={{ ...base, top: "122cqw", textAlign: "center" }}>
            <div style={{ ...kicker, color: mint }}>{data.actor}</div>
            <div style={{ fontFamily: display, fontWeight: 800, fontSize: "13cqw", lineHeight: 1.25 }}>{span}</div>
            {data.showTimeline && (
              <div style={{ margin: "1cqw auto", width: "54%", height: ".7cqw", background: "#29415a" }}>
                <div style={{ background: coral, height: "100%", width: (100 * frame) / plan.intro + "%" }} />
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div style={header}>
            <div
              style={{
                ...kicker,
                fontSize: data.actor.length > 25 ? "2.25cqw" : "3cqw",
                display: "flex",
                justifyContent: "space-between",
                color: mint,
              }}
            >
              <span>{recap ? "In review" : data.actor}</span>
              <span style={{ color: "#acc2d7" }}>
                {recap ? span : String(index + 1).padStart(2, "0") + " / " + String(data.items.length).padStart(2, "0")}
              </span>
            </div>
            <div
              style={{
                marginTop: "1.5cqw",
                fontWeight: 700,
                fontSize: data.title.length > 33 ? "4.1cqw" : "5.1cqw",
                lineHeight: 1.08,
                overflowWrap: "anywhere",
              }}
            >
              {data.title}
            </div>
            <div
              style={{
                marginTop: "1cqw",
                lineHeight: 1,
                fontFamily: display,
                fontWeight: 800,
                letterSpacing: "-.4cqw",
                fontSize: recap ? "11cqw" : "14cqw",
                textShadow: "0 1cqw 3cqw #0009",
              }}
            >
              {recap ? span : item.year}
            </div>
          </div>
          <div
            style={{
              ...base,
              top: "116cqw",
              transform: "translateY(" + (1 - ease((frame - (recap ? plan.final : start)) / 12)) * 4 + "cqw)",
              textShadow: "0 1px 4px #061324",
            }}
          >
            <div style={{ ...kicker, color: coral }}>{recap ? "Selected events" : item.action}</div>
            <div
              style={{
                fontFamily: display,
                fontSize: Math.min(12, 146 / headline.length) + "cqw",
                fontWeight: 800,
                margin: "1cqw 0 2cqw",
              }}
            >
              {headline}
            </div>
            <div
              style={{
                fontSize: item.caption.length > 95 ? "3.55cqw" : "3.95cqw",
                lineHeight: 1.23,
                color: "#ddeafa",
                fontWeight: 500,
                overflowWrap: "anywhere",
              }}
            >
              {recap
                ? "A selection of " + data.items.length + " events. Markers indicate countries, not exact locations."
                : data.showCaption
                  ? item.caption
                  : ""}
            </div>
          </div>
          {data.showTimeline && (
            <div style={{ ...base, top: "150cqw", display: "flex", gap: ".9cqw" }}>
              {plan.events.map((e) => (
                <div key={e.index} style={{ flex: 1, height: ".78cqw", background: "#29415a", borderRadius: 6 }}>
                  <div
                    style={{
                      height: "100%",
                      width: 100 * clamp((frame - e.start) / e.duration) + "%",
                      borderRadius: 6,
                      background: e.index === index ? coral : mint,
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div style={{ ...base, top: "153cqw", fontSize: "2.7cqw", color: "#afc6d9", lineHeight: 1.15 }}>
        {data.showSource && data.source && <div>{data.source.slice(0, 50)}</div>}
        Modern borders · Illustrative markers · Natural Earth
      </div>
    </div>
  );
}
