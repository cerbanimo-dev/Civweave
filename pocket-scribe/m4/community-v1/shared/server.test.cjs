undefined
test('organiser coordination is scoped to the owner and exposes no notes or rewards',()=>{
 const {community}=require('./server.cjs'),s=community(':memory:');
 try{
 const account=username=>s.identify(s.register({username,name:username,password:'long-test-password'})).id;
 const a=account('owner'),b=account('helper'),c=account('member'),d=account('outsider');
 const cmd=(u,action,payload)=>s.command(u,{action,payload,requestId:randomUUID()});
 const f=cmd(a,'createFellowship',{name:'Fellowship',covenant:'Serve freely',accept:true}).id;
 for(const [u,username] of [[b,'helper'],[c,'member']]){
  const inv=cmd(a,'invite',{fellowship:f,username}).code;cmd(u,'acceptInvite',{code:inv,covenant:'Serve freely',accept:true});
 }
 const n=cmd(c,'post',{fellowship:f,kind:'need',title:'Groceries',detail:'Private detail',share:true}).id;
 const commitment=cmd(b,'propose',{needId:n,accept:true}).id;cmd(c,'accept',{commitmentId:commitment,accept:true});
 const row=s.snapshot(a)[0].organiserService[0];assert.equal(row.helper,b);assert.equal(row.status,'active');
 assert.deepEqual(Object.keys(row).sort(),['helper','id','need_id','status','title','updated']);
 assert.deepEqual(s.snapshot(b)[0].organiserService,[]);assert.deepEqual(s.snapshot(c)[0].organiserService,[]);assert.deepEqual(s.snapshot(d),[]);
 }finally{s.close();}
});
