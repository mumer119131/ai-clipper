import { TrueScaleFrame } from "./TrueScaleFrame";
import { EliminationFrame } from "./EliminationFrame";
import { MapFrame } from "./MapFrame";
import { QuizFrame } from "./QuizFrame";
import { BattleFrame } from "./BattleFrame";
import React from "react";
import { RaceFrame, racePalette } from "./RaceFrame";
import { SubscribeArtwork } from "../src/components/subscribe-artwork";
import { subscribeMotion } from "../src/lib/subscribe-animation";
import { buttonPresses, comparisonLabel, hookFrames, rankingQuestion, statsTimeline, introFrames, pullbackFrames, pullbackStart, rankingFadeFrames, titleHoldFrames, outroStart, statsFrames, statsFps, type StudioData, type Stats } from "../src/lib/stats";

const number = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
const condensed = '"Clip Barlow Condensed", sans-serif';
const space: React.CSSProperties = { position: "absolute", transformStyle: "preserve-3d" };
function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// Give each line its own width so it can slide from centered to left aligned
// without changing line breaks halfway through the move.
function titleLines(title: string) {
  const limit = title.length > 32 ? 25 : 17;
  const lines: string[] = [];
  for (const word of title.split(/\s+/)) {
    const previous = lines.length - 1;
    if (previous < 0 || lines[previous].length + word.length + 1 > limit) lines.push(word);
    else lines[previous] += " " + word;
  }
  return lines;
}

const medals = [
  { front: "linear-gradient(115deg, #efac20, #ffe68c 32%, #f8c23f 60%, #d69410)", side: "#ae6b07", top: "#ffeb9e", ink: "#543302" },
  { front: "linear-gradient(115deg, #adb9ca, #f1f5fa 32%, #c2cedc 60%, #97a6ba)", side: "#75869f", top: "#e4ebf4", ink: "#293953" },
  { front: "linear-gradient(115deg, #c47a48, #f3b886 32%, #d48b55 60%, #ac5c30)", side: "#803f22", top: "#f6c194", ink: "#48210e" },
];

function WinnerCrown({ seconds }: { seconds: number }) {
  if (seconds < 0) return null;
  const arrival = ease(seconds / 0.24);
  const bounce = Math.sin(Math.PI * ease((seconds - 0.24) / 0.23));
  return <svg viewBox="0 0 100 72" aria-hidden style={{
    position: "absolute", width: "10cqw", left: "15cqw", top: "5cqw", height: "7.2cqw", zIndex: 1,
    opacity: ease(seconds / 0.12), transformOrigin: "50% 100%",
    transform: `translateY(${-3 * (1 - arrival) - bounce}cqw) rotate(${-14 + 8 * arrival}deg) scale(${0.55 + 0.45 * arrival})`,
  }}>
    <path d="M15 54 7 17 32 35 50 7 68 35 93 17 85 54Z" fill="#ffcc3e" stroke="#a56204" strokeWidth="3" strokeLinejoin="round" />
    <path d="M15 54 7 17 32 35 38 54ZM85 54 93 17 68 35 62 54Z" fill="#efa514" />
    <rect x="14" y="53" width="72" height="12" rx="5" fill="#ffdc69" stroke="#a56204" strokeWidth="3" />
    {[7, 50, 93].map(x => <circle key={x} cx={x} cy={x === 50 ? 7 : 17} r="5" fill="#ffe88b" stroke="#a56204" strokeWidth="2.5" />)}
    <path d="m50 26 7 10-7 10-7-10Z" fill="#fff7c1" />
  </svg>;
}

