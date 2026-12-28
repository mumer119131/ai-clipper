import React from "react";
import { statsFps, type Stats } from "../src/lib/stats";

const number = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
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
  const time = frame / statsFps / data.secondsPerItem;
  const current = Math.min(Math.floor(time), last);
  const camera = current === 0 ? 0 : current - 1 + ease((time - current) / 0.52);
  const offset = Math.min(1, camera) * 13;
  return <div style={{ containerType: "inline-size", width: "100%", height: "100%", position: "relative", overflow: "hidden",
    background: "radial-gradient(ellipse at 55% 80%, #163e49, #091321 65%)", fontFamily: "Arial, sans-serif", color: "#f8fbff", textAlign: "center", lineHeight: 1.08 }}>
    <div style={{ position: "absolute", inset: "0 0 24cqw", background: "repeating-linear-gradient(0deg, #a5dbe613 0 .24cqw, transparent .24cqw 12cqw)" }} />
    <div style={{ position: "absolute", top: "10cqw", width: "100%", fontSize: "3.3cqw", letterSpacing: ".45cqw", fontWeight: 700, color: "#86eadb", textTransform: "uppercase" }}>{data.unit}</div>
    <div style={{ position: "absolute", top: "17cqw", left: "6%", width: "88%", fontWeight: 900, fontSize: data.title.length > 32 ? "6.1cqw" : "8cqw", overflowWrap: "anywhere", textWrap: "balance" }}>{data.title}</div>
    {items.map((item, index) => {
      if (index > current || index < current - 2) return null;
      const growth = ease((time - index) / 0.72);
      const height = 74 * item.value / items[last].value * growth;
      const color = index === last ? "#ffcf65" : "#60e4cf";
      const rank = items.length - items.findLastIndex(other => other.value === item.value);
      return <div key={index} style={{ position: "absolute", bottom: "24cqw", left: (50 + offset + (index - camera) * 40) + "cqw", width: "30cqw", transform: "translateX(-50%)", opacity: ease((time - index + 0.08) / 0.25) }}>
        <div style={{ width: "16cqw", height: "16cqw", borderRadius: "50%", border: ".75cqw solid " + color, boxSizing: "border-box", margin: "0 auto 2cqw", overflow: "hidden", display: "grid", placeItems: "center", fontSize: "7cqw", fontWeight: 900, background: "#1e3848" }}>
          {item.image ? picture(item.image) : Array.from(item.name)[0]}
        </div>
        <div style={{ fontSize: item.name.length > 12 ? "3.5cqw" : "4.4cqw", padding: "0 .3cqw", overflowWrap: "anywhere", fontWeight: 700 }}>{item.name}</div>
        <div style={{ color, fontSize: "5.3cqw", fontWeight: 900, margin: "1cqw 0 5cqw" }}>{number.format(item.value * growth)}</div>
        <div style={{ position: "relative", height: height + "cqw", background: "linear-gradient(170deg," + color + ",#174466)", borderRadius: ".6cqw" }}>
          <div style={{ position: "absolute", inset: "0 0 0 81%", background: "#08152d47" }} />
          <div style={{ position: "absolute", width: "100%", height: "3cqw", top: "-3cqw", background: color, filter: "brightness(1.18)", clipPath: "polygon(19% 0,81% 0,100% 100%,0 100%)" }} />
        </div>
        <div style={{ position: "absolute", top: "100%", paddingTop: "3cqw", width: "100%", fontSize: "5cqw", fontWeight: 900, color }}>#{rank}</div>
      </div>;
    })}
    <div style={{ position: "absolute", bottom: "24cqw", width: "100%", height: ".3cqw", background: "#c9f6ff80" }} />
  </div>;
}
