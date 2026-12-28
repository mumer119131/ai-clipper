import React from "react";
import { SubscribeArtwork } from "../src/components/subscribe-artwork";
import { subscribeMotion } from "../src/lib/subscribe-animation";
import { outroStart, statsFrames, statsFps, type Stats } from "../src/lib/stats";

const number = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
const condensed = '"Clip Barlow Condensed", sans-serif';
const space: React.CSSProperties = { position: "absolute", transformStyle: "preserve-3d" };
function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function StatsFrame({ data, frame, picture }: {
  data: Stats;
  frame: number;
  picture: (src: string) => React.ReactNode;
}) {
  const items = [...data.items].sort((a, b) => a.value - b.value);
  const last = items.length - 1;
  const scale = data.title.length > 32 || items.some(item => item.name.length > 14) ? 61 : 68;
  const time = frame / statsFps / data.secondsPerItem;
  const current = Math.min(Math.floor(time), last);
  const step = ease((time - current) / Math.min(0.68, data.growthFraction));
  const camera = current === 0 ? 0 : current - 1 + step;
  const yaw = -27 + 9 * ease(time / items.length);
  const pitch = -14 + 5 * ease(time / items.length);
  const travel = camera * 46 - Math.min(1, camera) * 21;
  const start = outroStart(data);
  const progress = (frame - start) / Math.max(1, statsFrames(data) - start);
  const hasEnding = data.subscribeAnimation !== "none";
  const fade = hasEnding ? ease((frame - start + 9) / 9) : 0;
  const lift = hasEnding ? ease((frame - start + 4) / 12) : 0;
  const motion = subscribeMotion(Math.min(0.9, Math.max(0, (progress - 0.14) / 0.86)));
  const grid = "linear-gradient(#76869a35 .18cqw, transparent .18cqw)";
  return <div style={{ containerType: "inline-size", width: "100%", height: "100%", position: "relative", overflow: "hidden",
    background: "linear-gradient(#faf9f5 42%, #e4e8ec)", fontFamily: '"Clip Inter", sans-serif', color: "#142137", lineHeight: 1 }}>
    {fade < 1 && <div style={{ position: "absolute", inset: 0, opacity: 1 - fade }}>
      <div style={{ position: "absolute", inset: "0", perspective: "255cqw", perspectiveOrigin: "50% 44%" }}>
        <div style={{ ...space, left: "50%", top: "50%", transform: `rotateX(${pitch}deg) rotateY(${yaw}deg) translateX(${-travel}cqw)` }}>
          <div style={{ position: "absolute", width: "600cqw", height: "340cqw", left: travel - 300 + "cqw", top: "-119cqw",
            transform: "rotateX(90deg)", backgroundImage: grid + ", " + grid.replace("(", "(90deg, "),
            backgroundPosition: -travel + "cqw 0", backgroundSize: "23cqw 23cqw", maskImage: "linear-gradient(transparent 25%, black 50%)" }} />
          {items.map((item, index) => {
            if (index > current || index < current - 2) return null;
            const exit = ease(camera - index - 1);
            const growth = ease((time - index) / data.growthFraction);
            const height = scale * item.value / items[last].value * growth;
            const rank = items.length - items.findLastIndex(other => other.value === item.value);
            const active = index === current;
            const face = active ? "#2358ed" : "#435470";
            return <div key={index} style={{ ...space, transform: `translate3d(${index * 46 - exit * 24}cqw,51cqw,0)` }}>
              <div style={{ position: "absolute", width: "44cqw", height: "33cqw", left: "-28cqw", top: "-16.5cqw",
                background: "radial-gradient(ellipse, #14223f65, transparent 71%)", transform: "rotateX(90deg)" }} />
              <div style={{ ...space, bottom: 0, left: "-13cqw", width: "26cqw", height: height + "cqw" }}>
                <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${face}, ${active ? "#1745ce" : "#2a3854"})`, transform: "translateZ(13cqw)", overflow: "hidden" }}>
                  <div style={{ fontFamily: condensed, fontWeight: 800, color: "#fff", fontSize: "10cqw", textAlign: "center", paddingTop: "3cqw", opacity: height >= 16 ? 1 : 0 }}>#{rank}</div>
                </div>
                <div style={{ position: "absolute", inset: 0, background: active ? "#1236a6" : "#1a273f", transform: "rotateY(90deg) translateZ(13cqw)" }} />
                <div style={{ position: "absolute", width: "100%", height: "26cqw", top: "-13cqw", background: active ? "#719aff" : "#91a1bb", transform: "rotateX(90deg)" }} />
              </div>
              <div style={{ position: "absolute", width: "40cqw", left: "-20cqw", bottom: height + 7 + "cqw", textAlign: "center", transformOrigin: "bottom center",
                transform: `rotateY(${-yaw}deg) rotateX(${-pitch}deg)` }}>
                <div style={{ width: "15cqw", height: "15cqw", borderRadius: "50%", border: ".65cqw solid white", boxSizing: "border-box", margin: "0 auto 1.6cqw", overflow: "hidden", display: "grid", placeItems: "center", fontSize: "7cqw", fontWeight: 800, background: "#ced9ec", boxShadow: "0 .6cqw 1.6cqw #1a273f22" }}>
                  {item.image ? picture(item.image) : Array.from(item.name)[0]}
                </div>
                <div style={{ fontSize: item.name.length > 14 ? "3.4cqw" : "4.2cqw", overflowWrap: "anywhere", fontWeight: 650, lineHeight: 1.1, letterSpacing: "-.13cqw" }}>{height < 16 ? "#" + rank + " · " : ""}{item.name}</div>
                <div style={{ fontFamily: condensed, fontWeight: 800, fontSize: "8.8cqw", color: active ? "#1745ce" : "#273752", fontVariantNumeric: "tabular-nums" }}>{number.format(item.value * growth)}</div>
              </div>
            </div>;
          })}
        </div>
      </div>
      <div style={{ position: "absolute", top: "9cqw", left: "7cqw", width: "86cqw" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "2cqw", color: "#1745ce", fontWeight: 750, fontSize: "3cqw", letterSpacing: ".3cqw", textTransform: "uppercase" }}>
          <span style={{ background: "currentColor", width: "5cqw", height: ".8cqw" }} />{data.unit}
        </div>
        <div style={{ fontWeight: 800, marginTop: "2.3cqw", fontSize: data.title.length > 32 ? "5.5cqw" : "8cqw", lineHeight: 1.03, letterSpacing: "-.38cqw", overflowWrap: "anywhere", textWrap: "balance" }}>{data.title}</div>
      </div>
    </div>}
    {data.channelName && <div style={{ position: "absolute", bottom: 12 + 78 * lift + "cqw", left: "6%", width: "88%",
      textAlign: "center", overflowWrap: "anywhere", letterSpacing: "-0.04em", lineHeight: 1.12,
      fontWeight: 700, fontSize: 3.6 + 3.2 * lift + "cqw", color: "#142137" }}>{data.channelName}</div>}
    {data.subscribeAnimation !== "none" && frame >= start && (
      <div style={{ position: "absolute", top: data.channelName ? "94cqw" : "79cqw", left: "6cqw", width: "88cqw", height: "19cqw",
        borderRadius: "4cqw", background: "#101816", opacity: motion.opacity,
        transform: `translateY(${motion.lift / 10.8}cqw) scale(${motion.scale})` }}>
        <SubscribeArtwork standalone style={data.subscribeAnimation} handle={data.channelName} color="#99E8C7" tapped={motion.tapped} />
      </div>
    )}
  </div>;
}
