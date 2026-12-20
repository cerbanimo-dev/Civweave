#!/usr/bin/env node
// Fetch an exact published PDF.js package via npm's integrity-checked tarball.
// Runtime imports are same-origin; no user documents ever touch this step.
import {mkdtemp,readFile,writeFile,mkdir,cp,rm,readdir,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const version='6.5.438',spec='pdfjs-dist@'+version;
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const target=join(root,'public/creator-suite/vendor/pdfjs-'+version);
const tmp=await mkdtemp(join(tmpdir(),'civweave-pdf-'));
const npm=process.platform==='win32'?'npm.cmd':'npm';
function run(bin,args,cwd=tmp){const p=spawnSync(bin,args,{cwd,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024,shell:process.platform==='win32'&&bin===npm});if(p.status!==0)throw Error(bin+' '+args[0]+' failed: '+(p.stderr||p.error||p.status));return p.stdout}
async function list(dir){const out=[];for(const item of await readdir(dir,{withFileTypes:true})){const p=join(dir,item.name);if(item.isDirectory())out.push(...await list(p));else if(item.isFile())out.push(p);else throw Error('Unexpected non-file PDF runtime asset.')}return out}
try{
 const integrity=JSON.parse(run(npm,['view',spec,'dist.integrity','--json','--registry=https://registry.npmjs.org']));
 if(!/^sha512-[A-Za-z0-9+/=]+$/.test(integrity))throw Error('Missing package integrity.');
 const rows=JSON.parse(run(npm,['pack',spec,'--ignore-scripts','--json','--registry=https://registry.npmjs.org']));
 const packed=rows[0];if(rows.length!==1||packed.name!=='pdfjs-dist'||packed.version!==version||packed.integrity!==integrity)throw Error('PDF runtime package identity mismatch.');
 const archive=join(tmp,packed.filename),bytes=await readFile(archive);
 if('sha512-'+createHash('sha512').update(bytes).digest('base64')!==integrity)throw Error('PDF runtime package checksum mismatch.');
 const tarArchive=join(tmp,'package.tar');
 await writeFile(tarArchive,gunzipSync(bytes,{maxOutputLength:256*1024*1024}));
 run('tar',['-xf',tarArchive]);
 const src=join(tmp,'package'),pkg=JSON.parse(await readFile(join(src,'package.json'),'utf8'));
 if(pkg.name!=='pdfjs-dist'||pkg.version!==version)throw Error('PDF runtime package version mismatch.');
 await rm(target,{recursive:true,force:true});await mkdir(target,{recursive:true});
 for(const name of ['pdf.mjs','pdf.worker.mjs'])await cp(join(src,'legacy/build',name),join(target,name));
 await cp(join(src,'LICENSE'),join(target,'LICENSE'));
 for(const name of ['cmaps','standard_fonts','wasm','iccs']){try{await cp(join(src,name),join(target,name),{recursive:true})}catch(e){if(e.code!=='ENOENT')throw e}}
 const files=[];for(const p of await list(target)){const s=await stat(p);if(s.size>24*1024*1024)throw Error('PDF runtime asset exceeds hosting limit.');files.push({path:relative(target,p).split('\\').join('/'),bytes:s.size,sha256:createHash('sha256').update(await readFile(p)).digest('hex')})}
 files.sort((a,b)=>a.path.localeCompare(b.path));
 await writeFile(join(target,'stage-manifest.json'),JSON.stringify({schema:'civweave.pdf-reader-runtime.v1',package:spec,integrity,files},null,2)+'\n');
 console.log('Staged '+spec+' · '+files.length+' verified local assets');
}finally{await rm(tmp,{recursive:true,force:true})}
