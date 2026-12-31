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
  if(['checkout','ordered','guest','request','track','queue','view','resolve'].includes(action))return guest(request,env,action)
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


// Only the data needed to reproduce a print edition crosses this boundary.
const bounds=[67,34,29,29,28,28,31,35,31,23,28,29,24,22,32,17,19,29,23,22,31,36,22,25,23,29,23,28,24,25,28,31,29,29,32,31,20,22,23,22,21,26,30,24,27,36,28,27,29,30,23,24,24,20,24,26,26,31,26,29,30,31,32,33,23,21,22,27,18,23,27,21,33,31,30,28,32,33,13,15,14,14,14]
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const row=(a,n)=>Array.isArray(a)&&a.length===n
function validPrint(o){
  if(!o||o.v!==1||Object.keys(o).length!==6||!int(o.back,78,82)||!int(o.copies,1,99)||
     !['cards','all'].includes(o.kind)||!row(o.edition,4)||!Array.isArray(o.art)||o.art.length>79)return false
  const [name,dedication,cloth,scale]=o.edition
  if(typeof name!=='string'||name.length>44||typeof dedication!=='string'||dedication.length>180||
     !['night','jade','wine','match'].includes(cloth)||!int(scale,3,5))return false
  const seen=new Set()
  for(const item of o.art){
    if(!row(item,3))return false
    const [k,paper,paint]=item
    if((!int(k,0,77)&&k!==o.back)||seen.has(k)||!int(paper,0,1)||!Array.isArray(paint)||paint.length>bounds[k])return false
    seen.add(k)
    const parts=new Set()
    for(const b of paint){
      if(!row(b,4)||!int(b[0],0,bounds[k]-1)||parts.has(b[0])||!int(b[1],0,31)||
         typeof b[2]!=='string'||!/^#[a-fA-F0-9]{6}$/.test(b[2])||!int(b[3],-100,100))return false
      parts.add(b[0])
    }
  }
  return true
}
async function guest(request,env,action){
  const db=env.TAROT_ORDERS,key=env.TAROT_INBOX_KEY
  const enabled=!!db&&typeof key==='string'&&key.length>=24&&new URL(request.url).origin===origin
  if(action==='guest')return json({enabled,offer,direct:enabled&&live(env)})
  if(!enabled)fail(503,'Print requests are unavailable. Share a proof link instead.')
  if(request.method!=='POST'||request.headers.get('Origin')!==origin||
    request.headers.get('Content-Type')!=='application/json')fail(403,'Studio requests only.')
  if(!['checkout','request','track'].includes(action)){
    const candidate=request.headers.get('X-Studio-Key')||''
    const hashes=await Promise.all([candidate,key].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))))
    const [a,b]=hashes.map(h=>new Uint8Array(h))
    let diff=0
    for(let i=0;i<a.length;i++)diff|=a[i]^b[i]
    if(diff)fail(403,'Check your studio inbox password.')
  }
  const limit=['checkout','request'].includes(action)?86000:2000
  if(!request.body||Number(request.headers.get('Content-Length'))>limit)fail(413,'Request too large.')
  const reader=request.body.getReader(),bytes=new Uint8Array(limit)
  let length=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    if(length+value.length>limit){await reader.cancel();fail(413,'Request too large.')}
    bytes.set(value,length);length+=value.length
  }
  let data
  try{data=JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)))}catch{}
  if(!data)fail(400,'Check the print request.')
  const ttl=14*86400,prefix='print-v1:'
  if(action==='request'||action==='checkout'){
    const direct=action==='checkout'
    let contact=''
    if(direct){
      if(!live(env))fail(503,'Online payment is unavailable. Refresh for other ways to order.')
      if(!validPrint(data.order)||data.order.copies>offer.max||data.expected!==totalFor(data.order))fail(409,'The price or selection changed. Refresh and review the total.')
      data=data.order
    }else if(data.order){
      contact=data.contact
      if(typeof contact!=='string'||contact.length>254||(contact&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)))fail(400,'Please check your email.')
      data=data.order
    }
    if(!validPrint(data)||enc.encode(JSON.stringify(data)).length>85000)fail(400,'Check your deck, colours and copy count.')
    const ip=request.headers.get('CF-Connecting-IP')
    if(ip){
      const digest=await crypto.subtle.digest('SHA-256',enc.encode(key+'|'+ip+'|'+Math.floor(now()/86400)))
      const bucket=(direct?'pay:':'slow:')+btoa(String.fromCharCode(...new Uint8Array(digest)))
      if(await db.get(bucket))fail(429,'Please wait a minute before sending another request.')
      await db.put(bucket,'1',{expirationTtl:60})
    }
    const ticket=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
    const created=now(),record={created,expires:created+ttl,state:'waiting',kind:data.kind,copies:data.copies}
    if(direct){
      const sale=await createSale(env,data,ticket)
      const keep=90*86400
      record.state='checkout';record.expires=created+keep
      const {link,...payment}=sale
      await db.put(prefix+ticket,JSON.stringify({...record,order:data,...payment}),{expirationTtl:keep,metadata:record})
      return json({ticket,url:link},201)
    }
    await db.put(prefix+ticket,JSON.stringify({...record,order:data,contact}),{expirationTtl:ttl,metadata:record})
    return json({ticket,...record},201)
  }
  if(action==='queue'){
    const result=await db.list({prefix,limit:50,cursor:data.cursor||undefined})
    const items=result.keys.map(k=>({ticket:k.name.slice(prefix.length),...k.metadata}))
    return json({items,cursor:result.list_complete?null:result.cursor})
  }
  const ticket=data.ticket
  if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))fail(400,'Invalid tracking code.')
  const k=prefix+ticket,r=await db.get(k,'json')
  if(!r||r.expires<=now())fail(404,'Request unavailable. For a new request, wait a minute and refresh.')
  if(r.session){
    if(action==='resolve')fail(409,'Paid checkouts have a separate fulfilment process.')
    const payment=await inspectSale(env,ticket,r)
    if(action==='track')return json({...payment,expires:r.expires,kind:r.kind,copies:r.copies})
    if(!['paid','ordered'].includes(payment.state))fail(409,'Payment has not been verified.')
    if(action==='ordered'){
      if(data.ref!==r.ref)fail(400,'Check the order reference.')
      if(payment.state!=='ordered')await db.put('ordered:'+ticket,'1',{expirationTtl:Math.max(60,r.expires-now())})
      return json({state:'ordered'})
    }
    if(action==='view')return json({order:r.order,ref:r.ref})
  }
  if(action==='track')return json({state:r.state,url:r.url,expires:r.expires,kind:r.kind,copies:r.copies})
  if(action==='view'){
    if(!r.order)fail(410,'This proof has been removed.')
    return json({order:r.order,...(r.contact?{contact:r.contact}:{})})
  }
  if(action==='resolve'){
    if(r.state==='closed'||r.expires-now()<61)fail(410,'Request closed or expiring.')
    if(!['ready','closed'].includes(data.state))fail(400,'Invalid action.')
    if(data.state==='ready'){
      if(typeof data.url!=='string'||!/^https:\/\/www\.thegamecrafter\.com\/(?:games|cart)\/[a-z0-9_-]{3,180}\/?$/i.test(data.url))fail(400,'Use a direct Game Crafter game or cart link.')
      r.url=data.url
    }else{delete r.order;delete r.url;delete r.contact}
    r.state=data.state
    const {order,url,contact,...metadata}=r
    await db.put(k,JSON.stringify(r),{expirationTtl:r.expires-now(),metadata})
    return json({state:r.state})
  }
  fail(404,'Unknown action.')
}


