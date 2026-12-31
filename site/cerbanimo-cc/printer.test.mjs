import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { onRequest } from './printer.mjs'

const origin='https://cerbanimo.cc'
const env={TGC_PRIVATE_KEY:'fixture-only-private',TGC_API_KEY_ID:'fixture-api-id'}
function call(action,options={},bindings=env){
  const request=new Request(origin+'/tarot/api/'+action,options)
  return onRequest({request,env:bindings,params:{action:action.split('?')[0]}})
}
const cookie=r=>r.headers.get('set-cookie').split(';')[0]
test('flagship includes the studio and keeps order endpoints out of offline storage',()=>{
  const load=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  assert.match(load('build.mjs'),/resolve\(output, 'tarot'\)/)
  const html=load('tarot/index.html')
  assert.match(html,/id="sendPrinter"/)
  assert.match(html,/id="packageDeck"/)
  assert.doesNotMatch(html,/TGC_PRIVATE_KEY|TGC_API_KEY_ID/)
  new vm.Script(html.split('<script>')[1].split('</script>')[0])
  assert.match(load('tarot/sw.js'),/api\//)
})
test('unconfigured site and cross-site requests never upload',async()=>{
  const s=await call('status',{},{});assert.equal((await s.json()).configured,false)
  assert.equal((await call('start',{method:'POST',headers:{Origin:'https://elsewhere.example'}})).status,403)
  assert.equal((await call('start',{method:'POST',headers:{Origin:origin}})).status,401)
  assert.equal((await call('callback?state=abc&sso_id=no')).status,400)
})
test('customer SSO, 120 ordered images and customer cart without approval or payment calls',async t=>{
  const requests=[]
  t.mock.method(globalThis,'fetch',async (u,init)=>{
    const path=new URL(u).pathname.slice(5)
    assert.equal(new URL(u).origin,'https://www.thegamecrafter.com')
    const body=init.body
    requests.push(path)
    let result={id:'id'+requests.length}
    if(path==='session/sso/single') {
      assert.equal(body.get('private_key'),env.TGC_PRIVATE_KEY)
      result={user_id:'user',id:'customerSession'}
    }else if(path==='user/user')result={root_folder_id:'folder'}
    else if(path==='user/user/designers')result={items:[{id:'artist',name:'My studio'}]}
    else if(path==='game')result={id:'game42',sku_id:'sku42'}
    else if(path==='deck'||path==='booklet'||path==='tuckbox')result.identity=body.get('identity')
    else if(path==='bookletpage')result.sequence_number=body.get('sequence_number')
    else if(path==='card')assert.equal(body.get('back_from'),'Deck')
    else if(path==='cart')result={id:'basket'}
    if(body)for(const key of body.keys())assert.doesNotMatch(key,/proofed|paid|published/)
    return Response.json({result})
  })
  const login=await call('connect',{headers:{'Sec-Fetch-Site':'same-origin'}})
  const url=new URL(login.headers.get('location'))
  assert.equal(url.origin,'https://www.thegamecrafter.com')
  const back=new URL(url.searchParams.get('postback_uri'))
  const auth=await call('callback'+back.search+'&sso_id=single',{headers:{cookie:cookie(login)}})
  assert.equal(auth.status,303)
  assert.match(auth.headers.get('set-cookie'),/HttpOnly/)
  assert.doesNotMatch(cookie(auth),/customerSession/)
  let jar=cookie(auth)
  async function post(action,obj){
    const raw=obj instanceof Uint8Array
    const res=await call(action,{method:'POST',headers:{Origin:origin,cookie:jar,'Content-Type':raw?'image/png':'application/json'},body:raw?obj:JSON.stringify(obj)})
    if(res.headers.has('set-cookie'))jar=cookie(res)
    const data=await res.json()
    assert.doesNotMatch(JSON.stringify(data),/customerSession|fixture-only-private/)
    return [res.status,data]
  }
  assert.equal((await post('start',{designer:'wrong',kind:'all',copies:1}))[0],400)
  let [status,order]=await post('start',{designer:'artist',kind:'all',copies:1})
  assert.equal(status,200)
  assert.equal((await post('cart',{job:order.job}))[0],409)
  assert.equal((await post('image?job='+order.job+'&n=0',new Uint8Array(40)))[0],400)
  for(let n=0;n<120;n++){
    const png=new Uint8Array(100)
    png.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82])
    const view=new DataView(png.buffer)
    view.setUint32(16,n===79?3000:900);view.setUint32(20,n===79?2475:1500)
    png[24]=8;png[25]=2
    const [code,msg]=await post('image?job='+order.job+'&n='+n,png)
    assert.equal(code,200,JSON.stringify(msg))
    assert.equal(msg.next,n+1)
    if(!n)assert.equal((await post('image?job='+order.job+'&n=0',png))[0],409)
  }
  const cart=(await post('cart',{job:order.job}))[1]
  assert.equal(cart.url,'https://www.thegamecrafter.com/cart/basket')
  assert.equal(requests.filter(x=>x==='card').length,78)
  assert.equal(requests.filter(x=>x==='bookletpage').length,40)
  assert.equal(requests.filter(x=>x==='tuckbox').length,1)
  assert.ok(requests.includes('cart/basket/sku/sku42'))
  assert.ok(!requests.some(x=>x.includes('payment')))
})


