// Fixed QR v4-L, byte mode, mask zero; opaque 256-bit pairing codes only.
export function pairingMatrix(code){
 if(typeof code!=='string'||!/^[a-f0-9]{64}$/.test(code))throw Error('Invalid pairing code');
 const n=33,m=Array.from({length:n},()=>Array(n).fill(null));
 const set=(x,y,v)=>{if(x>=0&&y>=0&&x<n&&y<n)m[y][x]=!!v;};
 const bits=[];const append=(v,len)=>{for(let i=len-1;i>=0;i--)bits.push((v>>>i)&1);};
 append(4,4);append(code.length,8);for(const c of code)append(c.charCodeAt(0),8);
 append(0,4);while(bits.length%8)bits.push(0);
 for(let i=0;bits.length<640;i++)append(i%2?17:236,8);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 const mul=(x,y)=>{let z=0;while(y){if(y&1)z^=x;y>>>=1;x<<=1;if(x&256)x^=0x11d;}return z;};
 let gen=[1],root=1;
 for(let i=0;i<20;i++){const g=Array(gen.length+1).fill(0);for(let j=0;j<gen.length;j++){g[j]^=gen[j];g[j+1]^=mul(gen[j],root);}gen=g;root=mul(root,2);}
 const rem=[...data,...Array(20).fill(0)];
 for(let i=0;i<data.length;i++){const v=rem[i];for(let j=0;j<gen.length;j++)rem[i+j]^=mul(gen[j],v);}
 const words=[...data,...rem.slice(-20)];
 for(const [cx,cy] of [[3,3],[29,3],[3,29]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}
 for(let i=8;i<n-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(26+x,26+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 const format=0x77c4,fb=i=>((format>>>i)&1)!==0;
 for(let i=0;i<6;i++)set(8,i,fb(i));
 set(8,7,fb(6));set(8,8,fb(7));set(7,8,fb(8));
 for(let i=9;i<15;i++)set(14-i,8,fb(i));
 for(let i=0;i<8;i++)set(n-1-i,8,fb(i));
 for(let i=8;i<15;i++)set(8,n-15+i,fb(i));
 set(8,n-8,true);
 let k=0;
 for(let right=n-1;right>=1;right-=2){if(right===6)right=5;
  for(let v=0;v<n;v++){const y=((right+1)&2)===0?n-1-v:v;
   for(let j=0;j<2;j++){const x=right-j;if(m[y][x]!==null)continue;
    const b=k<words.length*8?((words[k>>>3]>>>(7-(k&7)))&1):0;
    set(x,y,b^(((x+y)%2)===0?1:0));k++;
   }
  }
 }
 if(k!==807||m.some(row=>row.includes(null)))throw Error('QR layout incomplete');
 return m;
}
export function paintPairingQr(canvas,code){
 const m=pairingMatrix(code),scale=7,border=4;canvas.width=canvas.height=(m.length+2*border)*scale;
 const c=canvas.getContext('2d');if(!c)throw Error('QR canvas unavailable');
 c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#000';
 m.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)c.fillRect((x+border)*scale,(y+border)*scale,scale,scale);}));
}
