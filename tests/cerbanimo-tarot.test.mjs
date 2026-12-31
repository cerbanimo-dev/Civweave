import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { onRequest } from '../functions/tarot/api/[action].js'

const origin='https://cerbanimo.cc'
const env={TGC_PRIVATE_KEY:'fixture-only-private',TGC_API_KEY_ID:'fixture-api-id'}
function call(action,options={},bindings=env){
  const request=new Request(origin+'/tarot/api/'+action,options)
  return onRequest({request,env:bindings,params:{action:action.split('?')[0]}})
}
const cookie=r=>r.headers.get('set-cookie').split(';')[0]
test('flagship includes the studio and keeps order endpoints out of offline storage',()=>{
  const load=path=>readFileSync(new URL('../site/cerbanimo-cc/'+path,import.meta.url),'utf8')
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

