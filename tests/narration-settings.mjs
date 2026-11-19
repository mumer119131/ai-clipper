import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readdirSync,mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(import.meta.url);
const jitiDir=readdirSync(path.join(root,'node_modules/.pnpm')).find(x=>x.startsWith('jiti@'));
const {createJiti}=require(path.join(root,'node_modules/.pnpm',jitiDir,'node_modules/jiti/lib/jiti.cjs'));
const scratch=mkdtempSync(path.join(tmpdir(),'clipper-voices-test-'));
try{
 writeFileSync(path.join(scratch,'kokoro.mjs'),`export class KokoroTTS {static async from_pretrained(){return {generate:async (text,options)=>{globalThis.__narrationCall={text,options};return {audio:new Float32Array(24000),sampling_rate:24000,save:async()=>{}};}};}}`);
 const jiti=createJiti(import.meta.url,{alias:{'@':path.join(root,'src'),'kokoro-js':path.join(scratch,'kokoro.mjs')}});
 const {NARRATION_VOICES}=await jiti.import(path.join(root,'src/lib/narration-voices.ts'));
 const {parseSettings,pickRenderStyle,effectiveClipSettings,renderStyleOverrides,DEFAULT_SETTINGS}=await jiti.import(path.join(root,'src/lib/generation-settings.ts'));
 const {DEFAULT_SPLIT_SCREEN}=await jiti.import(path.join(root,'src/lib/split-screen.ts'));
 const {validateAutopilot,DEFAULT_AUTOPILOT}=await jiti.import(path.join(root,'src/lib/autopilot.ts'));
 const {synthesizeNarration}=await jiti.import(path.join(root,'src/lib/pipeline/narration.ts'));
 assert.equal(parseSettings('{}').narrationVoice,'af_heart');assert.equal(parseSettings('{"narrationVoice":"unknown"}').narrationVoice,'af_heart');
 const preset=parseSettings(JSON.stringify({...DEFAULT_SETTINGS,opening:'cold-open-narration',narrationVoice:'am_michael',splitScreen:DEFAULT_SPLIT_SCREEN}));
 assert.equal(preset.narrationVoice,'am_michael');assert.deepEqual(preset.splitScreen,DEFAULT_SPLIT_SCREEN);
 const saved=parseSettings(JSON.stringify(preset));assert.equal(pickRenderStyle(saved).narrationVoice,'am_michael');assert(saved.splitScreen);
 const override=renderStyleOverrides(preset,{...pickRenderStyle(preset),narrationVoice:'bf_emma'});
 assert.equal(effectiveClipSettings(preset,override).narrationVoice,'bf_emma');assert.equal(effectiveClipSettings(preset,null).narrationVoice,'am_michael');
 const auto=validateAutopilot({...DEFAULT_AUTOPILOT,settings:{...preset,clipCount:3}});assert(auto.ok);assert.equal(auto.preset.settings.narrationVoice,'am_michael');assert(auto.preset.settings.splitScreen);
 await synthesizeNarration('The game changed in a second.',path.join(scratch,'ignored.wav'),'bm_george');
 assert.equal(globalThis.__narrationCall.options.voice,'bm_george');
 await synthesizeNarration('Default voice.',path.join(scratch,'ignored.wav'));assert.equal(globalThis.__narrationCall.options.voice,'af_heart');
 const hashes=new Set();
 for(const [voice] of NARRATION_VOICES){
  const file=path.join(root,'public/narration-voices',voice+'.mp3');
  const metadata=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name','-of','json',file],{encoding:'utf8'}));
  assert.equal(metadata.streams[0].codec_name,'mp3');assert(Number(metadata.format.duration)>1);assert(Number(metadata.format.duration)<15);
  hashes.add(createHash('sha256').update(readFileSync(file)).digest('hex'));
 }
 assert.equal(hashes.size,NARRATION_VOICES.length);
 console.log(`PASS: ${NARRATION_VOICES.length} unique playable voice samples, selected/default voice delivery to Kokoro, preset persistence, clip overrides, and Autopilot voice/split settings.`);
}finally{rmSync(scratch,{recursive:true,force:true});}
