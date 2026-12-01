import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=await readFile(path.join(root,'public/app/anarchadia-change-review-v165.js'),'utf8');
const html=await readFile(path.join(root,'public/app/anarchadia-console-v139.html'),'utf8');
const stability=await readFile(path.join(root,'public/app/anarchadia-runtime-stability-v159.js'),'utf8');
const assert=(condition,message)=>{if(!condition)throw new Error(message)};

new Function(source);
new Function(stability);

assert(!/observer\.observe\(document\.documentElement\s*,\s*\{\s*childList\s*:\s*true\s*,\s*subtree\s*:\s*true\s*\}\)/.test(source),
  'Anarchadia change review must not observe the whole document subtree; its own decoration writes can create a self-sustaining mutation loop.');
assert(source.includes("document.querySelectorAll('#ac-proposal-list,#ac-pipeline-list')"),
  'Anarchadia change review must scope render observation to the two canonical proposal/pipeline list roots.');
assert(source.includes("observer.observe(list,{childList:true})"),
  'Anarchadia list observation must remain direct-child only so review decoration mutations do not feed back into the observer.');
assert(source.includes('if(controls.innerHTML!==markup)controls.innerHTML=markup'),
  'Merlin review controls must be idempotent and avoid rewriting identical markup.');
const reviewVersion=source.match(/const VERSION='(\d+\.\d+\.\d+)-/)?.[1];
const reviewUrl=html.match(/src="(\/app\/anarchadia-change-review-v165\.js\?[^\"]+)"/)?.[1];
assert(reviewVersion&&reviewUrl&&new URL(reviewUrl,'https://civweave.invalid').searchParams.get('v')?.startsWith(`${reviewVersion}-`),
  'The current review renderer must have a cache identity matching its declared component version.');
assert(!html.includes('<script src="/app/family-ai-loader-v105.js'),
  'Anarchadia must not eagerly load the family AI runtime; Merlin should materialize it only after an explicit chat/model action.');
assert(!/\ncompactLegacyState\(\);\s*\n/.test(stability),
  'Anarchadia startup must not synchronously compact the persisted console state before first paint.');

console.log(JSON.stringify({ok:true,observerScope:'proposal-and-pipeline-direct-children',merlinDecoration:'idempotent',assetRevision:reviewVersion,aiBoot:'explicit-demand-only',startupCompaction:'disabled'},null,2));