function OpeningQuestion({ data, frame }: { data: Stats; frame: number }) {
  const enter = ease(frame / 12);
  return <div style={{ position: "absolute", inset: "0 7%", display: "grid", alignContent: "center",
    textAlign: "center", opacity: 1 - ease((frame - hookFrames + 9) / 9) }}>
    <div style={{ fontSize: "4.6cqw", fontWeight: 700, color: "#1745ce", overflowWrap: "anywhere" }}>{data.title}</div>
    <div style={{ margin: "4cqw 0 10cqw", fontSize: "10cqw", lineHeight: 1.02, letterSpacing: "-.5cqw", fontWeight: 800,
      transform: `translateY(${(1 - enter) * 3}cqw)` }}>{rankingQuestion(data.items)}</div>
    <div style={{ display: "flex", alignItems: "end", justifyContent: "center", gap: "10cqw", height: "42cqw" }}>
      {[0, 1].map(i => <div key={i} style={{ width: "20cqw", height: 32 + i * 10 + "cqw",
        background: medals[0].front, color: medals[0].ink, fontFamily: condensed, fontWeight: 800, fontSize: "15cqw",
        transformOrigin: "bottom", transform: `scaleY(${ease((frame - i * 4) / 17)})` }}>
        <div style={{ height: "4cqw", background: medals[0].top, transform: "skewX(-45deg) translateY(-100%)" }} />
        <div style={{ position: "absolute", top: 0, left: "100%", width: "4cqw", height: "100%", background: medals[0].side, transform: "skewY(-45deg) translateY(-2cqw)" }} />
        ?
      </div>)}
    </div>
  </div>;
}

function GoldBurst({ age }: { age: number }) {
  if (age < 0 || age >= 27) return null;
  const t = age / 27;
  return <div style={{ position: "absolute", left: "50%", top: "9cqw", opacity: 1 - t * t }}>
    {Array.from({ length: 16 }, (_, i) => {
      const angle = Math.PI * (i / 15 * 1.2 - 0.1);
      const radius = 5 + (i % 2 ? 13 : 17) * (1 - (1 - t) ** 3);
      return <div key={i} style={{ position: "absolute", width: ".8cqw", height: "1.7cqw", background: i % 2 ? "#e69b0a" : "#ffcc3e",
        transform: `translate(${Math.cos(angle) * radius}cqw,${-Math.sin(angle) * radius + 11 * t * t}cqw) rotate(${i * 71 + t * 350}deg)` }} />;
    })}
  </div>;
}

type FrameProps = { frame: number; picture: (src: string) => React.ReactNode };

export function StatsFrame({ data, frame, picture, orbit }: FrameProps & { data: StudioData; orbit?: [number,number] }) {
  if ("cameraStyle" in data) return <TowerFrame data={data} frame={frame} picture={picture} />;
  const start = outroStart(data);
  const opacity = data.subscribeAnimation === "none" ? 1 : ease((start - frame) / rankingFadeFrames);
  return <div style={{ containerType: "inline-size", width: "100%", height: "100%", position: "relative", overflow: "hidden",
    background: "linear-gradient(#faf9f5 42%, #e4e8ec)", fontFamily: '"Clip Inter", sans-serif', color: "#142137", lineHeight: 1 }}>
    {opacity > 0 && <div style={{ opacity }}>{"trueScale" in data ? <TrueScaleFrame data={data} frame={frame}/> : "elimination" in data ? <EliminationFrame data={data} frame={frame} picture={picture} /> : "map" in data ? <MapFrame data={data} frame={frame} orbit={orbit} /> : "quiz" in data ? <QuizFrame data={data} frame={frame} picture={picture} /> : "rounds" in data ? <BattleFrame data={data} frame={frame} picture={picture} /> : <RaceFrame data={data} frame={frame} picture={picture} />}</div>}
    <Ending picture={picture} data={"branding" in data && !data.branding ? { ...data, channelName: "", channelLogo: undefined } : data} frame={frame} />
  </div>;
}

