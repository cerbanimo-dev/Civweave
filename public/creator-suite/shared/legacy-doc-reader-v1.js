(()=>{
'use strict';
// Word 97–2003 binary import: MS-CFB sector chains and MS-DOC CLX piece table.
// Read-only. No macros, embedded objects, or external references are executed.
const FREE=0xffffffff,END=0xfffffffe,FAT=0xfffffffd,DIF=0xfffffffc,MAX=256*1024*1024;
const fail=message=>{throw Error('Legacy Word DOC: '+message)};
const signature=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
function cfb(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<512||!signature.every((v,i)=>bytes[i]===v))fail('not a binary Word compound document.');
 if(bytes.length>MAX)fail('file exceeds the device-safe 256 MiB binary parser limit.');
 const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=p=>h.getUint16(p,true),u32=p=>h.getUint32(p,true);
 const major=u16(26),shift=u16(30),miniShift=u16(32),sectorSize=2**shift,miniSize=2**miniShift;
 if(u16(28)!==0xfffe||!((major===3&&shift===9)||(major===4&&shift===12))||miniShift!==6||bytes.length<sectorSize||bytes.length%sectorSize!==0)fail('invalid compound-file header.');
 const count=bytes.length/sectorSize-1,cutoff=u32(56),numFat=u32(44),numMini=u32(64),numDif=u32(72),firstDir=u32(48);
 if(cutoff!==4096||!numFat||numFat>count||numMini>count||numDif>count)fail('invalid allocation counts.');
 const sector=id=>{if(!Number.isInteger(id)||id<0||id>=count)fail('invalid sector reference.');const start=(id+1)*sectorSize;return bytes.subarray(start,start+sectorSize)};
 const words=data=>{const d=new DataView(data.buffer,data.byteOffset,data.byteLength),a=[];for(let i=0;i<data.length;i+=4)a.push(d.getUint32(i,true));return a};
 const fatIds=[],fatSet=new Set(),difSet=new Set();
 const addFat=id=>{if(id===FREE)return;if(id>=count||fatSet.has(id)||difSet.has(id)||fatIds.length>=numFat)fail('invalid or duplicate FAT sector.');fatIds.push(id);fatSet.add(id)};
 for(let i=0;i<109;i++)addFat(u32(76+4*i));
 let next=u32(68);for(let i=0;i<numDif;i++){
  if(next>=count||difSet.has(next)||fatSet.has(next))fail('invalid DIFAT chain.');
  difSet.add(next);const a=words(sector(next));next=a.pop();for(const id of a)addFat(id);
 }
 if(fatIds.length!==numFat||(numDif?next!==END:next!==END&&next!==FREE))fail('incomplete FAT.');
 const table=[];for(const id of fatIds)table.push(...words(sector(id)));
 if(table.length<count)fail('incomplete sector allocation table.');
 for(const id of fatIds)if(table[id]!==FAT)fail('invalid FAT marker.');
 for(const id of difSet)if(table[id]!==DIF)fail('invalid DIFAT marker.');
 function chain(first,allocation,maxCount,read,expected=null){
  if(expected===0){if(first!==END&&first!==FREE)fail('nonempty chain for zero-length stream.');return new Uint8Array(0)}
  const chunks=[],seen=new Set();let id=first,total=0;
  while(id!==END){
   if(id>=maxCount||id>=allocation.length||seen.has(id))fail('invalid or cyclic allocation chain.');
   seen.add(id);const data=read(id);total+=data.length;if(total>MAX||(expected!==null&&total>expected+data.length-1))fail('stream exceeds declared length.');
   chunks.push(data);id=allocation[id];
  }
  if(expected!==null&&total<expected)fail('truncated stream.');
  const out=new Uint8Array(expected??total);let at=0;for(const p of chunks){const chunk=p.subarray(0,out.length-at);out.set(chunk,at);at+=chunk.length}
  return out;
 }
 const big=(start,size=null)=>chain(start,table,count,sector,size);
 const dir=big(firstDir,major===4?u32(40)*sectorSize:null),d=new DataView(dir.buffer,dir.byteOffset,dir.byteLength),entries=[];
 const utf16=new TextDecoder('utf-16le',{fatal:true});
 for(let i=0;i+128<=dir.length;i+=128){
  const type=d.getUint8(i+66);if(!type){entries.push(null);continue}
  const n=d.getUint16(i+64,true);if(n<2||n>64||n%2||d.getUint16(i+n-2,true)!==0)fail('invalid directory name.');
  const name=utf16.decode(dir.subarray(i,i+n-2)),size=d.getUint32(i+120,true),high=d.getUint32(i+124,true);
  if((major===4&&high!==0)||size>MAX)fail('stream exceeds safe parser limit.');
  entries.push({name,type,start:d.getUint32(i+116,true),size,left:d.getUint32(i+68,true),right:d.getUint32(i+72,true),child:d.getUint32(i+76,true)});
 }
 const root=entries[0];if(root?.type!==5)fail('missing root storage.');
 const rootStreams=new Map(),visited=new Set(),stack=[root.child];
 while(stack.length){
  const id=stack.pop();if(id===FREE)continue;
  if(id>=entries.length||visited.has(id)||!entries[id])fail('invalid directory tree.');
  visited.add(id);const e=entries[id];stack.push(e.left,e.right);
  if(e.type===2){const key=e.name.toLowerCase();if(rootStreams.has(key))fail('duplicate root stream.');rootStreams.set(key,e)}
 }
 const miniTable=numMini?words(big(u32(60),numMini*sectorSize)):[];
 let miniRoot=null;
 function stream(name){
  const e=rootStreams.get(name.toLowerCase());if(!e)fail('missing '+name+' stream.');
  if(e.size>=cutoff)return big(e.start,e.size);
  if(e.size===0)return new Uint8Array(0);
  miniRoot??=big(root.start,root.size);
  const miniCount=Math.floor(miniRoot.length/miniSize);
  return chain(e.start,miniTable,miniCount,id=>miniRoot.subarray(id*miniSize,(id+1)*miniSize),e.size);
 }
 return{stream,has:name=>rootStreams.has(name.toLowerCase())};
}
function extract(bytes){
 const container=cfb(bytes);
 if(container.has('EncryptedPackage')||container.has('EncryptionInfo'))fail('password-protected documents must be unlocked first.');
 const word=container.stream('WordDocument'),w=new DataView(word.buffer,word.byteOffset,word.byteLength);
 if(word.length<154||w.getUint16(0,true)!==0xa5ec)fail('unsupported or malformed Word binary document.');
 const nFib=w.getUint16(2,true),flags=w.getUint16(10,true);
 if(flags&0x8100)fail('password-protected documents must be unlocked first.');
 if(nFib<0x00c1)fail('Word 6/95 and older files require conversion to DOCX or text.');
 const csw=w.getUint16(32,true),lw=34+csw*2;
 if(lw+2>word.length)fail('invalid file information block.');
 const cslw=w.getUint16(lw,true),rg=lw+2,pairs=rg+cslw*4;
 if(cslw<11||pairs+2>word.length)fail('invalid file information block.');
 const count=w.getUint16(pairs,true),base=pairs+2,clxPair=base+33*8;
 if(count<=33||base+count*8>word.length)fail('missing piece table.');
 const ccp=w.getUint32(rg+12,true),fc=w.getUint32(clxPair,true),length=w.getUint32(clxPair+4,true);
 if(!ccp)fail('no readable body text.');
 if(ccp>MAX/2)fail('document exceeds safe parser limit.');
 const table=container.stream(flags&0x0200?'1Table':'0Table'),t=new DataView(table.buffer,table.byteOffset,table.byteLength);
 if(!length||fc+length>table.length)fail('invalid piece table range.');
 let at=fc,end=fc+length;
 while(at<end&&table[at]===1){if(at+3>end)fail('truncated formatting record.');at+=3+t.getUint16(at+1,true)}
 if(at+5>end||table[at]!==2)fail('missing text piece table.');
 const lcb=t.getUint32(at+1,true);at+=5;
 if(lcb<16||(lcb-4)%12||at+lcb>end)fail('invalid text piece table.');
 const n=(lcb-4)/12,pcd=at+4*(n+1);
 if(t.getUint32(at,true)!==0||t.getUint32(at+4*n,true)<ccp)fail('incomplete body text coverage.');
 const chunks=[],wide=new TextDecoder('utf-16le',{fatal:true}),ansi=new TextDecoder('windows-1252');
 let covered=0;
 for(let i=0;i<n;i++){
  const cp=t.getUint32(at+4*i,true),cpNext=t.getUint32(at+4*(i+1),true);
  if(cpNext<=cp)fail('invalid text piece ordering.');
  if(cp>=ccp)break;
  const chars=Math.min(ccp,cpNext)-cp,raw=t.getUint32(pcd+8*i+2,true);
  if(raw&0x80000000)fail('invalid text offset.');
  const compressed=Boolean(raw&0x40000000),offset=(raw&0x3fffffff)/(compressed?2:1),size=chars*(compressed?1:2);
  if(!Number.isInteger(offset)||offset+size>word.length)fail('text piece exceeds WordDocument stream.');
  chunks.push((compressed?ansi:wide).decode(word.subarray(offset,offset+size)));covered+=chars;
 }
 if(covered!==ccp)fail('incomplete body text coverage.');
 // Word paragraph, line, tab, table cell and page break control characters.
 // Strip field delimiters and other non-printing codes; preserve their text.
 const result=chunks.join('').replace(/\r/g,'\n').replace(/[\x0b\x0c]/g,'\n').replace(/\x07/g,'\t').replace(/[\x00-\x06\x08\x0e-\x1f]/g,'');
 if(!result.trim())fail('no readable body text.');
 return result;
}
globalThis.CivweaveLegacyDocReaderV1=Object.freeze({extract,cfb});
})();