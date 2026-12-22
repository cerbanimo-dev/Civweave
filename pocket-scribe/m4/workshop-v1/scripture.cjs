'use strict';
// Match normalized words but keep offsets into the user's original UTF-16 text.
function createScripture([names,rows,entries]){
 const dictionary=Object.create(null);
 for(const [id,[lemma,latin,origin,meaning,gloss]] of Object.entries(entries))
  dictionary[id]={lemma,latin,origin,meaning,gloss};
 const aliases=new Map(),referenceIndex=new Map();
 const key=s=>s.toLowerCase().replace(/[.\s]/g,'');
 for(const [i,name] of names.entries())aliases.set(key(name),i);
 const short='Gen Ex Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Est Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mk Lk Jn Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1Jn 2Jn 3Jn Jude Rev'.split(' ');
 short.forEach((s,i)=>aliases.set(key(s),i));
 for(const [name,i] of Object.entries({psalm:18,psa:18,songofsolomon:21,mt:39,jhn:42,rev:65}))aliases.set(name,i);
 const tokens=s=>Array.from(s.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu),m=>({
  start:m.index,end:m.index+m[0].length,surface:m[0],key:m[0].toLowerCase().replace(/’/g,"'")
 }));
 const normalize=s=>tokens(s).map(x=>x.key).join(' ');
 const index=rows.map(([b,ch,v,tagged],i)=>{
  const reference=names[b]+' '+ch+':'+v;
  referenceIndex.set(reference,i);
  const text=tagged.replace(/\[[^\]]+\]/g,'');
  return {b,ch,v,reference,text,tagged,normalized:normalize(text)};
 });
 function expand(i){
  const {reference,text,tagged}=index[i];
  const words=[];let pos=0;
  for(const part of tagged.split(' ')){
   const at=part.indexOf('['),surface=at<0?part:part.slice(0,at);
   const codes=at<0?[]:part.slice(at+1,-1).split(',').filter(code=>/^[GH]\d+$/.test(code));
   for(const t of tokens(surface))words.push({...t,start:t.start+pos,end:t.end+pos,codes});
   pos+=surface.length+1;
  }
  return {reference,text,words,edition:'KJV'};
 }
 function search(input,limit=30){
  const query=input.trim(),ref=query.match(/^([1-3]?\s*[a-z. ]+?)\s*(\d+)(?:\s*:\s*(\d+)(?:\s*[-–]\s*(\d+))?)?$/i);
  const n=normalize(query);
  if(!n)return [];
  const hits=[];
  for(let i=0;i<index.length;i++){
   const x=index[i];
   if(ref?x.b===aliases.get(key(ref[1]))&&x.ch===+ref[2]&&(!ref[3]||(x.v>=+ref[3]&&x.v<=+(ref[4]||ref[3]))):(' '+x.normalized+' ').includes(' '+n+' '))hits.push(expand(i));
   if(hits.length>=(ref?176:limit))break;
  }
  return hits;
 }
 let corpus,locations;
 function locate(phrase){
  if(!corpus){
   let offset=1;
   locations=index.map(x=>{const start=offset;offset+=x.normalized.length+2;return start;});
   corpus=' '+index.map(x=>x.normalized).join('  ')+' ';
  }
  const term=' '+phrase+' ',at=corpus.indexOf(term);
  if(at<0||corpus.indexOf(term,at+1)>=0)return null;
  let lo=0,hi=index.length;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(locations[mid]<=at+1)lo=mid;else hi=mid;}
  const prefix=index[lo].normalized.slice(0,at+1-locations[lo]);
  return [lo,prefix?prefix.trim().split(' ').length:0];
 }
 // Index five-word windows by bucket. Verify the actual words after every
 // lookup, including collisions. Short complete verses use their own map.
 let heads,next,positions,shortVerses;
 function bucket(parts,i){
  let n=0;
  for(let j=i;j<i+5;j++){
   const word=parts[j];
   for(let c=0;c<word.length;c++)n=Math.imul(n,31)+word.charCodeAt(c)|0;
   n=Math.imul(n,31)+32|0;
  }
  return (n^(n>>>16))&0xfffff;
 }
 function prepare(){
  heads=new Uint32Array(1<<20);
  shortVerses=new Map();
  const size=1+index.reduce((total,row)=>total+Math.max(0,row.normalized.split(' ').length-4),0);
  next=new Uint32Array(size);positions=new Uint32Array(size);
  let n=0;
  index.forEach(({normalized},i)=>{
   const parts=normalized.split(' ');
   if(parts.length<5)shortVerses.set(normalized,shortVerses.has(normalized)?-1:i);
   for(let j=0;j+5<=parts.length;j++){
    const h=bucket(parts,j);
    positions[++n]=(i<<10)|j;
    next[n]=heads[h];heads[h]=n;
   }
  });
 }
 function detect(text){
  const source=tokens(text),out=[],keys=source.map(t=>t.key);
  if(!source.length)return out;
  if(!heads)prepare();
  for(const m of text.matchAll(/["“]([^"“”]{5,1500})["”]/gu)){
   const hit=identify(m[1]);
   if(!hit)continue;
   const shift=m.index+1;
   out.push({...hit,start:shift+hit.start,end:shift+hit.end,
    words:hit.words.map(w=>({...w,start:shift+w.start,end:shift+w.end}))});
  }
  for(let i=0;i<keys.length;i++){
   if(out.some(hit=>hit.start<=source[i].start&&hit.end>source[i].start))continue;
   let best=-1,offset=0,count=0,ambiguous=false;
   if(i+5<=keys.length){
    for(let p=heads[bucket(keys,i)];p;p=next[p]){
     const j=positions[p]>>>10,k=positions[p]&1023;
     const parts=index[j].normalized.split(' ');
     let n=0;while(k+n<parts.length&&keys[i+n]===parts[k+n])n++;
     if(n<5)continue;
     if(n>count){count=n;best=j;offset=k;ambiguous=false;}
     else if(n===count)ambiguous=true;
    }
   }
   if(!count){
    for(let n=Math.min(4,keys.length-i);n>=2;n--){
     const id=shortVerses.get(keys.slice(i,i+n).join(' '));
     if(id>=0){best=id;count=n;break;}
    }
   }
   if(best<0||ambiguous)continue;
   const hit=link(source.slice(i,i+count),expand(best),offset);
   if(!out.some(x=>x.start<hit.end&&x.end>hit.start))out.push(hit);
   i+=count-1;
  }
  return out.sort((a,b)=>a.start-b.start);
 }
 function link(words,v,offset){
  return {start:words[0].start,end:words.at(-1).end,reference:v.reference,edition:'KJV',
   words:words.map((t,i)=>({...t,codes:v.words[i+offset]?.codes||[]}))};
 }
 function identify(text,ref){
  const words=tokens(text),phrase=words.map(t=>t.key).join(' ');
  if(!phrase)return null;
  const id=referenceIndex.get(ref);
  if(id!==undefined&&index[id].normalized===phrase)return link(words,expand(id),0);
  const found=words.length>=3&&locate(phrase);
  return found?link(words,expand(found[0]),found[1]):null;
 }
 return {dictionary,search,detect,identify,tokens};
}
if(typeof module!=='undefined')module.exports=createScripture;