function TowerFrame({ data, frame, picture }: FrameProps & { data: Stats }) {
  const offset = data.curiosityHook ? hookFrames : 0;
  const timeline = statsTimeline(data);
  const items = timeline.map(entry => entry.item);
  const last = items.length - 1;
  const longLabels = data.title.length > 32 || titleLines(data.title).length > 2 || items.some(item => item.name.length > 14);
  const scale = (longLabels ? 54 : 62) * (data.manualScale ? data.comparisonHeight / 100 : 1);
  const centered = 1 - ease((frame - offset - titleHoldFrames) / (introFrames - titleHoldFrames));
  const alignment: React.CSSProperties = {
    position: "relative", width: "max-content", maxWidth: "100%",
    left: 50 * centered + "%", transform: `translateX(${-50 * centered}%)`,
  };
  const reveal = ease((frame - offset - introFrames) / 8);
  const current = Math.max(0, timeline.findLastIndex(entry => frame >= entry.start));
  const entry = timeline[current];
  const elapsed = Math.max(0, frame - entry.start);
  const duration = entry.duration;
  const factOpacity = entry.fact ? ease((frame - entry.end) / 6) * ease((entry.next - frame) / 6) : 0;
  const time = current + Math.min(1, elapsed / duration);
  const previousValue = items[Math.max(0, current - 1)].value;
  const growthProgress = ease(elapsed / (entry.end - entry.start));
  const axisMax = data.manualScale && data.fixedComparisonScale ? items[last].value : previousValue + (items[current].value - previousValue) * growthProgress;
  const step = ease(elapsed / (duration * Math.min(0.68, data.growthFraction)));
  const hidden = entry.suspense && frame < entry.end;
  const showGain = data.liveComparisons && current > 0 && !hidden;
  const gainOpacity = ease((frame - (entry.suspense ? entry.end : entry.start + duration * 0.35)) / 5)
    * (current === last ? 1 : ease((entry.next - frame) / 4));
  const climb = data.cameraStyle === "climb";
  const move = elapsed / (entry.end - entry.start);
  // Reach the next column slightly before its summit. The counter and sound
  // still finish on the same frame as in the comparison view.
  const camera = current === 0 ? 0 : current - 1 + (climb ? ease(move / 0.78) : step);
  const wide = ease((frame - pullbackStart(data)) / pullbackFrames);
  const close = 1 - wide;
  const yaw = (climb ? -21 : -27 + 9 * ease(time / items.length)) * close - 6 * wide;
  const pitch = (climb ? -10 : -14 + 5 * ease(time / items.length)) * close - 8 * wide;
  // Cancel the vertical drift from yaw followed by pitch along the row.
  const sy = Math.sin(yaw * Math.PI / 180), cy = Math.cos(yaw * Math.PI / 180);
  const sp = Math.sin(pitch * Math.PI / 180), cp = Math.cos(pitch * Math.PI / 180);
  const baselineSlope = -sy * sp / cp;
  // Interpolate in screen space to keep the winner in view even on long rankings.
  const fit = Math.min(0.88, 94 / (items.length * 46));
  const zoom = (climb ? 1.12 : 1) * close + wide * fit;
  const travel = (climb ? camera * 46 * 1.12 : camera * 46 - Math.min(1, camera) * 21) * close + last * 23 * fit * wide;
  // One world scale for the entire climb. Limit the distance on extreme
  // datasets without distorting the ratios between towers.
  const maximum = items[last].value;
  const worldHeight = Math.min(1600, Math.max(200, 110 * (maximum / items[0].value)))
    * (data.manualScale ? data.climbHeight / 100 : 1);
  const firstFloor = Math.min(52, worldHeight * (items[0].value / maximum) * 0.35);
  const from = current ? worldHeight * (previousValue / maximum) + 7 : firstFloor;
  const to = worldHeight * (entry.item.value / maximum) + 7;
  const elevation = from + (to - from) * ease(current ? (move - 0.14) / 0.86 : move);
  // Reserve only the footer and the scaled winner label in the wide shot.
  const overviewFloor = climb ? ((data.channelName || data.channelLogo) ? 64 : 76) : 39;
  const overviewHeight = climb ? overviewFloor + (longLabels ? 43 : 50) - fit * 48 : 55;
  const floor = (climb ? elevation : 51) * close + wide * overviewFloor;
  const verticalScale = (climb ? worldHeight : scale) * close + overviewHeight * wide;
  const remainingRise = to - elevation;
  const readout = climb ? ease((remainingRise - 8) / 12) * ease(move / 0.3) : 0;
  const start = outroStart(data);
  const fade = data.subscribeAnimation !== "none" ? ease((frame - start + rankingFadeFrames) / rankingFadeFrames) : 0;
  // Project the three faces separately for the climb. Chromium clips 3D
  // layers crossing the viewport edge during long tracking shots.
  const front = `translate(${13 * sy}cqw,${-13 * sp * cy}cqw) matrix(${cy},${sp * sy},0,${cp},0,0)`;
  const side = `translate(${13 * cy}cqw,${13 * sp * sy}cqw) matrix(${-sy},${sp * cy},0,${cp},0,0)`;
  const topFace = `matrix(${cy},${sp * sy},${sy},${-sp * cy},0,0)`;
  const grid = "linear-gradient(#76869a35 .18cqw, transparent .18cqw)";
  return <div style={{ containerType: "inline-size", width: "100%", height: "100%", position: "relative", overflow: "hidden",
    background: "linear-gradient(#faf9f5 42%, #e4e8ec)", fontFamily: '"Clip Inter", sans-serif', color: "#142137", lineHeight: 1 }}>
    {frame < offset ? <OpeningQuestion data={data} frame={frame} /> : fade < 1 && <div style={{ position: "absolute", inset: 0, opacity: 1 - fade }}>
      {/* Orthographic projection keeps equal heights aligned across the 3D scene. */}
      {reveal > 0 && <div style={{ position: "absolute", inset: "0", opacity: reveal }}>
        <div style={{ ...space, left: "50%", top: "50%", transform: climb ? undefined : `rotateX(${pitch}deg) rotateY(${yaw}deg)` }}>
          <div style={{ position: "absolute", width: "600cqw", height: "340cqw", left: "-300cqw", top: floor - 170 + "cqw",
            transform: climb ? "scaleY(.16)" : "rotateX(90deg)", backgroundImage: grid + ", " + grid.replace("(", "(90deg, "),
            backgroundPosition: -travel + "cqw 0", backgroundSize: "23cqw 23cqw", maskImage: "linear-gradient(transparent 25%, black 50%)" }} />
          {items.map((item, index) => {
            if (!climb && (index > current || (wide === 0 && index < current - 2))) return null;
            const exit = climb ? 0 : close * ease(camera - index - 1);
            const x = (index * 46 - exit * 24) * zoom - travel;
            const growth = index === current ? growthProgress : 1;
            // Retain a common vertical scale so the comparison fills the portrait frame.
            const height = climb ? verticalScale * (item.value / maximum) / zoom
              : verticalScale * (item.value / axisMax) * growth / zoom;
            const rank = items.length - items.findLastIndex(other => other.value === item.value);
            const active = index === current;
            const masked = active && hidden;
            const medal = index <= current ? medals[rank - 1] : undefined;
            const focus = climb ? wide + close * (1 - ease(Math.abs(index - camera))) : 1;
            const face = medal?.front ?? (active ? "linear-gradient(#2358ed, #1745ce)" : "linear-gradient(#435470, #2a3854)");
            return <div key={index} style={{ ...space, transform: climb ? `translate(${x * cy}cqw,${floor * cp}cqw) scale(${zoom})` : `translate3d(${x}cqw,${floor + x * baselineSlope}cqw,0) scale3d(${zoom},${zoom},${zoom})` }}>
              <div style={{ position: "absolute", width: "44cqw", height: "33cqw", left: "-28cqw", top: "-16.5cqw",
                background: "radial-gradient(ellipse, #14223f65, transparent 71%)", transform: climb ? "scaleY(.16)" : "rotateX(90deg)" }} />
              <div style={{ ...space, bottom: 0, left: "-13cqw", width: "26cqw", height: height + "cqw" }}>
                <div style={{ position: "absolute", inset: 0, background: face, transformOrigin: climb ? "bottom center" : undefined, transform: climb ? front : "translateZ(13cqw)", overflow: "hidden" }}>
                  {climb && <div style={{ position: "absolute", inset: 0, opacity: close,
                    background: "repeating-linear-gradient(to top, #ffffff24 0 .16cqw, transparent .16cqw 8cqw)" }} />}
                  <div style={{ position: "relative", fontFamily: condensed, fontWeight: 800, color: medal?.ink ?? "#fff", fontSize: "10cqw", textAlign: "center", paddingTop: "3cqw", opacity: height >= 16 ? focus * (1 - readout) : 0 }}>#{rank}</div>
                </div>
                <div style={{ position: "absolute", inset: 0, background: medal?.side ?? (active ? "#1236a6" : "#1a273f"), transformOrigin: climb ? "bottom center" : undefined, transform: climb ? side : "rotateY(90deg) translateZ(13cqw)" }} />
                <div style={{ position: "absolute", width: "100%", height: "26cqw", top: (climb ? height * (1 - cp) - 13 : -13) + "cqw", background: medal?.top ?? (active ? "#719aff" : "#91a1bb"), transform: climb ? topFace : "rotateX(90deg)" }} />
              </div>
              {index <= current && <div style={{ position: "absolute", opacity: focus * (1 - readout), width: "40cqw", paddingTop: "11cqw", left: "-20cqw", bottom: height * (climb ? cp : 1) + 7 + "cqw", textAlign: "center", transformOrigin: "bottom center",
                transform: climb ? undefined : `rotateY(${-yaw}deg) rotateX(${-pitch}deg)` }}>
                {rank === 1 && <WinnerCrown seconds={(frame - timeline[index].end) / statsFps} />}
                {active && entry.suspense && <GoldBurst age={frame - entry.end} />}
                <div style={{ width: "15cqw", height: "15cqw", borderRadius: "50%", border: ".65cqw solid white", boxSizing: "border-box", margin: "0 auto 1.6cqw", overflow: "hidden", display: "grid", placeItems: "center", fontSize: "7cqw", fontWeight: 800, background: "#ced9ec", boxShadow: "0 .6cqw 1.6cqw #1a273f22" }}>
                  {masked ? "?" : item.image ? picture(item.image) : Array.from(item.name)[0]}
                </div>
                <div style={{ fontSize: item.name.length > 14 ? "3.4cqw" : "4.2cqw", overflowWrap: "anywhere", fontWeight: 650, lineHeight: 1.1, letterSpacing: "-.13cqw" }}>{height < 16 ? "#" + rank + " · " : ""}{masked ? "???" : item.name}</div>
                <div style={{ fontFamily: condensed, fontWeight: 800, fontSize: "8.8cqw", color: active ? "#1745ce" : "#273752", fontVariantNumeric: "tabular-nums" }}>{number.format(item.value * growth)}</div>
              </div>}
            </div>;
          })}
        </div>
      </div>}
      {climb && <div style={{ position: "absolute", inset: 0, opacity: close,
        background: "linear-gradient(#faf9f5 22%, transparent 32%)" }} />}
      {climb && (data.channelName || data.channelLogo || data.liveComparisons) && <div style={{ position: "absolute", inset: 0,
        opacity: close * ((data.channelName || data.channelLogo) ? 1 : ease(camera)), background: "linear-gradient(transparent 76%, #0a142b99 92%, #0a142bb3)" }} />}
      {readout > 0 && <div style={{ position: "absolute", top: "28%", width: "100%", textAlign: "center", opacity: readout }}>
        <span style={{ display: "inline-block", padding: "1.4cqw 3cqw", borderRadius: "1cqw", background: "#142137", color: "white",
          fontFamily: condensed, fontWeight: 800, fontSize: "7cqw", fontVariantNumeric: "tabular-nums" }}>
          {number.format(entry.item.value * growthProgress)}
        </span>
      </div>}
      {showGain && close > 0 && <div style={{ position: "absolute", top: climb ? ((data.channelName || data.channelLogo) ? "84%" : "90%") : "82%", left: "5%", width: "90%", textAlign: "center",
        color: climb ? "#fff" : undefined, textShadow: climb ? "0 .3cqw 1cqw #06122e" : undefined,
        fontSize: "3.7cqw", fontWeight: 650, opacity: gainOpacity * close, transform: `translateY(${2 * (1 - gainOpacity)}cqw)` }}>
        <span style={{ color: climb ? "#ffe292" : "#1745ce", fontWeight: 800, fontSize: "4.5cqw" }}>{comparisonLabel(items[current].value, previousValue)}</span>
        {" "}vs {items[current - 1].name}
      </div>}
      {factOpacity > 0 && <div style={{ position: "absolute", top: "8cqw", left: "7cqw", width: "86cqw",
        opacity: factOpacity, transform: `translateY(${(1 - factOpacity) * 3}cqw)`, overflowWrap: "anywhere" }}>
        <div style={{ fontSize: "3.1cqw", fontWeight: 750, color: "#1745ce", textTransform: "uppercase", letterSpacing: ".13cqw" }}>
          {entry.item.name} · Did you know?
        </div>
        <div style={{ fontSize: entry.fact.length > 65 ? "4.2cqw" : "5.1cqw", fontWeight: 700, lineHeight: 1.12, marginTop: "2cqw" }}>{entry.fact}</div>
      </div>}
      <div style={{ position: "absolute", opacity: 1 - factOpacity, top: 9 + centered * (800 / 9 - 9) + "cqw", left: "7cqw", width: "86cqw",
        transform: `translateY(${-50 * centered}%) scale(${1 + 0.08 * centered})` }}>
        <div style={{ ...alignment, display: "flex", alignItems: "center", gap: "2cqw", color: "#1745ce", fontWeight: 750, fontSize: "3cqw", letterSpacing: ".3cqw", textTransform: "uppercase" }}>
          <span style={{ background: "currentColor", width: "5cqw", height: ".8cqw" }} />{data.unit}
        </div>
        <div style={{ fontWeight: 800, marginTop: "2.3cqw", fontSize: data.title.length > 32 ? "5.5cqw" : "8cqw", lineHeight: 1.03, letterSpacing: "-.38cqw", overflowWrap: "anywhere" }}>
          {titleLines(data.title).map((line, i) => <div key={i} style={alignment}>{line}</div>)}
        </div>
      </div>
    </div>}
    <Ending picture={picture} data={data} frame={frame} climb={climb} close={close} reveal={reveal} />
  </div>;
}

