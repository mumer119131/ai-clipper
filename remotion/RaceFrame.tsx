import React from "react";
import { raceAt, raceColors } from "../src/lib/race";
import { raceEnd, raceIntro, type Race } from "../src/lib/stats";

const format = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const condensed = '"Clip Barlow Condensed", sans-serif';

export function RaceFrame({ data, frame, picture }: {
  data: Race; frame: number; picture: (src: string) => React.ReactNode;
}) {
  const { year, progress, count, maximum, rows } = raceAt(data, frame);
  const rowHeight = Math.min(18, 111 / count);
  const size = Math.min(8, rowHeight * .72);
  const settle = clamp((frame - raceEnd(data)) / 10);
  const line = Math.min(4.2, rowHeight * .4);
  return <>
    <div style={{ position: "absolute", inset: "7cqw 6cqw auto", fontWeight: 800 }}>
      <div style={{ color: "#2155cb", fontSize: "3cqw", letterSpacing: ".24cqw", textTransform: "uppercase" }}>
        Top {count} &nbsp; / &nbsp; {data.unit}
      </div>
      <div style={{ marginTop: "2cqw", fontSize: data.title.length > 32 ? "5cqw" : "7cqw", lineHeight: 1.04,
        letterSpacing: "-.32cqw", overflowWrap: "anywhere" }}>{data.title}</div>
    </div>
    <div style={{ position: "absolute", top: data.title.length < 26 ? "25cqw" : "29cqw", left: "6cqw", right: "6cqw", display: "flex", alignItems: "center", gap: "4cqw" }}>
      <div style={{ fontFamily: condensed, fontSize: "14cqw", letterSpacing: "-.4cqw", fontWeight: 800, color: "#2155cb" }}>{Math.floor(year)}</div>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", color: "#586779", fontSize: "3cqw", fontWeight: 650, marginBottom: "1.7cqw" }}>
          <span>{data.years[0]}</span><span>{data.years.at(-1)}</span>
        </div>
        <div style={{ height: ".75cqw", background: "#d6dce6", borderRadius: "1cqw" }}>
          <div style={{ position: "relative", width: progress * 100 + "%", height: "100%", background: "#2155cb" }}>
            <div style={{ position: "absolute", right: "-1cqw", top: "-.68cqw", width: "2.1cqw", height: "2.1cqw", borderRadius: "50%", background: "#2155cb" }} />
          </div>
        </div>
      </div>
    </div>
    <div style={{ position: "absolute", top: 46 + (111 - count * rowHeight) * .35 + "cqw", left: "5cqw", right: "5cqw",
      height: count * rowHeight + "cqw", overflow: "hidden" }}>
      {Array.from({ length: count }, (_, i) => <div key={i} style={{ position: "absolute", top: (i + .5) * rowHeight + "cqw",
        transform: "translateY(-50%)", fontFamily: condensed, fontSize: "4cqw", color: i ? "#748096" : "#2155cb", fontWeight: 800 }}>{i + 1}</div>)}
      {rows.map(({ index, value, position }, rank) => {
        const item = data.items[index];
        const color = item.color ?? raceColors[index % raceColors.length];
        const enter = 1 - (1 - clamp((frame - rank * .8) / (raceIntro * .6))) ** 3;
        // Yield the crossing lane to the higher-ranked bar until labels clear.
        const gap = rank ? position - rows[rank - 1].position : 1;
        const fading = clamp((gap - .6) / .35);
        return <div key={index} style={{ position: "absolute", top: position * rowHeight + "cqw", height: rowHeight + "cqw",
          left: "6cqw", right: 0, display: "flex", alignItems: "center", gap: "2cqw", zIndex: count - rank + 2,
          opacity: enter * fading * clamp(count - position), transform: `translateX(${(enter - 1) * 6}cqw)` }}>
          <div style={{ width: size + "cqw", height: size + "cqw", borderRadius: "50%", overflow: "hidden",
            background: color, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800,
            fontSize: size * .5 + "cqw", boxShadow: "0 0 0 .4cqw #fff" }}>
            {item.image ? picture(item.image) : Array.from(item.name)[0]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "1cqw", marginBottom: ".85cqw" }}>
              <span style={{ fontWeight: 700, fontSize: Math.min(line, 90 / item.name.length) + "cqw", letterSpacing: "-.13cqw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</span>
              <span style={{ fontFamily: condensed, fontWeight: 800, fontSize: line * 1.2 + "cqw", color: rank ? "#273954" : "#2155cb" }}>
                {format.format(value * enter)}
              </span>
            </div>
            <div style={{ height: Math.min(rowHeight * .25, 4.7) + "cqw", background: "#dfe4eb", borderRadius: ".55cqw" }}>
              <div style={{ width: value / maximum * enter * 100 + "%", height: "100%", background: color, borderRadius: "inherit",
                boxShadow: !rank && settle ? `0 0 0 ${settle * .45}cqw #e2ad27` : undefined }} />
            </div>
          </div>
        </div>;
      })}
    </div>
    {data.source && <div style={{ position: "absolute", bottom: data.channelName ? "18cqw" : "10cqw", left: "5%", width: "90%",
      textAlign: "center", fontSize: "2.7cqw", fontWeight: 550, color: "#596579" }}>{data.source}</div>}
  </>;
}
