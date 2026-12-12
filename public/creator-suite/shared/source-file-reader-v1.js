(()=>{
'use strict';
// Read-only, local import. No archive entry is executed, mounted or written
// to a filesystem. Bound decompression independently of uploaded file size.
const decoder=new TextDecoder('utf-8',{fatal:true});
const MAX_ENTRY=128*1024*1024,MAX_EXPANDED=1024*1024*1024;
const ext=name=>String(name||'').toLowerCase().split('.').at(-1);
function supports(file){
 const type=String(file?.type||'').toLowerCase(),suffix=ext(file?.name);
 return type.startsWith('text/')||['txt','md','markdown','csv','tsv','json','srt','vtt','html','xml','fountain','fdx','tex','rst','org','yaml','yml','log','docx','epub','doc','pdf'].includes(suffix)||['application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','application/pdf'].includes(type);
}
const bytes=async(blob,start,end)=>new Uint8Array(await blob.slice(start,end).arrayBuffer());
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function cleanPath(name){
 if(!name||name.startsWith('/')||name.includes('\\')||name.includes('\0')||name.includes(':'))throw Error('Unsafe archive member name.');
 const parts=name.split('/');if(parts.some(x=>x==='..'||x==='.'))throw Error('Unsafe archive member path.');
 return name;
}
function relative(base,href){
 const decoded=decodeURIComponent(String(href||'').split('#')[0].split('?')[0]);
 if(!decoded||decoded.startsWith('/')||decoded.includes('\\')||decoded.includes(':')||decoded.includes('\0'))throw Error('Unsupported external or invalid EPUB reference.');
 const stack=base.split('/').slice(0,-1);
 for(const p of decoded.split('/')){if(!p||p==='.')continue;if(p==='..'){if(!stack.length)throw Error('EPUB reference escapes its archive.');stack.pop()}else stack.push(p)}
 return cleanPath(stack.join('/'));
}
let crcTable;
function crc32(b){if(!crcTable){crcTable=new Uint32Array(256);for(let i=0;i<256;i++){let n=i;for(let j=0;j<8;j++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;crcTable[i]=n>>>0}}
 let crc=0xffffffff;for(const x of b)crc=crcTable[(crc^x)&255]^(crc>>>8);return(crc^0xffffffff)>>>0;}
async function archive(blob){
 const tailStart=Math.max(0,blob.size-65557),tail=await bytes(blob,tailStart,blob.size),d=view(tail);
 let e=-1;for(let i=tail.length-22;i>=0;i--)if(d.getUint32(i,true)===0x06054b50&&i+22+d.getUint16(i+20,true)===tail.length){e=i;break}
 if(e<0)throw Error('Invalid ZIP document.');
 const count=d.getUint16(e+10,true),length=d.getUint32(e+12,true),offset=d.getUint32(e+16,true);
 if(d.getUint16(e+4,true)||d.getUint16(e+6,true)||d.getUint16(e+8,true)!==count||count===65535||length===0xffffffff||offset===0xffffffff||offset+length>tailStart+e||length>32*1024*1024)throw Error('Unsupported multi-part, ZIP64 or malformed document archive.');
 const directory=await bytes(blob,offset,offset+length),cd=view(directory),entries=new Map();
 let pos=0;for(let i=0;i<count;i++){
  if(pos+46>directory.length||cd.getUint32(pos,true)!==0x02014b50)throw Error('Invalid archive directory.');
  const flags=cd.getUint16(pos+8,true),method=cd.getUint16(pos+10,true),crc=cd.getUint32(pos+16,true),compressed=cd.getUint32(pos+20,true),size=cd.getUint32(pos+24,true),nameLength=cd.getUint16(pos+28,true),extra=cd.getUint16(pos+30,true),comment=cd.getUint16(pos+32,true),local=cd.getUint32(pos+42,true),end=pos+46+nameLength+extra+comment;
  if(end>directory.length||local+30>offset)throw Error('Invalid archive member.');
  const name=cleanPath(decoder.decode(directory.subarray(pos+46,pos+46+nameLength)));
  if(entries.has(name))throw Error('Duplicate archive member: '+name);
  entries.set(name,{name,flags,method,crc,compressed,size,local});pos=end;
 }
 let expanded=0;
 async function read(name){
  const x=entries.get(name);if(!x)throw Error('Missing document member: '+name);
  if(x.flags&1||![0,8].includes(x.method)||x.size>MAX_ENTRY||x.compressed>MAX_ENTRY||(x.method===0&&x.compressed!==x.size)||expanded+x.size>MAX_EXPANDED)throw Error('Encrypted, unsupported or unsafe archive entry: '+name);
  const header=await bytes(blob,x.local,x.local+30),h=view(header);
  if(header.length!==30||h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==x.method||h.getUint16(6,true)!==x.flags)throw Error('Invalid local archive header.');
  const nl=h.getUint16(26,true),xl=h.getUint16(28,true),start=x.local+30+nl+xl;
  if(start+x.compressed>offset||decoder.decode(await bytes(blob,x.local+30,x.local+30+nl))!==x.name)throw Error('Archive member mismatch.');
  const compressed=blob.slice(start,start+x.compressed);
  let result;
  if(x.method===0)result=new Uint8Array(await compressed.arrayBuffer());
  else{
   if(typeof DecompressionStream==='undefined')throw Error('This browser cannot decompress DOCX or EPUB; export as text or use a current browser.');
   let stream;try{stream=compressed.stream().pipeThrough(new DecompressionStream('deflate-raw'))}catch{throw Error('This browser cannot decompress DOCX or EPUB; export as text or use a current browser.')}
   const reader=stream.getReader(),chunks=[];let length=0;
   try{for(;;){const r=await reader.read();if(r.done)break;length+=r.value.byteLength;if(length>x.size||length>MAX_ENTRY)throw Error('Archive expansion exceeds declared size.');chunks.push(r.value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
   result=new Uint8Array(length);let at=0;for(const chunk of chunks){result.set(chunk,at);at+=chunk.length}
  }
  if(result.length!==x.size||crc32(result)!==x.crc)throw Error('Archive integrity check failed: '+name);
  expanded+=result.length;return decoder.decode(result);
 }
 return{read,has:name=>entries.has(name)};
}
function xml(text){
 if(/<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(text))throw Error('Custom XML entities are not supported.');
 // Strip external DTD declarations rather than allow an XML parser to fetch them.
 text=text.replace(/<!DOCTYPE\s+[^>]*>/gi,'');
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.getElementsByTagName('parsererror').length||doc.documentElement?.localName==='parsererror')throw Error('Malformed document XML.');
 return doc;
}
const all=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
function docxText(doc){
 return all(doc,'p').map(p=>{
  let out='';for(const n of Array.from(p.getElementsByTagName('*'))){
   if(n.namespaceURI!=='http://schemas.openxmlformats.org/wordprocessingml/2006/main'&&n.namespaceURI!=='http://purl.oclc.org/ooxml/wordprocessingml/main')continue;
   if(n.localName==='t')out+=n.textContent;else if(n.localName==='tab')out+='\t';else if(n.localName==='br'||n.localName==='cr')out+='\n';
  }return out
 }).join('\n\n');
}
function chapterText(doc){
 const body=all(doc,'body')[0]||doc.documentElement;let out='';
 const skip=new Set(['script','style','svg','head','nav','noscript']),blocks=new Set(['p','div','section','article','li','blockquote','h1','h2','h3','h4','h5','h6','tr','pre','br','hr']);
 function walk(node){if(node.nodeType===3||node.nodeType===4){out+=node.nodeValue;return}if(node.nodeType!==1)return;const tag=node.localName.toLowerCase();if(skip.has(tag))return;if(blocks.has(tag))out+='\n';for(const child of node.childNodes)walk(child);if(blocks.has(tag))out+='\n'}
 walk(body);return out.replace(/\r/g,'').replace(/\n[ \t]*\n(?:[ \t]*\n)+/g,'\n\n').trim();
}
async function read(file,name=file.name,options={}){
 const type=String(file.type||'').toLowerCase(),suffix=ext(name);
 if(suffix==='pdf'||type==='application/pdf'){
  if(!globalThis.CivweavePdfSourceReaderV1)throw Error('PDF reader unavailable. Reload Creator Suite.');
  return globalThis.CivweavePdfSourceReaderV1.extract(file,options);
 }
 if(suffix==='doc'||type==='application/msword'){
  if(file.size>256*1024*1024)throw Error('Legacy DOC exceeds the device-safe parser limit.');
  if(!globalThis.CivweaveLegacyDocReaderV1)throw Error('Legacy Word reader unavailable. Reload Creator Suite.');
  return globalThis.CivweaveLegacyDocReaderV1.extract(new Uint8Array(await file.arrayBuffer()));
 }
 if(suffix==='docx'||type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'){
  const zip=await archive(file),parts=[docxText(xml(await zip.read('word/document.xml')))];
  for(const member of ['word/footnotes.xml','word/endnotes.xml','word/comments.xml'])if(zip.has(member)){const value=docxText(xml(await zip.read(member)));if(value.trim())parts.push(member+'\n'+value)}
  const result=parts.join('\n\n');if(!result.trim())throw Error('No readable text in '+name);return result;
 }
 if(suffix==='epub'||type==='application/epub+zip'){
  const zip=await archive(file),container=xml(await zip.read('META-INF/container.xml')),opf=cleanPath(all(container,'rootfile')[0]?.getAttribute('full-path')||''),pkg=xml(await zip.read(opf)),manifest=new Map(all(pkg,'item').map(n=>[n.getAttribute('id'),n])),spine=all(pkg,'itemref'),parts=[];
  for(const item of spine){const info=manifest.get(item.getAttribute('idref'));if(!info)throw Error('EPUB spine references a missing item.');const mime=info.getAttribute('media-type');if(!['application/xhtml+xml','text/html','application/xml'].includes(mime))throw Error('EPUB contains an unsupported non-text spine item: '+mime);
   parts.push(chapterText(xml(await zip.read(relative(opf,info.getAttribute('href'))))));}
  const result=parts.join('\n\n');if(!result.trim())throw Error('No readable text in '+name);return result;
 }
 let result;
 try{result=decoder.decode(new Uint8Array(await file.arrayBuffer()))}catch{throw Error('Cannot read '+name+' as UTF-8. Export it as TXT or Markdown first.')}
 if(result.includes('\0'))throw Error('Cannot read binary source '+name+'.');
 if(suffix==='fdx'){
  const doc=xml(result);result=all(doc,'Paragraph').map(p=>all(p,'Text').map(t=>t.textContent).join('')).join('\n\n');
 }
 return result;
}
globalThis.CivweaveSourceFileReaderV1=Object.freeze({supports,read,archive,relative,crc32});
})();