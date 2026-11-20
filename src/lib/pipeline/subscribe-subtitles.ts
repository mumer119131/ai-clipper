import type { ClipProps } from "../../../remotion/props";
import { subscribeWindow, subscribeTop } from "../subscribe-animation";
type Options=Pick<ClipProps,"durationSec"|"subscribeAnimation"|"subscribeDuration"|"subscribeHandle"|"subscribeColor"|"hook"|"titlePosition">;
function stamp(t:number) {const ticks=Math.round(t*100);return `${Math.floor(ticks/360000)}:${String(Math.floor(ticks/6000)%60).padStart(2,"0")}:${((ticks%6000)/100).toFixed(2).padStart(5,"0")}`;}
function color(hex:string) {return hex.slice(5,7)+hex.slice(3,5)+hex.slice(1,3);}
function safe(value:string) {return value.replace(/[\r\n]/g," ").replaceAll("\\","＼").replaceAll("{","｛").replaceAll("}","｝");}
function rounded(w:number,h:number,r:number) {return `m ${r} 0 l ${w-r} 0 b ${w} 0 ${w} 0 ${w} ${r} l ${w} ${h-r} b ${w} ${h} ${w} ${h} ${w-r} ${h} l ${r} ${h} b 0 ${h} 0 ${h} 0 ${h-r} l 0 ${r} b 0 0 0 0 ${r} 0`;}
/** ASS vector/text animations keep subscribe overlays on the fast FFmpeg renderer. */
export function subscribeSubtitleCues(opts:Options,introSeconds:number):string[] {
  const style=opts.subscribeAnimation??"none";
  const window=subscribeWindow(opts.durationSec,opts.subscribeDuration);
  if(style==="none"||window.duration<=0)return [];
  const start=introSeconds+window.start,end=start+window.duration;
  const offsetY=subscribeTop(opts.titlePosition,Boolean(opts.hook))-1460;
  const accent=color(opts.subscribeColor??"#99E8C7");
  const handle=safe(opts.subscribeHandle?.trim()||"MORE MOMENTS LIKE THIS");
  const cues:string[]=[];
  const cue=(from:number,to:number,tags:string,value:string)=>{if(to>from)cues.push(`Dialogue: 10,${stamp(from)},${stamp(to)},Subscribe,,0,0,0,,{${tags}}${value}`);};
  const motion=(x:number,y:number)=>`\\move(${x},${y+45},${x},${y},0,300)\\fad(200,160)`;
  const draw=(x:number,y:number,path:string,fill:string,extra="")=>cue(start,end,`\\an7${motion(x,y+offsetY)}\\p1\\bord0\\shad0\\1c&H${fill}&${extra}`,path);
  const label=(x:number,y:number,value:string,size:number,fill="FFFFFF",alignment=4)=>cue(start,end,`\\an${alignment}${motion(x,y+offsetY)}\\fs${size}\\b1\\bord0\\shad0\\1c&H${fill}&`,value);
  if(style==="pill") {
    draw(108,1484,rounded(864,132,40),"161810",`\\bord2\\3c&H${accent}&`);
    draw(151,1517,rounded(66,66,33),accent);
    draw(175,1534,"m 0 0 l 25 16 l 0 32 l 0 0","161810");
    label(246,1531,"SUBSCRIBE + FOLLOW",37);label(247,1570,handle,22,"CCD2C6");
  } else if(style==="buttons") {
    draw(108,1480,rounded(414,112,28),"F2F4F0");draw(558,1480,rounded(414,112,28),accent);
    const tap=start+window.duration*.52;
    for(const[x,before,after]of[[315,"SUBSCRIBE","SUBSCRIBED"],[765,"+ FOLLOW","FOLLOWING"]] as const){
      cue(start,tap,`\\an5${motion(x,1536+offsetY)}\\fs31\\b1\\bord0\\shad0\\1c&H161810&`,before);
      cue(tap,end,`\\an5\\pos(${x},${1536+offsetY})\\fad(0,160)\\fs31\\b1\\bord0\\shad0\\1c&H161810&`,after);
    }
    label(540,1621,handle,22,"FFFFFF",5);
  } else {
    label(540,1524,"SUBSCRIBE + FOLLOW",40,"FFFFFF",5);
    cue(start,end,`\\an7\\pos(330,${1561+offsetY})\\p1\\bord0\\shad0\\fad(200,160)\\1c&H${accent}&\\fscx0\\t(0,700,\\fscx100)`,rounded(420,5,2));
    label(540,1600,handle,22,"DBE0D6",5);
  }
  return cues;
}
