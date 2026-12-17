(function(){
'use strict';
const box=document.createElement('details');box.className='setup-more';
box.innerHTML='<summary>Import another model from Hugging Face</summary><p>Choose a public single-file text GGUF compatible with the bundled local engine. Recommended Qwen is retained separately. Check its license and memory requirements.</p><label>Hugging Face GGUF file URL<input id="hf-model-url" type="url" placeholder="https://huggingface.co/owner/repo/resolve/main/model.gguf" autocomplete="off"></label><label>File SHA-256<input id="hf-model-sha" maxlength="64" placeholder="64 hex characters from file details" autocomplete="off"></label><div class="form-row"><button type="button" class="secondary" id="hf-model-import">Download &amp; activate GGUF</button><button type="button" class="secondary" id="hf-model-recommended">Use recommended Qwen</button></div><p id="hf-model-status" role="status" aria-live="polite">Use Wi-Fi and allow sufficient storage.</p>';
$('#install-qwen').closest('.form-row').after(box);
const message=s=>{$('#hf-model-status').textContent=s;};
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
