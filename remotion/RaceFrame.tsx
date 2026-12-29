import React from "react";
import { racePlan, raceHold, raceStart, hookDuration } from "../src/lib/race-plan";
import { raceAt, raceColors } from "../src/lib/race";
import { raceEnd, raceIntro, type Race } from "../src/lib/stats";

const format = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
const scaleNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 2 });
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const condensed = '"Clip Barlow Condensed", sans-serif';
const editorial = { paper: "linear-gradient(#faf9f5 42%, #e4e8ec)", ink: "#142137", accent: "#2155cb", muted: "#586779", track: "#dce2ea", up: "#007659", down: "#b6344f" };
const palettes = {
  editorial,
  midnight: { paper: "linear-gradient(145deg,#101d33,#08101e)", ink: "#f4f8ff", accent: "#77deff", muted: "#adbed3", track: "#28374c", up: "#65e0b5", down: "#ff93a5" },
  broadcast: { paper: "linear-gradient(160deg,#1f1740,#0d0b1b)", ink: "#ffffff", accent: "#e0fc59", muted: "#c2bde4", track: "#36305a", up: "#7df1b9", down: "#ff94ae" },
  minimal: { ...editorial, paper: "#fff", accent: "#12171e", track: "#eef0f2" },
  "3d": { ...editorial, paper: "linear-gradient(#fcfdff,#dae4f2)" },
};
export const racePalette = (data: Race) => palettes[data.theme];

