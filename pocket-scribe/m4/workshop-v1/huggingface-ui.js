(function(){
'use strict';
const box=document.createElement('details');box.className='setup-more';
box.innerHTML='<summary>Import another model from Hugging Face</summary><p>Choose a public single-file text GGUF compatible with the bundled local engine. Recommended Qwen is retained separately. Check its license and memory requirements.</p><label>Hugging Face GGUF file URL<input id="hf-model-url" type="url" placeholder="https://huggingface.co/owner/repo/resolve/main/model.gguf" autocomplete="off"></label><label>File SHA-256<input id="hf-model-sha" maxlength="64" placeholder="64 hex characters from file details" autocomplete="off"></label><div class="form-row"><button type="button" class="secondary" id="hf-model-import">Download &amp; activate GGUF</button><button type="button" class="secondary" id="hf-model-recommended">Use recommended Qwen</button></div><p id="hf-model-status" role="status" aria-live="polite">Use Wi-Fi and allow sufficient storage.</p>';
$('#install-qwen').closest('.form-row').after(box);
const message=s=>{$('#hf-model-status').textContent=s;};
const catalog=document.createElement('section');
catalog.innerHTML='<h4>Find a model</h4><p>Suggested searches: small models for lower-memory phones, or Qwen 4B for stronger writing. These are candidates, not tested compatibility guarantees. Searching sends only your model-name query to Hugging Face.</p><div class="form-row"><button type="button" class="secondary" data-hf-query="Qwen3.5-0.8B-GGUF">Lightweight · 0.8B</button><button type="button" class="secondary" data-hf-query="Qwen3.5-2B-GGUF">Balanced · 2B</button><button type="button" class="secondary" data-hf-query="SoAIHQ/Qwen3.5-4B-GGUF">Recommended · 4B</button><button type="button" class="secondary" data-hf-query="Qwen/Qwen3-8B-GGUF" data-hf-experimental="true">Experimental · Qwen3 8B</button><button type="button" class="secondary" data-hf-query="SoAIHQ/Qwen3.5-9B-GGUF" data-hf-experimental="true">Experimental · Qwen3.5 9B</button></div><p>Larger models: try Q4_K_M on higher-memory phones, preferably 12 GB RAM or more. Actual free memory and runtime overhead matter; these experimental options can be slow or fail to load. Current single-file download limit is 6 GB.</p><label>Model name or repository<input id="hf-search-query" maxlength="100" placeholder="Qwen, Gemma, Llama…" autocomplete="off"></label><button type="button" class="secondary" id="hf-search">Search Hugging Face</button><label>Model repository<select id="hf-results"><option value="">Search to load models</option></select></label><button type="button" class="secondary" id="hf-files">Show GGUF files</button><label>Choose model file<select id="hf-file-results"><option value="">Select a repository first</option></select></label><p id="hf-catalog-status" role="status" aria-live="polite"></p>';
box.insertBefore(catalog,box.querySelector('label'));
const catalogStatus=s=>{$('#hf-catalog-status').textContent=s;};
let files=[],busy=false;
function options(select,rows,placeholder){
 select.replaceChildren(new Option(placeholder,''));for(const row of rows)select.append(new Option(row.label,row.value));
}
async function lookup(){
 if(!native){catalogStatus('Live catalog is available in Android.');return;}
 if(busy)return;const q=$('#hf-search-query').value.trim();if(!q){catalogStatus('Enter a model name first.');return;}
 busy=true;files=[];options($('#hf-results'),[],'Searching…');options($('#hf-file-results'),[],'Select a repository first');catalogStatus('Looking up public GGUF repositories…');
 try{const result=await post('/api/hf/search',{query:q});options($('#hf-results'),(result.models||[]).map(m=>({value:m.id,label:m.id})),'Choose a repository');catalogStatus((result.models||[]).length+' public model repositories found.');}catch(e){catalogStatus(String(e.message||e));}finally{busy=false;}
}
catalog.querySelectorAll('[data-hf-query]').forEach(b=>b.onclick=()=>{if(b.dataset.hfExperimental&&!confirm('Experimental larger model. Prefer Q4_K_M, allow enough free storage and RAM, and expect possible slow generation or failure. Search for this model?'))return;$('#hf-search-query').value=b.dataset.hfQuery;lookup();});
$('#hf-search').onclick=lookup;
$('#hf-results').onchange=()=>{files=[];options($('#hf-file-results'),[],'Load files for this repository');};
$('#hf-files').onclick=async()=>{
 if(busy)return;const repo=$('#hf-results').value;if(!repo){catalogStatus('Choose a repository first.');return;}busy=true;catalogStatus('Retrieving immutable revision and file checksums…');
 try{const result=await post('/api/hf/files',{repo});files=result.files||[];options($('#hf-file-results'),files.map((f,i)=>({value:String(i),label:f.name+' · '+(f.size/1073741824).toFixed(2)+' GiB'})),'Choose a GGUF file');catalogStatus(files.length?files.length+' eligible files. Q4_K_M candidates appear first. Select a file to review its download details.':'No eligible single-file GGUF with checksum and supported size found.');}catch(e){catalogStatus(String(e.message||e));}finally{busy=false;}
};
$('#hf-file-results').onchange=()=>{
 const value=$('#hf-file-results').value;if(value==='')return;
 const file=files[Number(value)];if(!file)return;
 $('#hf-model-url').value=file.url;$('#hf-model-sha').value=file.sha256;
 catalogStatus('Selected '+file.name+' ('+(file.size/1073741824).toFixed(2)+' GiB). Review model license and RAM requirements, then explicitly choose Download & activate.');
};
$('#hf-model-import').onclick=()=>{
 if(!native||typeof window.PocketNative.downloadHuggingFaceModel!=='function'){message('Available in the Android build.');return;}
 if(installing||$('#ask-button').disabled){message('Finish the current operation first.');return;}
 const raw=$('#hf-model-url').value.trim(),sha=$('#hf-model-sha').value.trim().toLowerCase();let url;
 try{url=new URL(raw);}catch{message('Paste a Hugging Face GGUF file link.');return;}
 if(url.origin!=='https://huggingface.co'||url.username||url.password||url.search||url.hash||!/^\/[^/]+\/[^/]+\/(?:blob|resolve)\/[^/]+\/.+\.gguf$/i.test(url.pathname)){message('Use an HTTPS huggingface.co GGUF file URL.');return;}
 if(!/^[a-f0-9]{64}$/.test(sha)){message('Copy the SHA-256 from the file details to verify the download.');return;}
 installationButtons(true);message('Downloading and validating selected model.');try{window.PocketNative.downloadHuggingFaceModel(url.href,sha);}catch(e){installationButtons(false);message(String(e.message||e));}
};
$('#hf-model-recommended').onclick=()=>{if(!native||typeof window.PocketNative.useRecommendedModel!=='function'){message('Available in the Android build.');return;}if(installing||$('#ask-button').disabled)return;installationButtons(true);window.PocketNative.useRecommendedModel();};
const old=window.PocketMobile.event;window.PocketMobile.event=function(name,value){old.call(this,name,value);if(['model-progress','model-error','model-paused','model-installed'].includes(name))message(String(value));};
})();
