(()=>{
'use strict';
// PDF.js is served from Civweave's own build output, not a third-party CDN.
// Extraction uses only text layers and never runs PDF actions or JavaScript.
const VERSION='6.5.438',BASE='/creator-suite/vendor/pdfjs-'+VERSION+'/';
const MAX=256*1024*1024;
let flight=null;
async function runtime(){
 if(!flight)flight=import(BASE+'pdf.mjs').then(pdf=>{
  if(pdf.version!==VERSION)throw Error('PDF parser version mismatch.');
  pdf.GlobalWorkerOptions.workerSrc=new URL(BASE+'pdf.worker.mjs',location.href).href;
  return pdf;
 }).catch(error=>{flight=null;throw Error('PDF reader is unavailable. Reconnect and reload Creator Suite: '+error.message)});
 return flight;
}
async function extract(file,{onProgress=()=>{},signal,pdfRuntime=null,assetBase=BASE}={}){
 if(!file?.size||file.size>MAX)throw Error('PDF exceeds the device-safe 256 MiB parser limit or is empty.');
 const check=()=>{if(signal?.aborted)throw Error('PDF import stopped.')};
 check();const pdf=pdfRuntime||await runtime();
 const data=new Uint8Array(await file.arrayBuffer());check();
 const task=pdf.getDocument({data,cMapUrl:assetBase+'cmaps/',cMapPacked:true,standardFontDataUrl:assetBase+'standard_fonts/',wasmUrl:assetBase+'wasm/',iccUrl:assetBase+'iccs/',isEvalSupported:false,enableXfa:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true});
 const abort=()=>{void task.destroy().catch(()=>{})};
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 const pages=[];let extracted=0;
 try{
  const doc=await task.promise;check();
  for(let i=1;i<=doc.numPages;i++){
   check();onProgress('Reading PDF page '+i+' of '+doc.numPages);
   const page=await doc.getPage(i);
   try{
    const text=await page.getTextContent({includeMarkedContent:false});
    let body='',prev=null;
    for(const item of text.items){
     if(typeof item.str!=='string')continue;
     const x=item.transform?.[4],y=item.transform?.[5];
     if(prev&&Number.isFinite(y)&&Number.isFinite(prev.y)&&Math.abs(y-prev.y)>Math.max(2,Math.abs(item.height||0)*.6)&&!body.endsWith('\n'))body+='\n';
     else if(prev&&body&&!/\s$/.test(body)&&item.str&&!/^\s/.test(item.str)&&Number.isFinite(x)&&Number.isFinite(prev.end)&&x-prev.end>Math.max(1,Math.abs(item.height||0)*.12))body+=' ';
     body+=item.str;if(item.hasEOL)body+='\n';
     prev={y,end:Number.isFinite(x)?x+(item.width||0):null};
    }
    body=body.trim();if(body){extracted++;pages.push('[PDF page '+i+']\n'+body)}else pages.push('[PDF page '+i+' — no extractable text; blank or image-only]');
   }finally{page.cleanup()}
  }
  if(!extracted)throw Error('This PDF has no readable text layer. Scanned or image-only PDFs need OCR before import.');
  return pages.join('\n\n');
 }catch(error){
  if(signal?.aborted)throw Error('PDF import stopped.');
  if(error?.name==='PasswordException'||error?.code===1||error?.code===2)throw Error('Password-protected PDF: unlock it locally before import.');
  throw error;
 }finally{signal?.removeEventListener('abort',abort);await task.destroy().catch(()=>{})}
}
globalThis.CivweavePdfSourceReaderV1=Object.freeze({VERSION,BASE,extract});
})();