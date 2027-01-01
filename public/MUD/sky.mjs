// An independent canvas renderer consumes the same projection as the text UI.
export function paint(container,scene){
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=400;container.replaceChildren(canvas);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.scale(2,2);
  let seed=scene.id.split('').reduce((n,c)=>n*13+c.charCodeAt(0),5);
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const wild=scene.light==='In-Between',stress=['On edge','Overwhelmed'].includes(scene.perception.frame);
  const tone=stress?'#f58b86':wild?'#69ecd9':'#ffd296';
  const sky=ctx.createLinearGradient(0,0,0,200);
  sky.addColorStop(0,'#111832');sky.addColorStop(.48,stress?'#78345f':wild?'#286a7c':'#535183');sky.addColorStop(.78,tone);sky.addColorStop(1,'#091522');
  ctx.fillStyle=sky;ctx.fillRect(0,0,720,200);
  const x=498+Math.floor(rnd()*40),y=102;
  function orb(a,b,r,c,solid=true){
    ctx.beginPath();ctx.arc(a,b,r,0,7);ctx.fillStyle=c;ctx.strokeStyle=c;
    if(solid)ctx.fill();else ctx.stroke();
  }
  for(let i=0;i<270;i++)orb(720*rnd(),rnd()*130,.2+rnd()*.8,'#fffad983');
  ctx.lineWidth=.5;
  const light=ctx.createRadialGradient(x,y,5,x,y,191);
  light.addColorStop(0,tone);light.addColorStop(.3,tone+'7a');light.addColorStop(1,tone+'00');
  orb(x,y,191,light);orb(x,y,56,tone);orb(x,y,63,'#fff9d3',false);orb(x,y,78,'#fff8cc85',false);
  for(let i=0;i<36;i++){
    ctx.save();ctx.translate(x,y);ctx.rotate(i*Math.PI/18);
    ctx.fillStyle='#ffffcc99';ctx.fillRect(-.5,66,1,i%3?3:10);ctx.restore();
  }
  for(let layer=0;layer<4;layer++){
    const base=133+layer*16,ink=['#34365372','#293153b5','#14233bed','#0a1525'][layer];
    ctx.fillStyle=ink;
    for(let j=0;j<740;j+=5){
      const b=base+Math.sin(j/40+layer)*11-Math.abs(j-x)*.08;
      const h=6+rnd()*(layer*9+18);
      ctx.fillRect(j,b,6,200-b);
      if(wild||layer>1){
        ctx.beginPath();ctx.moveTo(j-6,b+4);ctx.lineTo(j+1,b-h);ctx.lineTo(j+8,b+4);ctx.fill();
      }else{
        ctx.fillRect(j,b-h,12,h+4);
        if(rnd()<.5){ctx.fillStyle='#ffdf998c';ctx.fillRect(j+1,b-h+4,1,2);ctx.fillStyle=ink;}
      }
    }
  }
  if(scene.id==='class'||scene.id==='window'){
    ctx.fillStyle='#0a1121ad';
    for(const j of [128,352,644])ctx.fillRect(j,0,9,200);
    ctx.fillRect(0,28,720,5);
    ctx.fillRect(0,168,720,34);
  }
  // A familiar at the threshold, with a curled tail.
  ctx.save();ctx.translate(x,153);ctx.fillStyle='#091424';ctx.strokeStyle='#091424';
  ctx.fill(new Path2D('M-14 2 Q-16 -13 -6 -24 L-9 -38 L-3 -33 L4 -33 L10 -39 L8 -24 Q16 -9 12 2Z'));
  orb(-3,-28,1.2,'#a6fcf3');orb(4,-28,1.2,'#ffdf83');
  ctx.strokeStyle='#091424';ctx.lineWidth=4;ctx.lineCap='round';ctx.stroke(new Path2D('M7 -2 Q33 3 31 -13 Q30 -18 26 -15'));
  ctx.restore();
  for(let i=0;i<55;i++)orb(720*rnd(),80+rnd()*120,rnd()*1.5,tone+'ad');
}
