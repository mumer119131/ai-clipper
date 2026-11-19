import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readdirSync} from 'node:fs';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(import.meta.url);
const jitiDir=readdirSync(path.join(root,'node_modules/.pnpm')).find(name=>name.startsWith('jiti@'));
const {createJiti}=require(path.join(root,'node_modules/.pnpm',jitiDir,'node_modules/jiti/lib/jiti.cjs'));
const jiti=createJiti(import.meta.url,{alias:{'@':path.join(root,'src')}});
const {parseSettings,pickRenderStyle,renderStyleOverrides,effectiveClipSettings,resolveTitlePlacement}=await jiti.import(path.join(root,'src/lib/generation-settings.ts'));
const {DEFAULT_SPLIT_SCREEN}=await jiti.import(path.join(root,'src/lib/split-screen.ts'));
const {defaultClipProps}=await jiti.import(path.join(root,'remotion/props.ts'));
const {renderSubtitles}=await jiti.import(path.join(root,'src/lib/pipeline/render-subtitles.ts'));
const {validateAutopilot,DEFAULT_AUTOPILOT}=await jiti.import(path.join(root,'src/lib/autopilot.ts'));
for(const gameplayOnTop of [false,true]) {
 const splitScreen={...DEFAULT_SPLIT_SCREEN,gameplayOnTop};
 const settings=parseSettings(JSON.stringify({titlePosition:'seam',splitScreen,clipCount:3}));
 assert.equal(settings.titlePosition,'seam');
 assert.equal(pickRenderStyle(parseSettings(JSON.stringify(settings))).titlePosition,'seam');
 const base=parseSettings('{}');
 const override=renderStyleOverrides(base,pickRenderStyle(settings));
 assert.equal(effectiveClipSettings(base,override).titlePosition,'seam');
 const auto=validateAutopilot({...DEFAULT_AUTOPILOT,settings});
 assert(auto.ok);assert.equal(auto.preset.settings.titlePosition,'seam');
 const placement=resolveTitlePlacement(settings.titlePosition,settings.splitScreen);
 assert.equal(Math.round(1920*placement.percent/100),gameplayOnTop?1280:640);
 assert.equal(placement.offset,-50);assert.equal(placement.an,5);
 const subtitles=renderSubtitles({...defaultClipProps,hook:'A long title that may wrap over multiple lines',titlePosition:'seam',splitScreen});
 const hook=subtitles.split('\n').find(line=>line.startsWith('Dialogue:')&&line.includes(',Hook,'));
 assert(hook.includes(`\\an5\\pos(540,${gameplayOnTop?1280:640})`));
}
assert.deepEqual(resolveTitlePlacement('seam',null),{percent:50,offset:-50,an:5});
assert.equal(parseSettings('{"titlePosition":"invalid"}').titlePosition,'top');
for(const [position,y,anchor] of [['top',230,8],['middle',960,5],['bottom',1709,2]]) {
 const ass=renderSubtitles({...defaultClipProps,titlePosition:position,splitScreen:DEFAULT_SPLIT_SCREEN});
 assert(ass.includes(`\\an${anchor}\\pos(540,${y})`),`Preserve ${position} placement`);
}
console.log('PASS: seam follows both panel orders, centered anchors, preset/clip/Autopilot persistence, non-split fallback, and existing title positions.');