export function RaceFrame({ data, frame, picture }: {
  data: Race; frame: number; picture: (src: string) => React.ReactNode;
}) {
  const { year, progress, count, maximum, rows } = raceAt(data, frame);
  const palette = racePalette(data);
  const { events, summary, hook } = racePlan(data);
  const intro = raceStart(data) - raceIntro;
  const summaryAge = frame - raceEnd(data) - raceHold(data);
  const event = data.eventCallouts ? events.find(e => frame >= e.frame && frame < e.frame + 76) : undefined;
  const eventAge = event ? frame - event.frame : 0;
  const eventOpacity = clamp(eventAge / 6) * clamp((76 - eventAge) / 8);
  const leadChange = events.find(e => e.label === "New leader" && frame >= e.frame && frame < e.frame + 18);
  const bounce = leadChange ? Math.sin(Math.PI * (frame - leadChange.frame) / 18) : 0;
  const broadcast = data.theme === "broadcast";
  const raised = data.theme === "3d";
  const dark = broadcast || data.theme === "midnight";
  const surface: React.CSSProperties = { position: "absolute", inset: 0, background: palette.paper, color: palette.ink };
  if (frame < intro) return <div style={{ ...surface, display: "grid", alignContent: "center", padding: "0 8cqw" }}>
    <div style={{ opacity: clamp((hookDuration - frame) / 9), transform: `translateY(${4 * (1 - clamp(frame / 12))}cqw)` }}>
      <div style={{ fontSize: "4.5cqw", fontWeight: 750, color: palette.accent }}>{data.title}</div>
      <div style={{ fontSize: "10cqw", letterSpacing: "-.45cqw", margin: "4cqw 0 7cqw", fontWeight: 800, lineHeight: 1.02, overflowWrap: "anywhere" }}>{hook}</div>
      <div style={{ fontFamily: condensed, fontWeight: 800, fontSize: "6cqw" }}>{data.years[0]} — {data.years.at(-1)}</div>
      {rows.slice(0,3).map((r,i) => <div key={r.index} style={{ height: "3.2cqw", borderRadius: ".65cqw", marginTop: "1.8cqw",
        background: i ? palette.muted : palette.accent, width: (100 - i * 24) * clamp((frame - 5 - i * 5) / 20) + "%" }} />)}
    </div>
  </div>;
  if (data.endingSummary && summaryAge >= 0) return <div style={{ ...surface, padding: "0 7cqw", display: "grid", alignContent: "center" }}>
    <div style={{ color: palette.accent, fontWeight: 750, fontSize: "4cqw" }}>{data.years[0]} — {data.years.at(-1)}</div>
    <div style={{ fontSize: "7cqw", fontWeight: 800, margin: "2cqw 0 6cqw", letterSpacing: "-.35cqw", overflowWrap: "anywhere" }}>{data.title}</div>
    {summary.map((row, i) => {
      const t = clamp((summaryAge - i * 5) / 10);
      return <div key={row.label} style={{ opacity: t, transform: `translateY(${(1-t)*4}cqw)`, borderTop: ".3cqw solid " + palette.track, padding: "5cqw 0" }}>
        <div style={{ color: palette.muted, fontSize: "3.5cqw", fontWeight: 650 }}>{row.label}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "2cqw", marginTop: "2cqw", fontSize: "5.5cqw", fontWeight: 800 }}>
          <span style={{ overflowWrap: "anywhere" }}>{row.name}</span><span style={{ color: palette.accent, fontFamily: condensed, fontSize: "7cqw", whiteSpace: "nowrap" }}>{row.value}</span>
        </div>
      </div>;
    })}
  </div>;
  const enhanced = data.enhancedChart;
  const rowHeight = Math.min(19, 109 / count);
  const size = Math.min(enhanced ? 9 : 8, rowHeight * (enhanced ? .8 : .72));
  const settle = clamp((frame - raceEnd(data)) / 10);
  const line = Math.min(enhanced ? 4.45 : 4.2, rowHeight * .4);
  const chartTop = 46 + (109 - count * rowHeight) * .4;
  const ruler = 13 + size;
  return <div style={{ ...surface, opacity: data.endingSummary ? clamp(-summaryAge / 7) : 1 }}>
    <div style={{ position: "absolute", inset: "6cqw 6cqw auto", fontWeight: 800, opacity: clamp(1 - 2 * eventOpacity) }}>
      <div style={{ color: palette.accent, fontSize: "3cqw", letterSpacing: ".2cqw", textTransform: "uppercase" }}>
        Top {count} &nbsp; / &nbsp; {data.unit}
      </div>
      <div style={{ marginTop: "2cqw", fontSize: data.title.length > 32 ? "4.8cqw" : "6.8cqw", lineHeight: 1.04,
        letterSpacing: "-.3cqw", overflowWrap: "anywhere" }}>{data.title}</div>
    </div>
    {event && <div style={{ position: "absolute", top: "5.5cqw", left: "6cqw", right: "6cqw", opacity: clamp(2 * eventOpacity - 1),
      transform: `translateY(${2*(1-eventOpacity)}cqw)`, fontWeight: 800 }}>
      <div style={{ color: palette.accent, fontSize: "3cqw", textTransform: "uppercase", letterSpacing: ".25cqw" }}>{event.label}</div>
      <div style={{ fontSize: event.text.length > 33 ? "4.7cqw" : "5.8cqw", overflowWrap: "anywhere", letterSpacing: "-.2cqw", marginTop: "2cqw" }}>{event.text}</div>
    </div>}
    <div style={{ position: "absolute", bottom: "137cqw", left: "6cqw", right: "6cqw", display: "flex", alignItems: "center", gap: "4cqw" }}>
      <div style={{ fontFamily: condensed, fontSize: enhanced ? "15cqw" : "13cqw", letterSpacing: "-.4cqw", fontWeight: 800, color: palette.accent,
        transform: enhanced ? `translateY(${-.65 * Math.sin((year % 1) * Math.PI)}cqw)` : undefined }}>{Math.floor(year)}</div>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", color: palette.muted, fontSize: "3cqw", fontWeight: 650, marginBottom: "1.7cqw" }}>
          <span>{data.years[0]}</span><span>{data.years.at(-1)}</span>
        </div>
        <div style={{ height: ".75cqw", background: palette.track, borderRadius: "1cqw" }}>
          <div style={{ position: "relative", width: progress * 100 + "%", height: "100%", background: palette.accent }}>
            <div style={{ position: "absolute", right: "-1cqw", top: "-.68cqw", width: "2.1cqw", height: "2.1cqw", borderRadius: "50%", background: palette.accent }} />
          </div>
        </div>
      </div>
    </div>
    {enhanced && <div style={{ position: "absolute", top: chartTop - 3.2 + "cqw", left: ruler + "cqw", right: "5cqw", display: "flex",
      justifyContent: "space-between", color: palette.muted, fontWeight: 600, fontSize: "2.5cqw" }}>
      {[0, .25, .5, .75, 1].map(t => <span key={t}>{scaleNumber.format(t * rows[0].value)}</span>)}
    </div>}
    <div style={{ position: "absolute", top: chartTop + "cqw", left: "5cqw", right: "5cqw",
      height: count * rowHeight + "cqw", overflow: "hidden" }}>
      {Array.from({ length: count }, (_, i) => <div key={i} style={{ position: "absolute", top: (i + .5) * rowHeight + "cqw",
        transform: "translateY(-50%)", fontFamily: condensed, fontSize: "4cqw", color: i ? palette.muted : palette.accent, fontWeight: 800 }}>
        {!i && enhanced && rows[0].value > (rows[1]?.value ?? 0) ? <svg width="4.8cqw" viewBox="0 0 24 21" style={{ width: "4.8cqw", transform: `translateY(${-bounce}cqw) scale(${1 + bounce * .2})` }}><path d="M3 15 1 4l6 5 5-8 5 8 6-5-2 11ZM3 17h18v3H3Z" fill="#eba41d" stroke="#b47705" strokeWidth=".8"/></svg> : i + 1}
      </div>)}
      {rows.map(({ index, value, position, rank, gain, width, left }) => {
        const item = data.items[index];
        const color = data.theme === "minimal" ? (rank ? "#9ba7b4" : "#2454cc") : item.color ?? raceColors[index % raceColors.length];
        const enter = 1 - (1 - clamp((frame - intro - rank * .8) / (raceIntro * .6))) ** 3;
        const narrow = width < .79;
        const moving = data.movementIndicators && gain !== 0 && !narrow;
        const iconSize = narrow ? size * .68 : size;
        return <div key={index} style={{ position: "absolute", top: position * rowHeight + "cqw", height: rowHeight + "cqw",
          left: 6 + left * 84 + "cqw", width: width * 84 + "cqw", display: "flex", alignItems: "center", gap: narrow ? "1cqw" : "2cqw",
          opacity: enter * clamp(count - position), transform: `translateX(${(enter - 1) * 6}cqw)`, boxSizing: "border-box", paddingRight: narrow ? "1cqw" : 0 }}>
          <div style={{ width: iconSize + "cqw", height: iconSize + "cqw", borderRadius: "50%", overflow: "hidden",
            background: color, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800,
            fontSize: iconSize * .5 + "cqw", boxShadow: moving ? `0 0 0 .45cqw ${gain > 0 ? palette.up : palette.down}` : "0 0 0 .35cqw #fff" }}>
            {item.image ? picture(item.image) : Array.from(item.name)[0]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "1cqw", marginBottom: ".65cqw" }}>
              <span style={{ fontWeight: 700, fontSize: Math.min(line * (narrow ? .75 : 1), (narrow ? 53 : 90) / item.name.length) + "cqw", letterSpacing: "-.13cqw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}
                {moving && <span style={{ color: gain > 0 ? palette.up : palette.down, marginLeft: "1cqw", fontSize: ".8em" }}>{gain > 0 ? "▲" : "▼"}{Math.abs(gain)}</span>}
              </span>
              <span style={{ fontFamily: condensed, fontWeight: 800, fontSize: line * (narrow ? .9 : 1.16) + "cqw", color: rank ? palette.ink : palette.accent }}>
                {format.format(value * enter)}
              </span>
            </div>
            <div style={{ position: "relative", height: Math.min(rowHeight * (enhanced ? .32 : .25), 5) + "cqw", background: palette.track, borderRadius: broadcast || raised ? ".1cqw" : ".8cqw" }}>
              <div style={{ width: value / maximum * enter * 100 + "%", height: "100%", background: raised ? `linear-gradient(#ffffff30, transparent), ${color}` : color, borderRadius: "inherit",
                filter: dark ? "brightness(1.24)" : undefined,
                position: "relative",

                boxShadow: !rank && settle ? `0 0 0 ${settle * .38}cqw #e2ad27` : undefined }}>
                {raised && value * enter > 0 && <>
                  <div style={{ position: "absolute", bottom: "100%", width: "100%", height: ".65cqw", background: color,
                    filter: "brightness(1.3)", transformOrigin: "bottom left", transform: "skewX(-45deg)" }} />
                  <div style={{ position: "absolute", left: "100%", width: ".65cqw", height: "100%", background: color,
                    filter: "brightness(.66)", transformOrigin: "top left", transform: "skewY(-45deg)" }} />
                </>}
              </div>
              {enhanced && !narrow && [.25,.5,.75].map(t => <div key={t} style={{ position: "absolute", inset: `0 auto 0 ${t * 100}%`, width: ".23cqw", background: "#fff8" }} />)}
            </div>
          </div>
        </div>;
      })}
    </div>
    {data.source && <div style={{ position: "absolute", bottom: data.channelName || data.channelLogo ? "18cqw" : "10cqw", left: "5%", width: "90%",
      textAlign: "center", fontSize: "2.7cqw", fontWeight: 550, color: palette.muted }}>{data.source}</div>}
  </div>;
}
