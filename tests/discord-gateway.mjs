// Outbound Gateway lifecycle test. Fake WebSocket/DB/REST; no Discord connection.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),scratch=mkdtempSync(path.join(tmpdir(),'discord-gateway-'));
const require=createRequire(import.meta.url),jitiDir=readdirSync(path.join(root,'node_modules/.pnpm')).find(x=>x.startsWith('jiti@'));
const {createJiti}=require(path.join(root,'node_modules/.pnpm',jitiDir,'node_modules/jiti/lib/jiti.cjs'));
const events=[];globalThis.gatewayTest={events,revision:1,enabled:true,instances:[],failNextIdentify:true,holdNextReady:true};
const originalSetTimeout=globalThis.setTimeout;
globalThis.setTimeout=(fn,ms,...args)=>originalSetTimeout(fn,ms===30_000?120:ms,...args);
writeFileSync(path.join(scratch,'server.mjs'),'export {};');
writeFileSync(path.join(scratch,'db.mjs'),`export const db={discordSettings:{findUnique:async()=>({token:'encrypted-test',applicationId:'123',guildId:'456',allowedUsers:'[]',enabled:globalThis.gatewayTest.enabled,revision:globalThis.gatewayTest.revision}),updateMany:async({data})=>{globalThis.gatewayTest.events.push({status:data.status,error:data.error});return {count:1}}},reuploadJob:{findMany:async()=>[]}};`);
writeFileSync(path.join(scratch,'crypto.mjs'),`export function decrypt(){return 'mock-token'}`);
writeFileSync(path.join(scratch,'api.mjs'),`export async function registerDiscordCommand(){globalThis.gatewayTest.events.push({registered:true})};export async function discordRequest(){return {}}`);
writeFileSync(path.join(scratch,'service.mjs'),`export async function enqueueReupload(){throw Error('unexpected submission')};export function outcome(){return {}}`);
writeFileSync(path.join(scratch,'ws.mjs'),`import {EventEmitter} from 'node:events';export default class WS extends EventEmitter {static OPEN=1;readyState=1;constructor(url){super();this.url=url;globalThis.gatewayTest.instances.push(this);setTimeout(()=>this.packet({op:10,d:{heartbeat_interval:1000}}),5)}packet(d){this.emit('message',Buffer.from(JSON.stringify(d)))}send(raw){const d=JSON.parse(raw);globalThis.gatewayTest.events.push(d);if(d.op===2&&globalThis.gatewayTest.failNextIdentify){globalThis.gatewayTest.failNextIdentify=false;throw Error('optional addon mask failure')}if(d.op===2&&globalThis.gatewayTest.holdNextReady){globalThis.gatewayTest.holdNextReady=false;return}if(d.op===2)setTimeout(()=>this.packet({op:0,t:'READY',s:42,d:{session_id:'session-one',resume_gateway_url:'wss://gateway.discord.gg'}}),5);if(d.op===6)setTimeout(()=>this.packet({op:0,t:'RESUMED',s:43,d:{}}),5);if(d.op===1)setTimeout(()=>this.packet({op:11}),1)}terminate(){this.readyState=3;this.emit('close',1006)}fatal(){this.readyState=3;this.emit('close',4004)}}`);
const jiti=createJiti(import.meta.url,{alias:{'@':path.join(root,'src'),'server-only':path.join(scratch,'server.mjs'),'@/lib/db':path.join(scratch,'db.mjs'),'@/lib/crypto':path.join(scratch,'crypto.mjs'),'@/lib/reuploader/discord-api':path.join(scratch,'api.mjs'),'@/lib/reuploader/service':path.join(scratch,'service.mjs'),'ws':path.join(scratch,'ws.mjs')}});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=15000)=>{const deadline=Date.now()+ms;while(!fn()){if(Date.now()>deadline)throw Error(`Gateway condition timed out: ${JSON.stringify(events)}`);await sleep(30)}};
try {
 const {startDiscordBot}=await jiti.import(path.join(root,'src/lib/reuploader/discord.ts'));startDiscordBot();startDiscordBot();
 await until(()=>events.some(e=>e.status==='connected'));assert.equal(globalThis.gatewayTest.instances.filter(w=>w.readyState===1).length,1,'single active Gateway per process');assert(events.some(e=>e.status==='reconnecting'&&e.error?.includes('could not be processed')),'failed Identify must reconnect visibly');assert(events.some(e=>e.status==='reconnecting'&&e.error?.includes('did not complete')),'a stalled login must time out and reconnect');
 const identify=events.find(e=>e.op===2);assert.equal(identify.d.intents,1);assert.equal(identify.d.token,'mock-token');
 await until(()=>events.some(e=>e.op===1));assert.equal(events.find(e=>e.op===1).d,42);
 globalThis.gatewayTest.instances.at(-1).packet({op:7});await until(()=>events.some(e=>e.op===6));const resume=events.find(e=>e.op===6);assert.equal(resume.d.session_id,'session-one');assert.equal(resume.d.seq,42);
 await until(()=>events.filter(e=>e.status==='connected').length===2);
 // Invalid authentication halts retries, while saving configuration explicitly unlocks it.
 globalThis.gatewayTest.instances.at(-1).fatal();await until(()=>events.some(e=>e.status==='error'));const before=globalThis.gatewayTest.instances.length;await sleep(3500);assert.equal(globalThis.gatewayTest.instances.length,before);
 const identified=events.filter(e=>e.op===2).length,registered=events.filter(e=>e.registered).length;globalThis.gatewayTest.revision++;await until(()=>globalThis.gatewayTest.instances.length>before);await until(()=>events.filter(e=>e.op===2).length===identified+1);assert.equal(events.filter(e=>e.registered).length,registered+1,'a fresh configuration re-registers and identifies');
 globalThis.gatewayTest.enabled=false;await sleep(3200);assert.equal(globalThis.gatewayTest.instances.at(-1).readyState,3,'disabling closes the socket');
 console.log('PASS: single active Gateway, visible Identify failure recovery, stalled-login deadline, minimal intents, heartbeat ACK, reconnect/resume with sequence, fatal-auth backoff, explicit configuration retry, and disable cleanup.');
 rmSync(scratch,{recursive:true,force:true});process.exit(0);
} catch(error){console.error(error);rmSync(scratch,{recursive:true,force:true});process.exit(1)}
