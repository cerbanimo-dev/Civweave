import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const base=new URL('../public/creator-suite/',import.meta.url);
for(const name of ['legacy-doc-reader-v1.js','pdf-source-reader-v1.js','source-file-reader-v1.js'])new Function(await readFile(new URL('shared/'+name,base),'utf8'))();
const reader=globalThis.CivweaveSourceFileReaderV1;
const doc=gunzipSync(Buffer.from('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','base64'));
const lockedPdf=gunzipSync(Buffer.from('H4sIAAAAAAAC/61VT4jcVBiH6ikLnjyIrPAuKzvobt7fvBcdtkySmXbZbTvsbLfCZiiZyZttymwyTTK6q6x/EKlYD4oIovjntIeKXhQv3kSwF0+CRbAgvXjQg9iTguKXzGwbO0IvDmRevn+/7/e99315C22vtUSWmbHw1utXPkAbepSk+XrQQyd0rNMg1yECDxQm/fGujnO0mIx0nCXjtK9rBkEYJb2LRr1umC2CKIgbxsqKoeOwUNOK2Qky3UoAwDyph0/rPOoHyGzG/SSM4h1knoviRpxFdxSng12NClCzM+7l+yMQNuGfTBawAFYlFaukcsEEVDOkCj7IPKXDKHCSPbQNMkbCFstUCgspTpaVshXqIrMdpEV1chKxoScVZqisrKBNJpZ2mvQ7Ogcos9gWc1PvQUmru8GOdqarO11XURcIAliSwzZCuLmZBnEJWegNdFRKG5wrpfBKKYXpVBKC09lMn07iqXd2RHQC4AZ5MEx2KhiigtEY5xeSFC1S5VMqfYa5jzHxmRQ+ldSnAjs1wEh1kEdJ7BVcF31M5dBnBMyMnvQpxz7jwmdiEks524AXcb73JOCBknLqY2KBrljhoQwC6BHuvdOv6f1nkjTM0CIIUPH/TQPOLRz3dVpgYsJ8SnARUnoxDpEM4CTv+NSi9JJfS0+Aih+ADZ8/50IMAAl8Ef7Ic8AdCBE+CRRiHZBAYZE1gAAYS9TK04XGvaj7MDKPQumQkzFgxIC+xYpc8LCnQJCAbgHFzSgf6qkzYENGXKyFo4UL5FrZQaMRjKTZCoZZtWms6iRGwxwqNTt5EIdBCt5nUN3m1CENy/YUbAi2HOY0PBcLppRQTDaYxA1bSiYsz25Kpyk8j1JmO8JqOg3hMgWN3EZLCtoZxtw8C4CUkJYnJeaK0aYtGlhKKhTG3GkxLi3cFA1uuVixlvSE21KO46qGhTmkaBFbAuAWIpUS5L9GeFzOnLkWQU9sI1a2e7c6MVklVM1WDwPa6Lirq0p4ul9OUGsIPTUVAGldxzv5BUSILICyHPp013jntQf/WP9766EXv/zlpWz+89q71y/lnRuLvz9w7IdrB6/85c9d/vnmVx+Nb3x8SA7X7ns+H/76oXrkinVA3x99On9/++21zz45nNv/4o3Hb377wvHv3fnv9o79eKvOvnm1fvmJbrP78mNzv73nPnw9unb161s//bnVH0RvHr8KRUzTT8vZS/XAwMg28O0fsoRgAg3QbZ0FX6TSEt/R2XRGR2x7RsfxrB+XeEZnW/JuHSHWTCyhtMIlT4NoqNPyLOBznu6PcmSVF4O56iFju076RCpiq0EvHASC9KiwbREqO+QEU8zZyr09usZC5aba+e+bamkJhRH0yV13FtCIBwkSE0obSZIjPnnvRM9q2PSyG4I0L0+BcKqMhYXmmZbxD4aRAFsqBwAA','base64'));
const result=await reader.read(new Blob([doc],{type:'application/msword'}),'book.doc');
assert.match(result,/CHAPTER ONE[\s\S]*The first scene is preserved\.[\s\S]*CHAPTER TWO[\s\S]*café and 雪\./);
await assert.rejects(()=>reader.read(new Blob([new Uint8Array(512)]),'malformed.doc'),/Legacy Word DOC/);
const lib=await import(new URL('vendor/pdfjs-6.5.438/pdf.mjs',base));
const assets=fileURLToPath(new URL('vendor/pdfjs-6.5.438/',base));
function makePdf(lines){
 const bodies=[null,'<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+lines.length+' /Kids ['+lines.map((_,i)=>(4+i*2)+' 0 R').join(' ')+'] >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(let i=0;i<lines.length;i++){
  const stream=lines[i]?'BT /F1 12 Tf 50 700 Td ('+lines[i]+') Tj ET':'';
  bodies.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
 }
 let s='%PDF-1.4\n',offsets=[0];
 for(let i=1;i<bodies.length;i++){offsets.push(s.length);s+=i+' 0 obj\n'+bodies[i]+'\nendobj\n'}
 const start=s.length;s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return new Blob([s],{type:'application/pdf'});
}
const progress=[],options={pdfRuntime:lib,assetBase:assets,onProgress:v=>progress.push(v)};
const text=await reader.read(makePdf(['First manuscript page','Last manuscript page']),'book.pdf',options);
assert.match(text,/\[PDF page 1\][\s\S]*First manuscript page[\s\S]*\[PDF page 2\][\s\S]*Last manuscript page/);
assert.equal(progress.length,2);
await assert.rejects(()=>reader.read(makePdf(['','']),'scan.pdf',options),/no readable text layer/);
await assert.rejects(()=>reader.read(new Blob([lockedPdf]),'protected.pdf',options),/Password-protected PDF/);
await assert.rejects(()=>reader.read(new Blob(['not a PDF']),'malformed.pdf',options));
assert.equal(lib.version,'6.5.438');
console.log('PASS: genuine legacy DOC Unicode text; real multi-page PDF extraction; blank/image-only, protected and malformed import rejection.');
