// A single navigation must be playable even if subsequent asset requests stall.
// Bundle only into the Pages artifact. Source modules stay independently testable.
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function buildMudPage(root){
  const path=name=>join(root,'MUD',name);
  const read=name=>readFile(path(name),'utf8');
  const bundle=await build({entryPoints:[path('page.mjs')],bundle:true,write:false,
    platform:'browser',format:'iife',target:'es2021',minify:true,legalComments:'inline'});
  const script=source=>'<script>'+source.replace(/<\/script/gi,'<\\/script')+'</script>';
  let html=await read('index.html');
  // Deliver the existing owners independently after the game has mounted.
  const owners=[];
  html=html.replace(/<script async src="(\/app\/[^"]+)"><\/script>/g,(_,url)=>{
    owners.push(url);return '';
  });
  if(!html.includes('src="./page.mjs"')||!owners.includes('/app/settings-gateway-v317.js'))throw Error('Unexpected MUD entry');
  const styles=await read('style.css');
  const sources=await Promise.all(owners.map(url=>readFile(join(root,url),'utf8')));
  html=html.replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+styles+'</style>')
    .replace('<script type="module" src="./page.mjs"></script>','')
    .replace('</body>',()=>script(bundle.outputFiles[0].text)+sources.map(script).join('')+'</body>');
  await writeFile(path('index.html'),html);
}
