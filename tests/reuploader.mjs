// Isolated DB + real FFmpeg fixtures. Discord and publishers never contact live services.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,mkdirSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url)), scratch=mkdtempSync(path.join(tmpdir(),'clipper-reuploader-'));
const require=createRequire(import.meta.url),jitiDir=readdirSync(path.join(root,'node_modules/.pnpm')).find(x=>x.startsWith('jiti@'));
const {createJiti}=require(path.join(root,'node_modules/.pnpm',jitiDir,'node_modules/jiti/lib/jiti.cjs'));
writeFileSync(path.join(scratch,'server.mjs'),'export {};');
writeFileSync(path.join(scratch,'cache.mjs'),'export function revalidatePath() {}');
writeFileSync(path.join(scratch,'headers.mjs'),'export async function cookies(){return {get:()=>undefined}}');
writeFileSync(path.join(scratch,'download.mjs'),`export const STORAGE_DIR=${JSON.stringify(scratch)};export const isRenderedPath=p=>!!p&&/[\\\\/]renders[\\\\/]/.test(p);`);
writeFileSync(path.join(scratch,'media.mjs'),`export async function prepareReupload(id,url,signal,progress){globalThis.reuploadTestCalls++;if(globalThis.reuploadTestDelay)await new Promise(r=>setTimeout(r,100));if(globalThis.reuploadTestFail)throw Error('Download interrupted');progress(1);return {file:${JSON.stringify(path.join(scratch,'renders/fixture.mp4'))},source:'original',title:'Source title',duration:4,width:360,height:640};}`);
process.env.DATABASE_URL=`file:${scratch}/test.db`;process.env.APP_SECRET='isolated-reupload-test';
const jiti=createJiti(import.meta.url,{alias:{'@':path.join(root,'src'),'server-only':path.join(scratch,'server.mjs'),'next/cache':path.join(scratch,'cache.mjs'),'next/headers':path.join(scratch,'headers.mjs'),'@/lib/pipeline/download':path.join(scratch,'download.mjs'),'@/lib/reuploader/media':path.join(scratch,'media.mjs')}});
let db;const originalFetch=globalThis.fetch, originalPath=process.env.PATH;
try {
 const migrations = readdirSync(path.join(root,'prisma/migrations'),{withFileTypes:true}).filter(e=>e.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name));
 for(const e of migrations) {
  if(e.name==='20261120120000_reuploader')execFileSync('sqlite3',[path.join(scratch,'test.db')],{input:`INSERT INTO Video (id,ytId,url,title,duration,updatedAt,creatorChannelId) VALUES ('existing-project','old','https://youtu.be/abcdefghijk','Keep existing project',10,CURRENT_TIMESTAMP,'default'); INSERT INTO Clip (id,videoId,start,end,title,updatedAt) VALUES ('existing-clip','existing-project',0,4,'Keep existing clip',CURRENT_TIMESTAMP);`});
  execFileSync('sqlite3',[path.join(scratch,'test.db')],{input:readFileSync(path.join(root,'prisma/migrations',e.name,'migration.sql'))});
 }
 ({db}=await jiti.import(path.join(root,'src/lib/db.ts')));
 assert.equal((await db.video.findUnique({where:{id:'existing-project'}})).sourceType,'clipper');assert(await db.clip.findUnique({where:{id:'existing-clip'}}),'migration must preserve existing clips');
 const {reuploadSource}=await jiti.import(path.join(root,'src/lib/reuploader/source.ts'));
 for(const bad of ['https://localhost/video','https://127.0.0.1/video','file:///etc/passwd','https://youtube.com.evil.test/watch?v=abcdefghijk','https://user:pass@youtube.com/watch?v=abcdefghijk','https://youtube.com/playlist?list=abc','https://youtube.com/@streamer','https://instagram.com/profile/','https://x.com/home','https://youtu.be/abcdefghijk/../../secrets'])assert.throws(()=>reuploadSource(bad),bad);
 assert.equal(reuploadSource('https://youtu.be/abcdefghijk?si=tracking').url,reuploadSource('https://www.youtube.com/shorts/abcdefghijk').url);
 assert.equal(reuploadSource('https://twitter.com/name/status/12345?s=2').url,'https://x.com/i/web/status/12345');
 assert.equal(reuploadSource('https://instagram.com/reel/abc123/?igsh=tracking').url,'https://www.instagram.com/p/abc123/');
 mkdirSync(path.join(scratch,'renders'));const file=path.join(scratch,'renders/fixture.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=360x640:r=24','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','4','-c:v','libx264','-preset','ultrafast','-c:a','aac','-y',file]);
 const {encrypt}=await jiti.import(path.join(root,'src/lib/crypto.ts'));
 await db.creatorChannel.create({data:{id:'other',name:'Other creator'}});
 await db.youtubeAccount.create({data:{id:'default',channelId:'yt-one',channelTitle:'YouTube One',refreshToken:encrypt('mock')}});
 await db.metaAccount.create({data:{id:'default',pageId:'11',pageName:'Page One',instagramId:'22',instagramUsername:'ig-one',accessToken:encrypt('mock')}});
 const {saveDiscordSettings,saveReuploadRoute}=await jiti.import(path.join(root,'src/app/settings/discord-actions.ts'));
 const app='100000000000000001',guild='100000000000000002',user='100000000000000003',textChannel='100000000000000004';
 const requests=[];
 globalThis.fetch=async(url,opts={})=>{requests.push({url:String(url),...opts});if(String(url).includes('/oauth2/applications/@me'))return Response.json({id:app});if(String(url).endsWith(`/guilds/${guild}`))return Response.json({id:guild});return Response.json({id:'100000000000000099'});};
 let result=await saveDiscordSettings({token:'fake-test-token',applicationId:app,guildId:guild,allowedUsers:'',enabled:false});assert(!result.ok);
 result=await saveDiscordSettings({token:'fake-test-token',applicationId:app,guildId:guild,allowedUsers:user,enabled:true});assert(result.ok,result.message);const saved=await db.discordSettings.findUnique({where:{id:'default'}});assert(!saved.token.includes('fake-test-token'));
 const routeInput={name:'GTA reuploads',alias:'gta6',discordChannelId:textChannel,creatorChannelId:'default',platforms:['youtube','facebook','instagram'],delivery:'now',enabled:true,consent:false};
 assert(!(await saveReuploadRoute(routeInput)).ok);assert((await saveReuploadRoute({...routeInput,consent:true})).ok);
 assert(!(await saveReuploadRoute({...routeInput,name:'Wrong account',alias:'wrong',discordChannelId:'100000000000000008',creatorChannelId:'other',consent:true})).ok);
 const route=await db.reuploadRoute.findUnique({where:{alias:'gta6'}});
 const {enqueueReupload,processReupload,reconcileReuploads,changeReupload,outcome}=await jiti.import(path.join(root,'src/lib/reuploader/service.ts'));
 globalThis.reuploadTestCalls=0;
 const submit=(url,extra={})=>enqueueReupload({routeId:route.id,url,...extra});
 const one=(await submit('https://youtu.be/abcdefghijk')).job;
 assert((await submit('https://youtube.com/shorts/abcdefghijk')).duplicate);
 await Promise.all([processReupload(),processReupload()]);assert.equal(globalThis.reuploadTestCalls,1,JSON.stringify(await db.reuploadJob.findUnique({where:{id:one.id}})));
 let job=await db.reuploadJob.findUnique({where:{id:one.id}});assert.equal(job.status,'publishing');assert.equal((await db.video.findUnique({where:{id:job.videoId}})).sourceType,'reupload');
 let clip=await db.clip.findFirst({where:{videoId:job.videoId}});assert.equal(await db.metaReelPost.count(),2);assert.equal((await db.youtubeUpload.findUnique({where:{clipId:clip.id}})).mode,'public');
 await db.youtubeUpload.update({where:{clipId:clip.id},data:{status:'done',videoId:'published'}});await db.clip.update({where:{id:clip.id},data:{youtubeId:'published',youtubeUrl:'https://youtube.com/shorts/published'}});
 await db.metaReelPost.update({where:{clipId_platform:{clipId:clip.id,platform:'facebook'}},data:{status:'published',publishedId:'fb-done',publishedUrl:'https://facebook.com/reel/fb-done',publishAttempted:true}});
 await db.metaReelPost.update({where:{clipId_platform:{clipId:clip.id,platform:'instagram'}},data:{status:'attention',error:'Temporary error'}});
 await reconcileReuploads();job=await db.reuploadJob.findUnique({where:{id:one.id}});assert.equal(job.status,'partial');
 await assert.rejects(changeReupload(one.id,'other','retry'));
 await changeReupload(one.id,'default','retry');await processReupload();assert.equal(globalThis.reuploadTestCalls,1);assert.equal(await db.metaReelPost.count(),2);assert.equal((await db.metaReelPost.findUnique({where:{clipId_platform:{clipId:clip.id,platform:'facebook'}}})).status,'published');
 await db.metaReelPost.update({where:{clipId_platform:{clipId:clip.id,platform:'instagram'}},data:{status:'attention',publishAttempted:true,error:'Uncertain publish'}});await reconcileReuploads();await changeReupload(one.id,'default','retry');await processReupload();assert((await db.metaReelPost.findUnique({where:{clipId_platform:{clipId:clip.id,platform:'instagram'}}})).publishAttempted,'never clear ambiguous publish latch');
 await db.metaReelPost.update({where:{clipId_platform:{clipId:clip.id,platform:'instagram'}},data:{status:'published',publishedId:'ig-done'}});await reconcileReuploads();assert.equal((await db.reuploadJob.findUnique({where:{id:one.id}})).status,'done');
 // Review jobs never enqueue publishing before explicit approval.
 await db.reuploadRoute.update({where:{id:route.id},data:{delivery:'review'}});
 const reviewed=(await submit('https://x.com/a/status/4321')).job;await processReupload();job=await db.reuploadJob.findUnique({where:{id:reviewed.id}});assert.equal(job.status,'review');const before=await db.metaReelPost.count();
 await changeReupload(reviewed.id,'default','approve-schedule');await processReupload();job=await db.reuploadJob.findUnique({where:{id:reviewed.id}});clip=await db.clip.findFirst({where:{videoId:job.videoId}});assert.equal(await db.metaReelPost.count(),before+2);assert((await db.youtubeUpload.findUnique({where:{clipId:clip.id}})).slot>Date.now());assert((await db.metaReelPost.findFirst({where:{clipId:clip.id}})).scheduledAt>Date.now());
 // Snapshot an account at submission; reconnecting must not send to a replacement account.
 await db.reuploadRoute.update({where:{id:route.id},data:{delivery:'now'}});const changed=(await submit('https://instagram.com/reel/snapshot')).job;
 await db.youtubeAccount.update({where:{id:'default'},data:{channelId:'replacement'}});await processReupload();job=await db.reuploadJob.findUnique({where:{id:changed.id}});assert(outcome(job).posts.youtube.error.includes('Connection changed'));await db.youtubeAccount.update({where:{id:'default'},data:{channelId:'yt-one'}});
 // Interrupted downloads retry; a cancelled download cannot create a delivery or publish.
 globalThis.reuploadTestFail=true;const failed=(await submit('https://x.com/a/status/4322')).job;await processReupload();assert.equal((await db.reuploadJob.findUnique({where:{id:failed.id}})).status,'failed');globalThis.reuploadTestFail=false;
 await changeReupload(failed.id,'default','retry');await db.reuploadJob.update({where:{id:failed.id},data:{status:'downloading',leaseUntil:new Date(0)}});await processReupload();assert((await db.reuploadJob.findUnique({where:{id:failed.id}})).videoId);
 const cancelled=(await submit('https://x.com/a/status/4323')).job;globalThis.reuploadTestDelay=true;const work=processReupload();await new Promise(r=>setTimeout(r,30));await changeReupload(cancelled.id,'default','cancel');await work;globalThis.reuploadTestDelay=false;assert.equal((await db.reuploadJob.findUnique({where:{id:cancelled.id}})).videoId,null);
 const {handleReuploadInteraction,notifyDiscordJobs}=await jiti.import(path.join(root,'src/lib/reuploader/discord.ts'));
 const config={applicationId:app,guildId:guild,allowedUsers:JSON.stringify([user])};const interaction={id:'100000000000000020',application_id:app,token:'test-webhook',type:2,guild_id:guild,channel_id:textChannel,member:{user:{id:user}},data:{name:'reupload',options:[{name:'url',value:'https://x.com/a/status/54321'}]}};
 const count=await db.reuploadJob.count();await handleReuploadInteraction({...interaction,id:'unauthorized',member:{user:{id:'not-allowed'}}},config,'mock');assert.equal(await db.reuploadJob.count(),count);
 await handleReuploadInteraction({...interaction,id:'dm',guild_id:undefined},config,'mock');assert.equal(await db.reuploadJob.count(),count);
 await handleReuploadInteraction(interaction,config,'mock');assert.equal(await db.reuploadJob.count(),count+1);const discordJob=await db.reuploadJob.findUnique({where:{interactionId:interaction.id}});assert(discordJob.discordMessageId);
 await handleReuploadInteraction(interaction,config,'mock');assert.equal(await db.reuploadJob.count(),count+1,'interaction replay is idempotent');
 await handleReuploadInteraction({...interaction,id:'override',channel_id:'unmapped',data:{name:'reupload',options:[{name:'url',value:'https://x.com/a/status/54322'},{name:'channel',value:'gta6'}]}},config,'mock');assert.equal(await db.reuploadJob.count(),count+2);
 await notifyDiscordJobs('mock');assert(requests.some(r=>r.method==='PATCH'&&String(r.url).includes('/channels/')));assert(requests.filter(r=>r.body&&String(r.url).includes('/messages')).every(r=>JSON.parse(r.body).allowed_mentions?.parse.length===0),'disable mentions in all bot posts');
 // Exercise the real full-video preparation with a fake local yt-dlp executable and real FFmpeg.
 mkdirSync(path.join(scratch,'bin'));const executable=path.join(scratch,'bin/yt-dlp');
 writeFileSync(executable,`#!${process.execPath}\nconst fs=require('fs');const args=process.argv.slice(2);if(args.includes('--dump-single-json'))console.log(JSON.stringify({title:'Fixture source',duration:4}));else{const target=args[args.indexOf('-o')+1].replace('%(ext)s','mp4');fs.copyFileSync(process.env.REUPLOAD_TEST_SOURCE||${JSON.stringify(file)},target);console.log('REUPLOAD:100%');}`);chmodSync(executable,0o755);process.env.PATH=`${scratch}/bin:${originalPath}`;
 const {prepareReupload}=await jiti.import(path.join(root,'src/lib/reuploader/media.ts'));const prepared=await prepareReupload('real-media-fixture','https://youtu.be/abcdefghijk',new AbortController().signal,()=>{});assert.equal(prepared.width,360);assert.equal(prepared.height,640);assert(prepared.file.includes('/renders/'));
 const rotated=path.join(scratch,'rotated.mp4');execFileSync('ffmpeg',['-v','error','-display_rotation:v:0','90','-i',file,'-c','copy','-y',rotated]);process.env.REUPLOAD_TEST_SOURCE=rotated;
 const rotatedPrepared=await prepareReupload('rotated-media-fixture','https://youtu.be/abcdefghijk',new AbortController().signal,()=>{});assert.equal(rotatedPrepared.width,640);assert.equal(rotatedPrepared.height,360,'classify final orientation after FFmpeg autorotation');delete process.env.REUPLOAD_TEST_SOURCE;
 console.log('PASS: source restrictions/canonicalization, encrypted bot settings and explicit route consent, concurrent claims, durable retries/restart recovery, no publishing before review, three-platform schedules, account snapshots, per-platform outcomes, duplicate and ambiguous-publish protection, cancellation races, Discord allowlist/DM checks/route override/replay, mention-safe status updates, and real FFmpeg media preparation.');
} finally {globalThis.fetch=originalFetch;process.env.PATH=originalPath;if(db)await db.$disconnect();rmSync(scratch,{recursive:true,force:true});}
