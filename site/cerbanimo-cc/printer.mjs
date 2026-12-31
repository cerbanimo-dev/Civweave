// Cerbanimo flagship only. Each user authorises their own printer account.
// The studio exports locally when credentials are absent or the browser is offline.
const origin='https://cerbanimo.cc'
const printer='https://www.thegamecrafter.com'
const base=origin+'/tarot/'
const lifetime=3600
const enc=new TextEncoder()
const headers={'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const id=v=>typeof v==='string'&&/^[a-z0-9_-]{1,160}$/i.test(v)
const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{...headers,...extra}})
const redirect=(where,cookie)=>new Response(null,{status:303,headers:{...headers,Location:where,'Set-Cookie':cookie}})
const nonce=()=>crypto.randomUUID()
const cookieName='__Host-ltPrint'
const cookie=(value,seconds=lifetime)=>cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+seconds
const now=()=>Math.floor(Date.now()/1000)
const fail=(status,message)=>{throw Object.assign(new Error(message),{publicStatus:status})}
async function cookieKey(secret){
  const input=await crypto.subtle.importKey('raw',enc.encode(secret),'HKDF',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(origin),info:enc.encode('living-tarot-cookie-v1')},input,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(session,key){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(session)))
  return cookie(btoa(String.fromCharCode(...iv,...new Uint8Array(data))),Math.max(0,session.until-now()))
}
async function read(request,key){
  const value=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))
  if(!value)return null
  try{
    const data=Uint8Array.from(atob(value.slice(cookieName.length+1)),c=>c.charCodeAt(0))
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12))
    const session=JSON.parse(new TextDecoder().decode(raw))
    return session.until>now()?session:null
  }catch{return null}
}
async function api(path,fields,session,method='POST'){
  const data=fields instanceof FormData?fields:new URLSearchParams(fields)
  const options={method,redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(45000)}
  if(session)options.headers.Cookie='session_id='+session
  if(method==='POST'){
    if(session)data.set('session_id',session)
    options.body=data
  }
  const response=await fetch(printer+'/api/'+path,options)
  const body=await response.json().catch(()=>null)
  if(!response.ok||!body||body.error)fail(502,'Printer declined the '+path.split('/')[0]+' step. Check My Creations for any partial draft before trying again.')
  return body.result??body
}
function checked(value){
  if(!id(value))fail(502,'The printer did not return the expected identifier. Review My Creations.')
  return value
}
async function designers(s){
  const result=await api('user/'+s.user+'/designers',{},s.sid,'GET')
  return (result.items||[]).filter(d=>id(d.id)).map(d=>({id:d.id,name:String(d.name||'My studio').slice(0,100)}))
}
async function imageBytes(request,box){
  const limit=box?32_000_000:8_000_000
  if(request.headers.get('Content-Type')!=='image/png'||Number(request.headers.get('Content-Length'))>limit||!request.body)fail(400,'Expected a print PNG.')
  const chunks=[],reader=request.body.getReader()
  let total=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    total+=value.byteLength
    if(total>limit){await reader.cancel();fail(413,'Image exceeds the upload limit.')}
    chunks.push(value)
  }
  const blob=new Blob(chunks,{type:'image/png'})
  if(blob.size<45)fail(400,'Incomplete PNG.')
  const header=new DataView(await blob.slice(0,26).arrayBuffer())
  if(header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||header.getUint32(8)!==13||
     header.getUint32(12)!==0x49484452||header.getUint32(16)!==(box?3000:900)||header.getUint32(20)!==(box?2475:1500)||
     header.getUint8(24)!==8||![2,6].includes(header.getUint8(25)))fail(400,'Check the print PNG size and colour mode.')
  return blob
}
async function upload(request,s,n){
  const j=s.order,box=n===79
  const label=n===0?'Back':n<=78?'Face '+String(n).padStart(2,'0'):box?'Box':'Page '+String(n-79).padStart(2,'0')
  const file=new FormData()
  const name=j.job+'-'+label+'.png'
  file.set('folder_id',j.folder);file.set('name',name);file.set('file',await imageBytes(request,box),name)
  const fid=checked((await api('file',file,s.sid)).id)
  const component=async(path,identity,values)=>{
    const data=await api(path,{name:'Living Tarot',game_id:j.game,quantity:1,identity,...values},s.sid)
    if(data.identity!==identity)fail(502,'The printer did not confirm the '+identity+' format. Check the existing draft.')
    return checked(data.id)
  }
  if(n===0)j.deck=await component('deck','TarotDeck',{back_id:fid})
  else if(n<=78)checked((await api('card',{deck_id:j.deck,quantity:1,face_id:fid,back_from:'Deck',name:label},s.sid)).id)
  else if(box)await component('tuckbox','TarotTuckBox90',{outside_id:fid})
  else{
    if(n===80)j.book=await component('booklet','TarotBooklet',{})
    const page=await api('bookletpage',{name:label,booklet_id:j.book,sequence_number:n-79,image_id:fid},s.sid)
    if(Number(page.sequence_number)!==n-79)fail(502,'Printer could not confirm page '+(n-79)+'. Check page order in My Creations.')
  }
  j.next++
}
async function handle({request,env,params}){
  const url=new URL(request.url),action=params.action
  const configured=url.origin===origin&&id(env.TGC_API_KEY_ID)&&!!env.TGC_PRIVATE_KEY
  if(!configured)return action==='status'?json({configured:false}):json({error:'Use manual print export for this site.'},503)
  const key=await cookieKey(env.TGC_PRIVATE_KEY),s=await read(request,key)
  if(request.method==='GET'){
    if(action==='connect'){
      if(request.headers.get('Sec-Fetch-Site')!=='same-origin')return json({error:'Connect from the studio.'},403)
      const state=nonce(),login=new URL(printer+'/sso')
      login.searchParams.set('api_key_id',env.TGC_API_KEY_ID)
      login.searchParams.set('postback_uri',base+'api/callback?state='+state)
      for(const p of ['view_my_account','view_my_designers','view_my_games','edit_my_games','view_my_files','edit_my_files'])login.searchParams.append('permission',p)
      return redirect(login.href,await seal({state,until:now()+600},key))
    }
    if(action==='callback'){
      const token=url.searchParams.get('sso_id')
      if(!s?.state||s.state!==url.searchParams.get('state')||!id(token))return json({error:'Sign-in expired or cancelled. Close this tab and reconnect from the studio.'},400)
      const result=await api('session/sso/'+token,{private_key:env.TGC_PRIVATE_KEY})
      return redirect(base+'connected.html',await seal({sid:checked(result.id),user:checked(result.user_id),until:now()+lifetime},key))
    }
    if(action==='status'){
      if(!s?.sid)return json({configured:true,connected:false})
      return json({configured:true,connected:true,designers:await designers(s),draft:s.order?{job:s.order.job,next:s.order.next,total:s.order.total}:null})
    }
    return json({error:'Method not allowed.'},405)
  }
  if(request.method!=='POST'||request.headers.get('Origin')!==origin)return json({error:'Studio requests only.'},403)
  if(action==='disconnect'){
    if(s?.sid)await api('session/'+s.sid,{},s.sid,'DELETE').catch(()=>{})
    return json({connected:false},200,{'Set-Cookie':cookie('',0)})
  }
  if(!s?.sid)return json({error:'Connect to The Game Crafter first.'},401)
  const reply=async value=>json(value,200,{'Set-Cookie':await seal(s,key)})
  const j=s.order
  if(action==='image'){
    const n=Number(url.searchParams.get('n'))
    if(!j||url.searchParams.get('job')!==j.job||!url.searchParams.has('n')||n!==j.next||n>=j.total)return json({error:'This upload is out of sequence. Review your printer draft.'},409)
    await upload(request,s,n)
    return reply({next:j.next})
  }
  if(!request.headers.get('Content-Type')?.startsWith('application/json')||Number(request.headers.get('Content-Length'))>2000)return json({error:'Expected order options.'},400)
  const data=await request.json().catch(()=>null)
  if(!data)return json({error:'Invalid order options.'},400)
  if(action==='start'){
    if(!['all','cards'].includes(data.kind)||!Number.isInteger(data.copies)||data.copies<1||data.copies>99||!id(data.designer))return json({error:'Check the order options.'},400)
    if(!(await designers(s)).some(d=>d.id===data.designer))return json({error:'Select your designer profile.'},400)
    const user=await api('user/'+s.user,{},s.sid,'GET')
    const folder=checked(user.root_folder_id)
    const job=nonce(),name='Living Tarot '+job.slice(0,8)
    const game=await api('game',{name,designer_id:data.designer},s.sid)
    s.order={job,game:checked(game.id),sku:id(game.sku_id)?game.sku_id:null,folder,copies:data.copies,total:data.kind==='all'?120:79,next:0}
    return reply({job,name})
  }
  if(action==='cart'){
    if(!j||data.job!==j.job||j.next!==j.total)return json({error:'Complete and proof your draft first.'},409)
    if(!j.cart){
      const sku=j.sku||checked((await api('game/'+j.game,{},s.sid,'GET')).sku_id)
      const cart=await api('cart',{api_key_id:env.TGC_API_KEY_ID,name:'Living Tarot'})
      const cartId=checked(cart.id)
      await api('cart/'+cartId+'/sku/'+sku,{quantity:j.copies},s.sid)
      j.cart=cartId
    }
    return reply({url:printer+'/cart/'+j.cart})
  }
  return json({error:'Unknown action.'},404)
}
export async function onRequest(context){
  try{return await handle(context)}
  catch(error){return json({error:error.publicStatus?error.message:'Printer connection interrupted. Check My Creations before retrying.'},error.publicStatus||502)}
}

