import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('public');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
const server=createServer(async(req,res)=>{
  try{
    let path=new URL(req.url,'http://localhost').pathname;
    if(path.endsWith('/'))path+='index.html';
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep))throw Error('outside public');
    res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');
    res.end(await readFile(file));
  }catch{
    res.writeHead(404).end('Not found');
  }
});
let browser;
const narrow=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CIVWEAVE_CHROMIUM?{executablePath:process.env.CIVWEAVE_CHROMIUM}:{})});
  for(const width of [320,390]){
    const context=await browser.newContext({viewport:{width,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    try{
      await page.goto(origin+'/app/persistent-system-shell-v1.html?system=anarchadia&installed=1');
      const stage=page.frameLocator('#cw-persistent-system-stage');
      await stage.getByRole('navigation',{name:'Citizen console modules'}).getByRole('button',{name:/Voting/}).tap();
      await stage.getByRole('region',{name:'Voting',exact:true}).getByRole('button',{name:/App change ballots/}).tap();
      await stage.getByRole('heading',{name:'Governed changes'}).waitFor();
      await stage.getByRole('button',{name:'Citizen Console'}).tap();
      const tools=stage.locator('[data-anarchadia-workbench="workbench"]').first();
      await tools.waitFor({state:'attached'});
      await tools.tap();
      await stage.getByRole('heading',{name:'Civic workbench',exact:true}).waitFor();
      await page.goto(origin+'/app/anarchadia-governance-v145.html#ballots');
      await page.getByText('No ballots yet.').waitFor();
      const navigation=page.getByRole('navigation',{name:'Governed change tools'});
      assert.equal(await navigation.getByRole('button',{name:'Ballots'}).getAttribute('aria-current'),'page');
      await page.getByRole('button',{name:'Review changes'}).tap();
      await page.getByText('No governed changes yet.').waitFor();
      assert.equal(new URL(page.url()).hash,'#changes');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'app');
      await navigation.getByRole('button',{name:'Overview'}).tap();
      const people=page.getByRole('button',{name:'People No node key'});
      await people.tap();
      assert.equal(new URL(page.url()).hash,'#identity');
      await page.getByText('No member credentials.').waitFor();
      assert.equal(await narrow(page),true);
      if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS)await page.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/governance-'+width+'.png'});

      const voter=await page.evaluate(async()=>{
        const k=await import('/app/anarchadia-governance-kernel-v145.js');
        const db=await import('/app/anarchadia-governance-store-v145.js');
        const s=k.newGovernanceState();
        const c=await k.createChangeSet({
          title:'Fixture lantern settings',request:'Demonstrate a fictional ballot',area:'Anarchadia',
          baseCommit:'a'.repeat(40),targetBranch:'agent/anarchadia-fixture',
          files:[{path:'public/app/generated/anarchadia/fixture.js',content:'export const lantern=true;'}],
          acceptance:['The test lamp is visible'],rollback:'Remove only the test lamp.',risk:'Fixture data only.',consentRequirements:[]
        });
        k.applyRails(c);
        k.transitionChangeSet(c,'deliberating');
        k.transitionChangeSet(c,'frozen');
        const member=await k.createCredential('Fixture voter');
        const group=k.createGroup({name:'Fixture group',memberIds:[member.record.id],quorum:1,threshold:.5});
        const ballot=await k.openBallot(c,{kind:'group',constituencyId:group.id,electorate:[member.record],quorum:1,threshold:.5});
        s.credentials.push(member.record);s.groups.push(group);s.changeSets.push(c);s.ballots.push(ballot);
        await db.putPrivateKey(member.record.id,member.privateKey);
        await db.saveGovernanceState(s);
        return member.record.id;
      });
      await page.goto(origin+'/app/anarchadia-governance-v145.html#ballots');
      await page.reload();
      const ballot=page.getByRole('article').filter({has:page.getByRole('heading',{name:'Fixture lantern settings'})});
      const review=page.getByRole('dialog',{name:'Review your vote'});
      const savedVote=()=>page.evaluate(async()=>{
        const {loadGovernanceState}=await import('/app/anarchadia-governance-store-v145.js');
        const s=await loadGovernanceState();
        return {ballots:s.ballots,audit:s.audit};
      });
      const before=await savedVote();
      await ballot.getByRole('button',{name:'Approve',exact:true}).tap();
      await review.getByLabel('Sign as').selectOption(voter);
      await review.getByRole('button',{name:'Cancel',exact:true}).tap();
      await review.waitFor({state:'hidden'});
      assert.deepEqual(await savedVote(),before,'Cancel must not persist a signed vote or an audit event');
      assert.equal(await ballot.getByRole('button',{name:'Approve',exact:true}).evaluate(el=>el===document.activeElement),true);
      await ballot.getByRole('button',{name:'Approve',exact:true}).tap();
      await review.getByLabel('Sign as').selectOption(voter);
      await review.getByRole('button',{name:'Record vote',exact:true}).tap();
      await ballot.getByText(/1\/1 cast/).waitFor();
      const afterApprove=await savedVote();
      assert.equal(afterApprove.ballots[0].votes[0].choice,'approve');
      await ballot.getByRole('button',{name:'Reject',exact:true}).tap();
      await review.getByLabel('Sign as').selectOption(voter);
      await review.getByLabel('Optional note').fill('Discard this note and leave the prior vote in place.');
      await page.keyboard.press('Escape');
      await review.waitFor({state:'hidden'});
      assert.deepEqual(await savedVote(),afterApprove,'Cancelling a replacement preserves choice, sequence, tally and audit');
      await ballot.getByRole('button',{name:'Close',exact:true}).tap();
      await ballot.getByText(/adopted/).waitFor();
      await page.goto(origin+'/app/services/anarchadia/workbench.html?cabinet=1#proposals');
      const workbench=page.getByRole('navigation',{name:'Anarchadia governance workbench'});
      assert.equal(await workbench.getByRole('link',{name:'Proposals'}).getAttribute('aria-current'),'page');
      await page.getByRole('button',{name:'Try a sample'}).tap();
      await page.locator('#app #main').waitFor();
      await workbench.getByRole('link',{name:'Overview'}).tap();
      await page.getByRole('heading',{name:'Candidate journey'}).waitFor();
      await workbench.getByRole('link',{name:'Charter'}).tap();
      await page.getByRole('button',{name:'Edit header'}).waitFor();
      assert.equal(new URL(page.url()).hash,'#charter');
      assert.equal(await workbench.getByRole('link',{name:'Charter'}).getAttribute('aria-current'),'page');
      assert.equal(await narrow(page),true);
      if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS)await page.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/workbench-'+width+'.png'});
      console.log('PASS governed ballots, change/credential navigation, workbench synthetic fixture and full sections at '+width+'px');
    }finally{await context.close()}
  }
}finally{
  await browser?.close();
  await new Promise(r=>server.close(r));
}
