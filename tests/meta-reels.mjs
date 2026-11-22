// Integration checks: isolated SQLite + generated media; Meta HTTP calls mocked.
// Run: node tests/meta-reels.mjs (requires sqlite3, ffmpeg, installed dependencies).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const scratch=mkdtempSync(path.join(tmpdir(),'clipper-meta-test-'));
const require=createRequire(import.meta.url);
const jitiDir=readdirSync(path.join(root,'node_modules/.pnpm')).find(x=>x.startsWith('jiti@'));
const {createJiti}=require(path.join(root,'node_modules/.pnpm',jitiDir,'node_modules/jiti/lib/jiti.cjs'));
writeFileSync(path.join(scratch,'server-only.mjs'),'export {};');
writeFileSync(path.join(scratch,'cache.mjs'),'export function revalidatePath() {}');
writeFileSync(path.join(scratch,'headers.mjs'), 'export async function cookies() { return {get: (name) => globalThis.__metaCookies?.get(name) ? {value: globalThis.__metaCookies.get(name)} : undefined}; }');
process.env.APP_URL='http://127.0.0.1:4300';
process.env.DATABASE_URL=`file:${scratch}/test.db`;
process.env.APP_SECRET='isolated-test-secret';
process.env.META_APP_ID='app';process.env.META_APP_SECRET='app-secret';process.env.META_LOGIN_CONFIG_ID='config';process.env.META_APP_URL='https://oauth.example.test';
const jiti=createJiti(import.meta.url,{alias:{'@':path.join(root,'src'),'server-only':path.join(scratch,'server-only.mjs'),'next/cache':path.join(scratch,'cache.mjs'),'next/headers':path.join(scratch,'headers.mjs')}});
let db;
const originalFetch=globalThis.fetch;
try {
 for(const dir of readdirSync(path.join(root,'prisma/migrations'),{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name).sort()){
  execFileSync('sqlite3',[path.join(scratch,'test.db')],{input:readFileSync(path.join(root,'prisma/migrations',dir,'migration.sql'))});
 }
 mkdirSync(path.join(scratch,'renders'));
 const file=path.join(scratch,'renders/fixture.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=blue:s=540x960:r=24','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','4','-c:v','libx264','-preset','ultrafast','-c:a','aac','-ac','2','-y',file]);
 ({db}=await jiti.import(path.join(root,'src/lib/db.ts')));
 const meta=await jiti.import(path.join(root,'src/lib/meta.ts'));
 const {decrypt}=await jiti.import(path.join(root,'src/lib/crypto.ts'));
 const {queueMetaReel,processDueMetaReel,recoverMetaReels}=await jiti.import(path.join(root,'src/lib/meta-publishing.ts'));
 const {PATCH,POST}=await jiti.import(path.join(root,'src/app/api/clips/[id]/meta/route.ts'));
 const {rerenderClip,setClipBounds}=await jiti.import(path.join(root,'src/app/videos/[id]/actions.ts'));
 await db.creatorChannel.createMany({data:[{id:'one',name:'One'},{id:'two',name:'Two'}]});
 let next=1000, publishedCalls=0, uploaded=0, losePublishResponse=false, rejectPublish=false, rejectStatus=false;
 const sessions=new Map();
 const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async(raw,options={})=>{
  const url=new URL(raw);const body=options.body instanceof URLSearchParams?options.body:new URLSearchParams();
  assert(!url.searchParams.has('access_token'));assert(!url.searchParams.has('client_secret'));
  if(url.pathname.endsWith('/oauth/access_token'))return json({access_token:body.has('fb_exchange_token')?'long-token':'short-token'});
  if(url.pathname.endsWith('/me/accounts'))return json({data:[{id:'11',name:'Page One',tasks:['CREATE_CONTENT'],access_token:'page-token',instagram_business_account:{id:'22',username:'ig-one'}},{id:'33',name:'Page Two',tasks:['MANAGE'],access_token:'other-token'},{id:'44',name:'Read only',tasks:['ANALYZE'],access_token:'read-token'}]});
  if(url.hostname==='rupload.facebook.com'){
   assert.equal(options.headers.Authorization,'OAuth page-token');
   let bytes=0;for await (const chunk of options.body)bytes+=chunk.length;
   assert.equal(bytes,Number(options.headers['Content-Length']));uploaded++;
   return json({success:true});
  }
  if(body.get('upload_phase')==='start'||body.get('upload_type')==='resumable'){
   const id=String(++next);sessions.set(id,{published:false});
   return body.has('upload_phase')?json({video_id:id,upload_url:`https://rupload.facebook.com/video-upload/v27.0/${id}`}):json({id,uri:`https://rupload.facebook.com/ig-api-upload/v27.0/${id}`});
  }
  if(url.pathname.endsWith('/media_publish')||body.get('upload_phase')==='finish'){
   publishedCalls++;
   if(rejectPublish){rejectPublish=false;return json({error:{code:190}},400);}
   const id=body.get('creation_id')||body.get('video_id');sessions.get(id).published=true;
   if(losePublishResponse){losePublishResponse=false;throw new TypeError('Simulated lost response');}
   return body.has('creation_id')?json({id:'9999'}):json({success:true});
  }
  if(url.searchParams.get('fields')==='permalink')return json({permalink:'https://www.instagram.com/reel/fixture/'});
  if(rejectStatus){rejectStatus=false;return json({error:{code:190}},400);}
  const session=sessions.get(url.pathname.split('/').at(-1));assert(session,`Unexpected mock request ${url}`);
  return url.searchParams.get('fields')==='status_code'?json({status_code:session.published?'PUBLISHED':'FINISHED'}):json({status:{video_status:'processing',processing_phase:{status:'not_started'},publishing_phase:{publish_status:session.published?'published':'draft'},uploading_phase:{status:'completed'}}});
 };
 assert(meta.isMetaConfigured());
 const ticket=new URL(meta.metaStartUrl('one'));assert(meta.validMetaStart(ticket));ticket.searchParams.set('channel','two');assert(!meta.validMetaStart(ticket));
 assert(!meta.validMetaStart(new URL('https://oauth.example.test/api/meta/auth?channel=one')));
 for(const url of ['http://rupload.facebook.com/video-upload/1','https://evil.test/video-upload/1','https://rupload.facebook.com.evil.test/video-upload/1'])assert.throws(()=>meta.validateMetaUploadUrl(url));
 await meta.connectMetaFromCode('code','one');
 const grant=await db.metaConnectionGrant.findUnique({where:{id:'one'}});assert(!grant.pages.includes('page-token'));
 const choices=await meta.metaConnection('one');assert.equal(choices.pages.length,2);assert(!JSON.stringify(choices).includes('token'));
 await assert.rejects(meta.selectMetaPage('one','44'));
 await meta.selectMetaPage('one','11');
 const account=await db.metaAccount.findUnique({where:{id:'one'}});assert.equal(decrypt(account.accessToken),'page-token');assert.equal(account.instagramId,'22');
 await meta.connectMetaFromCode('code','two');await assert.rejects(meta.selectMetaPage('two','11'));
 assert.equal((await db.metaAccount.findUnique({where:{id:'one'}})).pageId,'11');
 const {GET:auth}=await jiti.import(path.join(root,'src/app/api/meta/auth/route.ts'));
 const {GET:callback}=await jiti.import(path.join(root,'src/app/api/meta/callback/route.ts'));
 const {GET:complete}=await jiti.import(path.join(root,'src/app/api/meta/complete/route.ts'));
 assert.equal((await auth(new Request('https://oauth.example.test/api/meta/auth?channel=one'))).status,403);
 const start=await auth(new Request(meta.metaStartUrl('one'),{headers:{host:'oauth.example.test'}}));
 const behindProxy=await auth(new Request(meta.metaStartUrl('one'),{headers:{host:'127.0.0.1:3000'}}));assert.equal(new URL(behindProxy.headers.get('location')).hostname,'www.facebook.com');
 const {startPublisherOAuth}=await jiti.import(path.join(root,'src/lib/publisher-oauth.ts'));
 for(const platform of ['youtube','tiktok']){const response=await startPublisherOAuth(new Request(`http://127.0.0.1:3000/api/${platform}/auth?channel=one`,{headers:{host:'127.0.0.1:4300'}}),platform,true,()=>`https://example.test/${platform}`);assert.equal(response.headers.get('location'),`https://example.test/${platform}`);}
 const authorize=new URL(start.headers.get('location'));assert.equal(authorize.hostname,'www.facebook.com');assert.equal(authorize.searchParams.get('config_id'),'config');
 const cookie=start.cookies.getAll().find(c=>c.name.startsWith('ai_clipper_meta_'));assert(cookie);assert.equal(cookie.secure,true);
 globalThis.__metaCookies=new Map([[cookie.name,cookie.value]]);
 const deniedCallback=await callback(new Request('https://oauth.example.test/api/meta/callback?code=x&state=bad'));assert.match(deniedCallback.headers.get('location'),/badstate/);
 const returned=await callback(new Request(`https://oauth.example.test/api/meta/callback?code=ok&state=${authorize.searchParams.get('state')}`));
 const returnUrl=new URL(returned.headers.get('location'));assert.equal(returnUrl.host,'127.0.0.1:4300');assert.equal(returnUrl.pathname,'/api/meta/complete');
 const restored=await complete(new Request(returnUrl));assert.equal(restored.status,307);assert(restored.cookies.getAll().some(c=>c.value==='one'));
 const {POST:connect}=await jiti.import(path.join(root,'src/app/api/meta/connect/route.ts'));
 const form=new URLSearchParams({channel:'one'});
 assert.equal((await connect(new Request('http://127.0.0.1:4300/api/meta/connect',{method:'POST',body:form,headers:{origin:'https://evil.test',host:'127.0.0.1:4300'}}))).status,403);
 assert.equal((await connect(new Request('http://127.0.0.1:4300/api/meta/connect',{method:'POST',body:form,headers:{origin:'http://127.0.0.1:4300',host:'127.0.0.1:4300'}}))).status,303);

 const video=await db.video.create({data:{creatorChannelId:'one',ytId:'fixture',url:'fixture',title:'Fixture',duration:100}});
 await db.job.create({data:{videoId:video.id,status:'done',stage:'done'}});
 async function clip(){return db.clip.create({data:{videoId:video.id,start:0,end:4,title:'Fixture',status:'done',qualityStatus:'approved',filePath:file,renderVersion:'v1'}});}
 const input=(platform)=>({platform,destinationId:platform==='facebook'?'11':'22',caption:'Test caption',aiGenerated:false,scheduledAt:new Date()});
 async function due(id){await db.metaReelPost.update({where:{id},data:{nextAttempt:new Date(0)}});assert(await processDueMetaReel());return db.metaReelPost.findUnique({where:{id}});}
 async function row(clipId,platform){return db.metaReelPost.findUnique({where:{clipId_platform:{clipId,platform}}});}
 // Refreshing the same identities preserves queued schedules and all post state.
 const reconnectClip=await clip();
 const future=new Date(Date.now()+86400000);
 await queueMetaReel(reconnectClip.id,{...input('facebook'),scheduledAt:future});
 await queueMetaReel(reconnectClip.id,{...input('instagram'),scheduledAt:future});
 const scheduledBefore=await db.metaReelPost.findMany({where:{clipId:reconnectClip.id},orderBy:{platform:'asc'}});
 await meta.connectMetaFromCode('refresh','one');await meta.selectMetaPage('one','11');
 assert.deepEqual(await db.metaReelPost.findMany({where:{clipId:reconnectClip.id},orderBy:{platform:'asc'}}),scheduledBefore,'same-account refresh must preserve every scheduled post field');
 assert.equal(await db.metaConnectionGrant.findUnique({where:{id:'one'}}),null);
 const {selectMetaPageAction}=await jiti.import(path.join(root,'src/app/settings/meta-actions.ts'));
 await meta.connectMetaFromCode('refresh-ui','one');assert((await selectMetaPageAction('one','11')).ok,'the Settings save action must allow a same-account refresh');
 assert.deepEqual(await db.metaReelPost.findMany({where:{clipId:reconnectClip.id},orderBy:{platform:'asc'}}),scheduledBefore);
 await meta.connectMetaFromCode('switch','one');const switchResult=await selectMetaPageAction('one','33');assert(!switchResult.ok);assert.match(switchResult.message,/different Facebook Page or Instagram/);
 const {encrypt}=await jiti.import(path.join(root,'src/lib/crypto.ts'));
 await db.metaConnectionGrant.update({where:{id:'one'},data:{pages:encrypt(JSON.stringify([{id:'11',name:'Page One',access_token:'page-token',instagram_business_account:{id:'changed-instagram'}}]))}});
 await assert.rejects(meta.selectMetaPage('one','11'),/different Facebook Page or Instagram/);
 await meta.connectMetaFromCode('refresh','one');
 for(const status of ['initializing','uploading','processing','publishing']){
  await db.metaReelPost.updateMany({where:{clipId:reconnectClip.id,platform:'facebook'},data:{status}});
  await assert.rejects(meta.selectMetaPage('one','11'),/active Meta uploads/);
 }
 await db.metaReelPost.updateMany({where:{clipId:reconnectClip.id,platform:'facebook'},data:{status:'queued',publishAttempted:true}});
 await assert.rejects(meta.selectMetaPage('one','11'),/active Meta uploads/);
 await db.metaReelPost.updateMany({where:{clipId:reconnectClip.id,platform:'facebook'},data:{publishAttempted:false,destinationId:'stale-page'}});
 await assert.rejects(meta.selectMetaPage('one','11'),/different Facebook Page or Instagram/);
 await db.metaReelPost.updateMany({where:{clipId:reconnectClip.id},data:{status:'cancelled'}});
 const facebook=await clip();
 await assert.rejects(queueMetaReel(facebook.id,{...input('facebook'),destinationId:'33'}),/destination changed/);
 await db.clip.update({where:{id:facebook.id},data:{qualityStatus:'review'}});
 await assert.rejects(queueMetaReel(facebook.id,input('facebook')),/quality review/);
 await db.clip.update({where:{id:facebook.id},data:{qualityStatus:'approved'}});
 await queueMetaReel(facebook.id,input('facebook'));
 assert.equal((await rerenderClip(facebook.id)).ok,false);assert.equal((await setClipBounds(facebook.id,10,20)).ok,false);
 await assert.rejects(queueMetaReel(facebook.id,input('facebook')),/already/);
 let post=await row(facebook.id,'facebook');post=await due(post.id);assert.equal(post.status,'processing');post=await due(post.id);assert.equal(post.status,'publishing');post=await due(post.id);assert.equal(post.status,'published');assert.equal(publishedCalls,1);
 const instagram=await clip();await queueMetaReel(instagram.id,input('instagram'));post=await row(instagram.id,'instagram');post=await due(post.id);post=await due(post.id);assert.equal(post.status,'published');assert.match(post.publishedUrl,/instagram/);assert.equal(publishedCalls,2);
 const ambiguous=await clip();await queueMetaReel(ambiguous.id,input('instagram'));post=await row(ambiguous.id,'instagram');await due(post.id);losePublishResponse=true;post=await due(post.id);assert.equal(post.status,'attention');assert(post.publishAttempted);
 await assert.rejects(queueMetaReel(ambiguous.id,input('instagram')),/already/);
 const patch=(id,platform,action)=>PATCH(new Request('http://localhost/api',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform,action})}),{params:Promise.resolve({id})});
 assert.equal((await patch(ambiguous.id,'instagram','cancel')).status,409);
 assert.equal((await patch(ambiguous.id,'instagram','check')).status,200);rejectStatus=true;post=await due(post.id);assert.equal(post.status,'attention');assert.equal(post.publishAttempted,true);await assert.rejects(queueMetaReel(ambiguous.id,input('instagram')),/already/);
 assert.equal((await patch(ambiguous.id,'instagram','check')).status,200);post=await due(post.id);assert.equal(post.status,'published');assert.equal(publishedCalls,3);
 const denied=await clip();await queueMetaReel(denied.id,input('instagram'));post=await row(denied.id,'instagram');await due(post.id);rejectPublish=true;post=await due(post.id);assert.equal(post.status,'attention');assert.equal(post.publishAttempted,false);assert.match(post.error,/Reconnect/);await queueMetaReel(denied.id,input('instagram'));assert.equal((await row(denied.id,'instagram')).status,'queued');await patch(denied.id,'instagram','cancel');
 const scheduled=await clip();await queueMetaReel(scheduled.id,{...input('facebook'),scheduledAt:new Date(Date.now()+3600000)});assert.equal(await processDueMetaReel(),false);assert.equal((await patch(scheduled.id,'facebook','cancel')).status,200);
 const changed=await clip();await queueMetaReel(changed.id,input('facebook'));await db.clip.update({where:{id:changed.id},data:{renderVersion:'v2'}});post=await row(changed.id,'facebook');post=await due(post.id);assert.equal(post.status,'attention');assert.match(post.error,/export changed/);
 const paused=await clip();await queueMetaReel(paused.id,input('facebook'));await db.video.update({where:{id:video.id},data:{publishingPaused:true}});assert.equal(await processDueMetaReel(),false);await db.video.update({where:{id:video.id},data:{publishingPaused:false}});await patch(paused.id,'facebook','cancel');
 const invalid=await POST(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform:'facebook',caption:'x'})}),{params:Promise.resolve({id:paused.id})});assert.equal(invalid.status,400);
 await db.metaReelPost.update({where:{id:post.id},data:{status:'publishing',publishAttempted:true,nextAttempt:new Date(Date.now()+999999)}});await recoverMetaReels();assert((await db.metaReelPost.findUnique({where:{id:post.id}})).nextAttempt.getTime()<=Date.now());
 assert.equal(uploaded,4);
 console.log('PASS: encrypted account selection, schedule-preserving same-account reconnects, guarded account switches/active uploads, signed OAuth starts, channel isolation, upload URL validation, quality/edit holds, Facebook and Instagram upload flows, durable schedules, safe retry, restart recovery, and ambiguous publish reconciliation.');
} finally {
 globalThis.fetch=originalFetch;
 if(db)await db.$disconnect();
 rmSync(scratch,{recursive:true,force:true});
}