test('guest requests, private studio queue, tracked checkout and expiry', async()=>{
  const db=new Map()
  const bindings={TAROT_INBOX_KEY:'test-only-long-random-password',TAROT_ORDERS:{
    async get(k,type){const item=db.get(k);return item&&type==='json'?JSON.parse(item):item||null},
    async put(k,v,c){assert.ok(c.expirationTtl<=14*86400);db.set(k,v)},
    async delete(k){db.delete(k)},
    async list({prefix}){return {keys:[...db.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true}}
  }}
  const post=async (action,body,key='')=>call(action,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-Studio-Key':key},body:JSON.stringify(body)},bindings)
  const owner=(action,data={})=>post(action,data,bindings.TAROT_INBOX_KEY)
  const order={v:1,kind:'all',copies:1,back:78,edition:['Test','For you','match',3],art:[[0,1,[[1,0,'#ffffff',0]]]]}
  assert.equal((await call('guest',{},bindings)).status,200)
  assert.equal((await post('request',{...order,back:80,art:[[78,1,[]]]})).status,400)
  assert.equal((await post('request',{...order,personal:'private'})).status,400)
  assert.equal((await post('request',{...order,copies:-1})).status,400)
  const {ticket}=await (await post('request',order)).json()
  assert.match(ticket,/^[a-f0-9]{64}$/)
  assert.equal((await post('queue',{})).status,403)
  const q=await (await owner('queue')).json()
  assert.equal(q.items[0].ticket,ticket)
  assert.deepEqual((await (await owner('view',{ticket})).json()).order,order)
  const status=await (await post('track',{ticket})).json()
  assert.equal(status.state,'waiting')
  assert.equal(status.order,undefined)
  assert.equal((await post('resolve',{ticket,state:'closed'})).status,403)
  assert.equal((await owner('resolve',{ticket,state:'ready',url:'https://www.thegamecrafter.com.evil.invalid/cart/foo'})).status,400)
  const url='https://www.thegamecrafter.com/games/living-tarot-abcd'
  assert.equal((await owner('resolve',{ticket,state:'ready',url})).status,200)
  assert.equal((await (await post('track',{ticket})).json()).url,url)
  assert.equal((await owner('resolve',{ticket,state:'closed'})).status,200)
  assert.equal((await (await post('track',{ticket})).json()).state,'closed')
  assert.equal((await owner('view',{ticket})).status,410)
  const desk=readFileSync(new URL('tarot/desk.html',import.meta.url),'utf8')
  new vm.Script(desk.split('<script>')[1].split('</script>')[0])
})


test('the shipped proof importer and server validate the same printable fields',()=>{
  const load=p=>readFileSync(new URL(p,import.meta.url),'utf8')
  const studio=load('tarot/index.html'),server=load('printer.mjs')
  const rules=server.slice(server.indexOf('const bounds='),server.indexOf('async function guest('))
  assert.ok(studio.includes(rules))
  assert.match(studio,/if\(!isolated15\)try\{const v=localStorage/)
  assert.match(studio,/function persist\(\)\{if\(isolated15\)/)
  assert.match(studio,/id="send15"/)
  assert.doesNotMatch(studio,/TAROT_INBOX_KEY/)
  assert.equal(load('tarot/desk.html').includes('localStorage'),false)
})


test('reading room deals without replacement, snapshots artwork and respects private notes',()=>{
  const html=readFileSync(new URL('tarot/index.html',import.meta.url),'utf8')
  assert.match(html.slice(0,52000),/id="readDeck"/)
  const script=html.split('<script>')[1].split('</script>')[0]
  const rules=script.slice(script.indexOf('// Reading rules'),script.indexOf('// Reading interface'))
  const testRoom=vm.runInNewContext(rules+'\n;({shuffleDeck,spreads,lenses16,positions16})',{crypto})
  assert.equal(testRoom.lenses16.length,78)
  assert.equal(new Set(testRoom.lenses16.map(r=>r[1])).size,78)
  for(let i=0;i<35;i++){
    const ids=testRoom.shuffleDeck()
    assert.equal(ids.length,78)
    assert.equal(new Set(ids).size,78)
    assert.ok(ids.every(k=>Number.isInteger(k)&&k>=0&&k<78))
  }
  for(const s of testRoom.spreads){
    assert.ok(s.slots.every(slot=>testRoom.positions16[slot]))
    assert.ok(s.slots.length>=1&&s.slots.length<=10)
  }
  assert.ok(script.includes('if(!include)personal='))
  assert.ok(script.includes('paintedSVG(k,state)'))
  assert.ok(!rules.includes('fetch('))
})

// Run the shipped client with a small DOM fixture. No printer calls or local browser storage.
test('a reading uses the edited deck, its own journal snapshot, and opt-in notes',()=>{
 const html=readFileSync(new URL('tarot/index.html',import.meta.url),'utf8')
 const script=html.split('<script>')[1].split('</script>')[0]
 const nodes=new Map(),values=new Map()
 function el(id){
  if(!nodes.has(id))nodes.set(id,{
    tagName:'div',dataset:{},checked:false,value:'',textContent:'',clientWidth:390,clientHeight:421,children:[],
    classList:{toggle(){},add(){},remove(){}},style:{setProperty(){}},
    addEventListener(){},querySelector(){return null},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
    append(child){this.children.push(child)},click(){this.onclick?.()},showModal(){this.open=true},close(){this.open=false},
    querySelectorAll(){return [...this.innerHTML.matchAll(/<g data-part="([^"]+)"/g)].map(([,part])=>({dataset:{part},setAttribute(k,v){this[k]=v}}))}
  })
  return nodes.get(id)
 }
 el('card').outerHTML=html.match(/<svg [^>]*id="card"[\s\S]*?<\/svg>/)[0]
 const document={querySelector:el,getElementById:el,createElement:()=>el(Symbol()),addEventListener(){},querySelectorAll:s=>s==='#palette button'?el('palette').children:[]}
 const localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
 const ctx={document,window:{addEventListener(){},matchMedia:()=>({matches:true})},localStorage,crypto,URL,Blob,TextEncoder,structuredClone,assert,confirm:()=>true,setTimeout,clearTimeout}
 const verify=`
 copies.value='1'
 $('printDeck').click()
 assert.equal(step13,3)
 assert.equal($('total17').textContent,'$67.95')
 $('check13').checked=true
 $('cards17').click()
 assert.equal($('total17').textContent,'$52.95')
 assert.equal(check13.checked,false)
 $('plus17').click()
 assert.equal($('total17').textContent,'$96.95')
 $('minus17').click()
 assert.equal($('total17').textContent,'$52.95')
 $('proofClose').click()
 const originalIndex=index
 for(let k=0;k<78;k++){
   deck[k].intention='Hidden intention'
   deck[k].work.paint[partKeys[k][0]]={base:'#d83b39',index:0,tone:-36}
 }
 personal[0]='<hidden colour>'
 $('question16').value='A <b>question</b>'
 $('readDeck').click()
 $('deal16').click()
 const drawn=room16.current().cards[0]
 assert.equal(index,originalIndex)
 assert.equal(drawn.intention,'')
 assert.ok($('result16').innerHTML.includes('customised symbol'))
 assert.ok(!$('result16').innerHTML.includes('hidden colour'))
 assert.ok($('result16').innerHTML.includes('Focus on a painted symbol'))
 $('result16').onchange({target:{id:'symbol16',value:'0'}})
 assert.ok($('result16').innerHTML.includes('rInsight'))
 assert.ok($('result16').innerHTML.includes('class="inkDot"'))
 $('result16').onclick({target:{closest:()=>({dataset:{do:'base'}})}})
 assert.ok(!$('result16').innerHTML.includes('Focus on a painted symbol'))
 $('result16').onclick({target:{closest:()=>({dataset:{do:'base'}})}})
 assert.ok($('result16').innerHTML.includes('Focus on a painted symbol'))
 const doc=room16.output()
 assert.ok(doc.includes('A &lt;b&gt;question&lt;/b&gt;'))
 assert.ok(!doc.includes('Hidden intention')&&!doc.includes('hidden colour'))
 $('record16').click()
 deck[drawn.k].work.paint={}
 assert.equal(Object.keys(room16.entries()[0].cards[0].work.paint).length,1)
 $('clarify16').click()
 assert.equal(new Set(room16.current().cards.map(c=>c.k)).size,2)
 $('whole16').click()
 assert.ok($('result16').innerHTML.includes('Reading together'))
 $('new16').click()
 room16.select(5)
 $('include16').checked=true
 $('reverse16').checked=true
 $('all16').click()
 const currentRun=room16.current()
 assert.equal(new Set(currentRun.cards.map(c=>c.k)).size,10)
 assert.ok(currentRun.cards.every(c=>c.intention==='Hidden intention'))
 assert.ok($('result16').innerHTML.includes('Colour across the spread'))
 const p=currentRun.cards.findIndex(c=>Object.keys(c.work.paint).length)
 currentRun.cards[p].rev=true
 room16.openSlot(p)
 assert.ok($('result16').innerHTML.includes('Upright meaning for context'))
 assert.ok($('result16').innerHTML.includes('&lt;hidden colour&gt;'))
 assert.ok(!$('result16').innerHTML.includes('<hidden colour>'))
 assert.equal(index,originalIndex)
 assert.equal(personal[0],'<hidden colour>')
 `
 vm.runInNewContext(script.replace(/}\)\(\)\s*$/,()=>verify+'\n})()'),ctx)
})

test('retail checkout prices the saved artwork on the server and reconciles with Stripe',async t=>{
 const db=new Map()
 const config={TAROT_INBOX_KEY:'studio-test-only-password',TAROT_ORDERS:{
   async put(k,v,o){db.set(k,{v,o})},
   async get(k,type){const item=db.get(k);return item&&(type==='json'?JSON.parse(item.v):item.v)},
   async list({prefix}){return {keys:[...db].filter(([k])=>k.startsWith(prefix)).map(([name,item])=>({name,metadata:item.o.metadata})),list_complete:true}}
 }}
 const post=(action,data,admin=false)=>call(action,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(admin?{'X-Studio-Key':config.TAROT_INBOX_KEY}:{})},body:JSON.stringify(data)},config)
 const order={v:1,kind:'all',copies:1,back:81,edition:['My set','For Sam','jade',3],art:[[0,1,[[1,0,'#ffffff',0]]]]}
 const catalog=async()=>(await call('guest',{},config)).json()
 assert.equal((await catalog()).direct,false)
 config.TAROT_STRIPE_KEY='rk_test_'+'x'.repeat(30)
 assert.equal((await catalog()).direct,false)
 assert.equal((await post('checkout',{order,expected:6795})).status,503)
 const q=await (await post('request',{order,contact:'owner@example.com'})).json()
 assert.equal((await (await post('view',{ticket:q.ticket},true)).json()).contact,'owner@example.com')
 assert.ok(!(await (await post('queue',{},true)).text()).includes('owner@example.com'))
 assert.ok(!(await (await post('track',{ticket:q.ticket})).text()).includes('owner@example.com'))
 config.TAROT_STRIPE_KEY='rk_live_'+'x'.repeat(30)
 assert.equal((await catalog()).direct,true)
 assert.equal((await post('checkout',{order,expected:1})).status,409)
 assert.equal((await post('checkout',{order:{...order,copies:6},expected:36295})).status,409)
 assert.equal((await post('checkout',{order:{...order,notes:'private'},expected:6795})).status,409)
 let session,started=0
 t.mock.method(globalThis,'fetch',async (url,init)=>{
   assert.equal(init.headers.Authorization,'Bearer '+config.TAROT_STRIPE_KEY)
   if(init.method==='POST'){
    const f=init.body
    started++
    assert.equal(url,'https://api.stripe.com/v1/checkout/sessions')
    assert.equal(f.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'895')
    assert.equal(f.get('shipping_address_collection[allowed_countries][0]'),'US')
    assert.equal(f.get('automatic_tax[enabled]'),'true')
    assert.equal(f.get('line_items[0][price_data][unit_amount]'),started===1?'4400':'5900')
    assert.equal(f.get('line_items[0][quantity]'),started===1?'2':'1')
    assert.ok(!f.toString().includes('Sam'))
    assert.equal(f.get('success_url'),f.get('cancel_url'))
    assert.match(f.get('success_url'),/^https:\/\/cerbanimo.cc\/tarot\/desk#[a-f0-9]{64}$/)
    session={id:'cs_live_fixture'+started,mode:'payment',livemode:true,currency:'usd',amount_subtotal:started===1?8800:5900,status:'open',payment_status:'unpaid',client_reference_id:f.get('client_reference_id'),url:'https://checkout.stripe.com/c/pay/demo'}
   }else assert.equal(url,'https://api.stripe.com/v1/checkout/sessions/'+session.id)
   return Response.json(session)
 })
 assert.equal((await post('checkout',{order:{...order,kind:'cards',copies:2},expected:9695})).status,201)
 const {ticket,url}=await (await post('checkout',{order,expected:6795})).json()
 assert.equal(url,session.url)
 const track=()=>post('track',{ticket}).then(r=>r.json())
 assert.equal((await track()).state,'checkout')
 assert.equal((await post('ordered',{ticket},true)).status,409)
 assert.equal((await post('resolve',{ticket,state:'closed'},true)).status,409)
 assert.equal((await post('view',{ticket},true)).status,409)
 session.status='expired'
 assert.equal((await track()).state,'expired')
 assert.equal((await track()).url,undefined)
 session.status='complete'
 assert.equal((await track()).state,'processing')
 Object.assign(session,{payment_status:'paid',total_details:{amount_tax:440,amount_shipping:895},amount_total:1,collected_information:{shipping_details:{address:{country:'US'}}}})
 assert.equal((await post('track',{ticket})).status,409)
 session.amount_total=7235
 const result=await track()
 assert.equal(result.total,7235)
 assert.equal(result.state,'paid')
 assert.equal(result.url,undefined)
 assert.equal(result.order,undefined)
 assert.equal(result.collected_information,undefined)
 assert.equal((await post('view',{ticket})).status,403)
 assert.deepEqual((await (await post('view',{ticket},true)).json()).order,order)
 assert.equal((await post('ordered',{ticket,ref:result.ref})).status,403)
 assert.equal((await post('ordered',{ticket,ref:result.ref},true)).status,200)
 assert.equal((await track()).state,'ordered')
})