// Retail prices in USD cents. An unconfigured deployment only accepts estimates.
const offer={cards:4400,all:5900,shipping:895,max:5}
function live(env){
 return /^rk_live_[a-zA-Z0-9]{16,}$/.test(env.TAROT_STRIPE_KEY||'')
}
const totalFor=o=>offer[o.kind]*o.copies+offer.shipping
const hosted=url=>typeof url==='string'&&url.startsWith('https://checkout.stripe.com/')
async function stripe(env,suffix,form,attempt){
 if(!live(env))fail(503,'Checkout is offline. No new payment has been requested.')
 const headers={Authorization:'Bearer '+env.TAROT_STRIPE_KEY,'Stripe-Version':'2026-12-16.endive'}
 if(form)headers['Idempotency-Key']='tarot-'+attempt
 const response=await fetch('https://api.stripe.com/v1/checkout/sessions'+suffix,{
  method:form?'POST':'GET',headers,body:form,redirect:'error',signal:AbortSignal.timeout(15000)
 }).catch(()=>null)
 const s=await response?.json().catch(()=>null)
 if(!response?.ok||!s?.livemode||!/^cs_live_[a-zA-Z0-9]+$/.test(s?.id))fail(502,'Stripe could not confirm this checkout. Please try again or contact the studio.')
 return s
}
async function createSale(env,order,ticket){
 const unit=offer[order.kind],label=order.kind==='all'?'Boxed set with 40-page guide':'78-card deck'
 const ref='LT-'+ticket.slice(0,12).toUpperCase()
 const fields=new URLSearchParams({
  mode:'payment','payment_method_types[0]':'card',client_reference_id:ref,
  'payment_intent_data[metadata][order]':ref,'metadata[order]':ref,
  'payment_intent_data[description]':'Living Tarot · '+ref+' · '+label,
  'line_items[0][price_data][currency]':'usd',
  'line_items[0][price_data][product_data][name]':'Living Tarot · '+label,
  'line_items[0][price_data][unit_amount]':unit,'line_items[0][quantity]':order.copies,
  'line_items[0][price_data][tax_behavior]':'exclusive',
  'shipping_address_collection[allowed_countries][0]':'US',
  'shipping_options[0][shipping_rate_data][type]':'fixed_amount',
  'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'usd',
  'shipping_options[0][shipping_rate_data][fixed_amount][amount]':offer.shipping,
  'shipping_options[0][shipping_rate_data][display_name]':'US standard shipping',
  'shipping_options[0][shipping_rate_data][tax_behavior]':'exclusive',
  'automatic_tax[enabled]':'true',
  success_url:base+'desk#'+ticket,cancel_url:base+'desk#'+ticket
 })
 const s=await stripe(env,'',fields,ticket)
 if(!hosted(s.url)||s.client_reference_id!==ref||s.amount_subtotal!==unit*order.copies||s.currency!=='usd'||s.status!=='open')fail(502,'Please refresh the price before paying.')
 return {session:s.id,ref,subtotal:unit*order.copies,shipping:offer.shipping,link:s.url}
}
// Each checkout gets an immutable proof. Verify against Stripe on return and in
// the inbox even if the buyer closed their tab. Never accept client payment flags.
async function inspectSale(env,ticket,r){
 const s=await stripe(env,'/'+r.session)
 if(s.id!==r.session||s.client_reference_id!==r.ref||s.mode!=='payment'||s.currency!=='usd'||s.amount_subtotal!==r.subtotal)fail(409,'Payment details need review. Contact the studio before retrying.')
 const state=s.status==='expired'?'expired':s.status==='open'?'checkout':s.payment_status==='paid'&&s.status==='complete'?'paid':'processing'
 if(state==='paid'){
  if(s.total_details?.amount_shipping!==r.shipping||s.amount_total!==r.subtotal+r.shipping+s.total_details?.amount_tax||
     !int(s.amount_total,1,99999999)||s.collected_information?.shipping_details?.address?.country!=='US')fail(409,'Please have the studio verify your payment and address.')
 }
 const result={state,ref:r.ref,subtotal:r.subtotal,shipping:r.shipping}
 if(state==='checkout'&&hosted(s.url))result.url=s.url
 if(state==='paid'){
  result.total=s.amount_total
  if(await env.TAROT_ORDERS.get('ordered:'+ticket))result.state='ordered'
 }
 return result
}
