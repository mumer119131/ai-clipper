import React from "react";
import { battlePlan } from "../src/lib/battle";
import type { Battle } from "../src/lib/stats";

const ink = "#101e36";
const colors = ["#2454e4", "#e9501a"];
const compact = new Intl.NumberFormat("en-US", {notation: "compact", maximumSignificantDigits: 4});
const clamp = (v: number) => Math.max(0, Math.min(v, 1));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;
const display = '"Clip Barlow Condensed", sans-serif';
const centered: React.CSSProperties = { position: "absolute", left: "6%", width: "88%", textAlign: "center" };
const small: React.CSSProperties = { fontSize: "3.25cqw", fontWeight: 800, letterSpacing: ".38cqw", textTransform: "uppercase" };
const sheet: React.CSSProperties = { position: "absolute", inset: 0, overflow: "hidden", color: ink, background: "linear-gradient(165deg,#fdfcf7 40%,#e6ecf4)", fontWeight: 800 };

export function BattleFrame({ data, frame, picture }: {
  data: Battle; frame: number; picture: (src: string) => React.ReactNode;
}) {
  const plan = battlePlan(data);
  const intro = frame < plan.intro;
  const final = data.finalResult && frame >= plan.final;
  const age = final ? frame - plan.final : frame;
  const leader = final ? plan.winner : null;
  const title = <div style={{...centered, top: "8cqw", fontSize: data.title.length > 30 ? "4.6cqw" : "5.8cqw",
    letterSpacing: "-.23cqw", lineHeight: 1.04, overflowWrap: "anywhere"}}>{data.title}</div>;
  function badge(i: number, size: number, active = false) {
    const item = data.items[i];
    return <div style={{width: size + "cqw", height: size + "cqw", borderRadius: "50%", margin: "auto", display: "grid",
      placeItems: "center", background: colors[i], color: "white", overflow: "hidden", fontSize: size * .5 + "cqw",
      boxShadow: `0 0 0 .8cqw white, 0 0 0 ${active ? 1.9 : 1.2}cqw ${active ? "#efa91c" : colors[i]}, 0 2cqw 4cqw #14213725`}}>
      {data.showImages && item.image ? picture(item.image) : Array.from(item.name)[0]}
    </div>;
  }
  function name(i: number, width: number) {
    const value = data.items[i].name;
    return <div style={{marginTop:"3.5cqw", fontSize: Math.min(width*.18, Math.max(3.4, width*1.6/value.length)) + "cqw",
      letterSpacing:"-.18cqw", overflowWrap:"anywhere", lineHeight:1.05}}>{value}</div>;
  }
  if (intro || final) {
    const celebrate = final && data.celebration && leader !== null;
    const pop = ease(age / 14);
    return <div style={sheet}>
      {[0,1].map(i => <div key={i} style={{position:"absolute", top:"-20%", left: i ? "50%" : "-25%", width:"75%", height:"140%",
        transform:"skew(-14deg)", background: colors[i], opacity: leader === i ? .13 : .055}}/>)}
      {title}
      <div style={{...centered, ...small, top:"37cqw", color:"#485975"}}>{intro ? plan.rounds.length + (plan.rounds.length === 1 ? " round" : " rounds") : leader === null ? "Final score" : "Battle winner"}</div>
      {celebrate && Array.from({length: 42}, (_,i) => {
        const t = (age - i%9)/60;
        return <div key={i} style={{position:"absolute", background:[colors[leader],"#ffb628",ink][i%3], width:"1.4cqw", height:"2.8cqw",
          left:(i%2 ? 100 : 0) + (i%2 ? -1 : 1)*(15 + i*17%80)*t + "cqw", top:105 - (160 + i*53%140)*t + 195*t*t + "cqw",
          transform:`rotate(${i*21+430*t}deg)`, opacity:t < 0 ? 0 : clamp(1.3-t)}}/>;
      })}
      {leader === null ? <>
        {data.items.map((_,i) => <div key={i} style={{position:"absolute", top:"57cqw", width:"40cqw", left:i ? "57%" : "3%", textAlign:"center",
          transform:`translateX(${(i ? 1 : -1)*50*(1-pop)}cqw)`}}>
          {badge(i,28)}{name(i,40)}
        </div>)}
        <div style={{...centered, top:"65cqw", fontFamily:display, fontStyle:"italic", fontSize:"12cqw", transform:`scale(${ease((age-8)/8)})`}}>VS</div>
      </> : <div style={{...centered,top:"52cqw", transform:`scale(${.75+.25*pop})`,opacity:pop}}>
        {badge(leader,36,celebrate)}{name(leader,65)}
      </div>}
      <div style={{...centered, top:"117cqw", fontFamily:display, fontWeight:800, fontSize: intro ? "8cqw" : "14cqw", opacity:ease((age-8)/10)}}>
        {intro ? "WHO WINS?" : leader === null ? "DRAW" : "VICTORY"}
      </div>
      {final && <div style={{...centered, top:"135cqw", fontSize:"5cqw", overflowWrap:"anywhere", opacity:pop}}>{data.liveScore ?
        <><span style={{color:colors[0]}}>{data.items[0].name} {plan.score[0]}</span> – <span style={{color:colors[1]}}>{plan.score[1]} {data.items[1].name}</span></> : null}</div>}
    </div>;
  }
  const index = Math.min(plan.rounds.length-1, Math.floor((frame-plan.intro)/plan.duration));
  const { start, reveal, before, after, winner, round } = plan.rounds[index];
  const elapsed = frame - start;
  const shown = frame >= reveal;
  const score = shown ? after : before;
  const progress = data.roundSuspense ? ease((frame - reveal) / 10) : ease(elapsed / Math.max(1, reveal-start));
  const enter = ease(elapsed / 10);
  const reward = ease((frame-reveal)/8);
  const exact = round.left !== round.right && compact.format(round.left) === compact.format(round.right);
  const values = [round.left, round.right];
  return <div style={sheet}>
    {title}
    <div style={{...centered,top:"24cqw",display:"flex",gap:".8cqw"}}>
      {plan.rounds.map((_,i) => <div key={i} style={{height:".95cqw", flex:1, borderRadius:"1cqw", background:i<=index ? ink : "#d6deea"}} />)}
    </div>
    <div style={{...centered,...small,top:"29cqw",color:"#53617a"}}>Round {index+1} / {plan.rounds.length}</div>
    <div style={{...centered,top:"36cqw",height:"21cqw",display:"grid",alignContent:"center",justifyItems:"center",
      opacity:enter,transform:`translateY(${(1-enter)*3}cqw)`}}>
      <div style={{fontFamily:display,fontSize:round.label.length > 21 ? "7cqw" : round.label.length > 11 ? "10cqw" : "15cqw",lineHeight:.98,overflowWrap:"anywhere",maxWidth:"100%"}}>{round.label}</div>
      <div style={{fontSize:"3.4cqw",fontWeight:600,color:"#53617a",marginTop:"1.7cqw"}}>{[round.unit,round.lowerWins ? "Lower wins" : "Higher wins"].filter(Boolean).join(" · ")}</div>
    </div>
    {data.items.map((item,i) => {
      const won = shown && winner === i;
      const fraction = values[i]/Math.max(round.left,round.right,Number.MIN_VALUE);
      const waitingWidth = data.roundSuspense ? .52 * (data.animatedBars ? enter : 1) : 0;
      const width = data.animatedBars ? waitingWidth*(1-progress)+fraction*progress : shown ? fraction : waitingWidth;
      const value = data.roundSuspense && !shown ? "?" : exact && shown ? values[i].toLocaleString("en-US",{maximumSignificantDigits:17}) :
        compact.format(values[i] * (data.roundSuspense || !data.animatedBars ? 1 : progress));
      return <div key={i} style={{position:"absolute",left:"7%",width:"86%",top:(63+i*32)+"cqw",display:"flex",alignItems:"center",gap:"4cqw"}}>
        <div style={{transform:`scale(${won ? 1+Math.sin(reward*Math.PI)*.12 : 1})`}}>{badge(i,17,won && data.roundWinners)}</div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:Math.min(5.3,98/item.name.length)+"cqw",letterSpacing:"-.15cqw",overflowWrap:"anywhere"}}>{item.name}</div>
          <div style={{marginTop:".5cqw",fontFamily:display,fontSize:Math.min(11,115/value.length)+"cqw",height:"12cqw",display:"flex",alignItems:"center",color:colors[i]}}>{value}</div>
          {data.showBars && <div style={{marginTop:"1.4cqw",height:"3.2cqw",background:"#d6deea",borderRadius:"1cqw",overflow:"hidden"}}>
            <div style={{height:"100%",width:width*100+"%",background:colors[i]}} />
          </div>}
        </div>
      </div>;
    })}
    {data.roundSuspense && !shown && <div style={{...centered,top:"126cqw",...small,color:"#506180"}}>Who takes the point?
      <div style={{width:"42cqw",height:".75cqw",margin:"2.4cqw auto 0",background:"#d4dae4"}}>
        <div style={{height:"100%",width:100*(1-elapsed/(reveal-start))+"%",background:ink}}/>
      </div>
    </div>}
    {shown && data.roundWinners && <div style={{...centered,top:"126cqw",fontSize:"4.3cqw",color:winner === null ? ink : colors[winner],
      opacity:reward,transform:`translateY(${(1-reward)*2}cqw)`}}>
      {winner === null ? "Tie · No points" : data.items[winner].name + " +1"}
    </div>}
    {data.liveScore && <div style={{...centered,top:"139cqw",display:"flex",alignItems:"center",justifyContent:"center",gap:"3cqw"}}>
      {score.map((points,i) => <div key={i} style={{width:"40cqw",display:"flex",flexDirection:i ? "row-reverse" : "row",alignItems:"center",
        justifyContent:"flex-end",gap:"2cqw",fontSize:"3.6cqw",color:colors[i],textAlign:i ? "left" : "right"}}>
        <span style={{overflowWrap:"anywhere"}}>{data.items[i].name}</span>
        <span style={{fontFamily:display,fontSize:"10cqw",transform:`scale(${winner===i ? 1+.24*Math.sin(reward*Math.PI) : 1})`}}>{points}</span>
      </div>)}
      <div style={{position:"absolute",fontSize:"4cqw"}}>:</div>
    </div>}
  </div>;
}