function Ending({ data, frame, picture, climb = false, close = 0, reveal = 1 }: {
  data: StudioData; picture: FrameProps["picture"]; frame: number; climb?: boolean; close?: number; reveal?: number;
}) {
  const start = outroStart(data);
  const progress = (frame - start) / Math.max(1, statsFrames(data) - start);
  const lift = data.subscribeAnimation !== "none" ? ease((frame - start + 4) / 12) : 0;
  const branded = data.channelLogo || data.channelName;
  const logoSize = 5.4 + 7 * lift + "cqw";
  const motion = subscribeMotion(Math.min(0.9, Math.max(0, (progress - 0.14) / 0.86)));
  return <>
    {branded && <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 1.3 + lift + "cqw", position: "absolute", opacity: reveal, bottom: (data.channelLogo ? 10 : 12) + 78 * lift - (climb ? 3 * close : 0) + "cqw", left: "6%", width: "88%",
      textAlign: "center", overflowWrap: "anywhere", letterSpacing: "-0.04em", lineHeight: 1.12,
      fontWeight: 700, fontSize: 3.6 + 3.2 * lift + "cqw", textShadow: climb ? `0 .25cqw .8cqw rgb(6 18 46 / ${close})` : undefined, color: climb ? `color-mix(in srgb, white ${close * 100}%, #142137)` : "map" in data && frame < start ? "#fff" : "years" in data && frame < start ? racePalette(data).ink : "#142137" }}>
      {data.channelLogo && <div style={{ width: logoSize, height: logoSize, flexShrink: 0, borderRadius: "50%", overflow: "hidden",
        boxShadow: "0 0 0 .18cqw #ffffff70", lineHeight: 0 }}>{picture(data.channelLogo)}</div>}
      {data.channelName && <span style={{ minWidth: 0 }}>{data.channelName}</span>}
    </div>}
    {data.subscribeAnimation !== "none" && frame >= start && (
      <div style={{ position: "absolute", top: branded ? "94cqw" : "79cqw", left: "6cqw", width: "88cqw", height: "19cqw",
        borderRadius: "4cqw", background: data.subscribeAnimation === "buttons" ? "transparent" : "#101816", opacity: motion.opacity,
        transform: `translateY(${motion.lift / 10.8}cqw) scale(${motion.scale})` }}>
        {data.subscribeAnimation === "buttons"
          ? <EndButtons progress={progress} />
          : <SubscribeArtwork standalone style={data.subscribeAnimation} handle={data.channelName} color="#99E8C7" tapped={motion.tapped} />}
      </div>
    )}
  </>;
}

