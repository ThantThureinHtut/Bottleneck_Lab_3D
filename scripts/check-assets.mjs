import {readFileSync, statSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const strict=process.argv.includes('--strict');
const m=JSON.parse(readFileSync(resolve(root,'assets/manifest.json'),'utf8'));
let errors=[], pending=[], ids=new Set(), paths=new Set(), total=0;
const finite=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
if(m.schemaVersion!==1||!Array.isArray(m.assets)) throw Error('Unsupported manifest');
for(const a of m.assets){
 const fail=x=>errors.push(`${a.id}: ${x}`);
 if(typeof a.id!=='string'||!/^[a-z0-9-]+$/.test(a.id)||ids.has(a.id)) fail('bad or duplicate id'); ids.add(a.id);
 if(!['P0','P1'].includes(a.priority)||!['pending','ready'].includes(a.status)) fail('invalid status/priority');
 if(typeof a.path!=='string'||!/^\/models\/[a-z0-9-]+\.v[0-9]+\.glb$/.test(a.path)||paths.has(a.path)){fail('bad or duplicate path');continue;} paths.add(a.path);
 if(a.status!=='ready'){pending.push(a.id);if(strict&&a.priority==='P0')fail('required P0 not ready');continue;}
 if(!a.source||!a.license) fail('missing source/license');
 if(!finite(a.dimensionsMm,3)||a.dimensionsMm.some(x=>x<=0)) fail('invalid dimensions');
 if(!a.anchors||typeof a.anchors!=='object'||!a.anchors.mount) fail('missing mount anchor');
 for(const [key,t] of Object.entries(a.anchors||{})){
  if(!finite(t?.position,3)||!finite(t?.quaternion,4)||Math.abs(Math.hypot(...(t?.quaternion||[]))-1)>0.01) fail(`bad anchor ${key}`);
 }
 try{
  const p=resolve(root,'public',a.path.slice(1));const size=statSync(p).size;
  if(size>3*1024*1024)fail('exceeds 3 MiB budget');
  if(a.priority==='P0')total+=size;
  const b=readFileSync(p);if(b.length<20||b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length){fail('invalid GLB header');continue;}
  const n=b.readUInt32LE(12);if(n<4||n%4!==0||20+n>b.length||b.readUInt32LE(16)!==0x4e4f534a){fail('invalid JSON chunk');continue;}
  const g=JSON.parse(b.toString('utf8',20,20+n).trim());if(!g.asset||!Array.isArray(g.meshes)||g.meshes.length===0)fail('no meshes');
  for(const x of [...(g.buffers||[]),...(g.images||[])]) if(x.uri&&!x.uri.startsWith('data:'))fail('external dependency URI');
 }catch(e){fail(`cannot read/parse GLB: ${e.message}`);}
}
if(total>12*1024*1024)errors.push('P0 total exceeds 12 MiB initial asset budget; reduce/partition assets');
console.log(`Assets: ${m.assets.length-pending.length} ready, ${pending.length} pending; P0 bytes ${total}; mode ${strict?'strict':'draft'}`);
for(const e of errors)console.error(e);
if(errors.length)process.exitCode=1;
else console.log('Manifest structural checks passed; visual alignment and browser performance still require manual testing.');
