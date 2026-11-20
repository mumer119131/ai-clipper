// Run after `next build`: exercises the production WebSocket export over localhost.
// No Discord token, connection, or message is used.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const project=path.resolve(process.argv[2]||root);
const require=createRequire(path.join(project,'package.json'));
require(path.join(project,'.next/server/instrumentation.js'));
const runtime=require(path.join(project,'.next/server/webpack-runtime.js'));
let Client;
const chunks=readdirSync(path.join(project,'.next/server/chunks')).filter(n=>n.endsWith('.js')).map(name=>path.join(project,'.next/server/chunks',name));
for(const file of [path.join(project,'.next/server/instrumentation.js'),...chunks]){
 const source=readFileSync(file,'utf8');
 const match=/(\d+):(?:\([^)]*\)|[\w$]+)=>\{[^{}]*?\.exports=(?:require|import)\(["']ws["']\)/.exec(source);
 if(match){if(chunks.includes(file))runtime.C(require(file));const value=await runtime(Number(match[1]));Client=value.default??value;break;}
}
assert(Client,'The production build must externalize ws; bundled optional-addon stubs break masked frames.');
const Native=require('ws');
assert.equal(Client,Native,'production must load the native ws module');
const server=new Native.WebSocketServer({host:'127.0.0.1',port:0});
let socket;
try{
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Production WebSocket handshake timed out')),5000);
  const identify={op:2,d:{token:'test-not-a-credential-'.repeat(12),intents:1}};
  server.once('connection',peer=>{
   peer.send(JSON.stringify({op:10,d:{heartbeat_interval:41000}}));
   peer.once('message',raw=>{try{assert.deepEqual(JSON.parse(raw.toString()),identify);peer.send(JSON.stringify({op:0,t:'READY',s:1,d:{}}));}catch(error){clearTimeout(timer);reject(error)}});
  });
  socket=new Client(`ws://127.0.0.1:${server.address().port}`);
  socket.on('error',error=>{clearTimeout(timer);reject(error)});
  socket.on('message',raw=>{try{const message=JSON.parse(raw.toString());if(message.op===10)socket.send(JSON.stringify(identify));else if(message.t==='READY'){clearTimeout(timer);resolve()}}catch(error){clearTimeout(timer);reject(error)}});
 });
 console.log('PASS: compiled Next.js worker loads native ws and sends a masked Identify-size frame successfully.');
}finally{socket?.terminate();for(const peer of server.clients)peer.terminate();await new Promise(resolve=>server.close(resolve));}