function EndButtons({ progress }: { progress: number }) {
  const [subscribeAt, followAt] = buttonPresses;
  const enter = ease((progress - (subscribeAt - 0.2)) / 0.2);
  const slide = ease((progress - (followAt - 0.23)) / 0.23);
  const exit = ease((progress - 0.81) / 0.16);
  const x = 340 + 448 * slide + 70 * (1 - enter + exit);
  const y = 99 + 115 * (1 - enter + exit) + 42 * Math.sin(Math.PI * slide);
  return <svg viewBox="0 0 920 180" width="100%" height="100%" style={{ overflow: "visible" }} aria-hidden>
    {buttonPresses.map((at, index) => {
      const elapsed = progress - at;
      const pressed = elapsed >= 0;
      const scale = 1 - 0.075 * Math.sin(Math.PI * ease(elapsed / 0.085));
      const center = 236 + index * 448;
      const ripple = ease(elapsed / 0.13);
      return <g key={at} transform={`translate(${center} 90) scale(${scale})`}>
        <rect x="-211" y="-65" width="422" height="130" rx="32"
          fill={index ? "#000" : pressed ? "#DC1717" : "#fff"} stroke={index || pressed ? "none" : "#cbd1da"} strokeWidth="3" />
        <text textAnchor="middle" y="13" fontSize="36" fontWeight="800" fill={index || pressed ? "white" : "#15191f"}>
          {index ? (pressed ? "FOLLOWING" : "+ FOLLOW") : (pressed ? "SUBSCRIBED" : "SUBSCRIBE")}
        </text>
        {pressed && <circle cx="104" cy="9" r={12 + ripple * 58} fill="none" stroke="white" strokeWidth="5" opacity={0.85 * (1 - ripple)} />}
      </g>;
    })}
    <g transform={`translate(${x} ${y}) rotate(-12) scale(1.25)`} opacity={ease(enter * 3) * (1 - exit)}>
      <path d="M-10 52V10a10 10 0 0 1 20 0v28a10 10 0 0 1 19 3v4a10 10 0 0 1 19 4v4a10 10 0 0 1 19 5v20q0 13-11 29H4l-34-42q-7-12 4-16 6-2 16 9Z"
        fill="white" stroke="#101318" strokeWidth="5" strokeLinejoin="round" />
      <path d="M10 38v14m19-7v11m19-3v8" stroke="#101318" strokeWidth="4" strokeLinecap="round" />
    </g>
  </svg>;
}
