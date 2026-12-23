import { firefox } from 'playwright';
import fs from 'fs';
const OUT = { engine:'firefox', startedAt: new Date().toISOString() };
const L=(...a)=>{const s=a.join(' '); console.log(s); fs.appendFileSync('probe_log.txt', s+'\n');};
async function geo(){ try{ const r=await fetch('https://ipinfo.io/json'); return await r.json(); }catch(e){ return {}; } }
async function drag(page){
  let cf=null;
  for(let i=0;i<20;i++){ cf=page.frames().find(f=>f.url().includes('captcha-delivery')&&f.url().includes('/captcha/')); if(cf && await cf.locator('.slider').count().catch(()=>0)) break; cf=null; await page.waitForTimeout(500); }
  if(!cf) return false;
  const box=await cf.locator('.sliderContainer').boundingBox(); const sb=await cf.locator('.slider').boundingBox();
  if(!box||!sb) return false;
  const sx=sb.x+sb.width/2, sy=sb.y+sb.height/2, endX=box.x+box.width-sb.width/2-1;
  await page.mouse.move(sx-3,sy); await page.mouse.down();
  for(let k=1;k<=40;k++){ const tt=k/40; const ease=tt<0.5?2*tt*tt:1-Math.pow(-2*tt+2,2)/2; await page.mouse.move(sx+(endX-sx)*ease, sy+(Math.random()-0.5), {steps:1}); await page.waitForTimeout(12+Math.random()*25); }
  await page.mouse.up(); return true;
}
let browser;
try {
  const g = await geo(); OUT.geo = g; L('GEO', g.ip, g.org, g.city, g.country, g.timezone);
  browser = await firefox.launch({ headless:false, args:['--no-sandbox'] });
  OUT.browserVersion = browser.version();
  const ctx = await browser.newContext({ locale:'en-US', viewport:{width:1366,height:900}, timezoneId: g.timezone || 'UTC' });
  await ctx.addInitScript(()=>{try{Object.defineProperty(navigator,'webdriver',{get:()=>undefined});}catch(e){}});
  const page = await ctx.newPage();
  page.on('response', r=>{ const u=r.url(); if(r.request().method()==='POST' || /captcha|datadome|signup/.test(u)) L('RESP', r.status(), r.request().method(), u.slice(0,100)); });
  let resp = await page.goto('https://github.com/signup', {waitUntil:'domcontentloaded', timeout:60000}).catch(e=>{L('GOTO_ERR',e.message.slice(0,100)); return null;});
  let t='';
  for(let i=0;i<12;i++){
    await page.waitForTimeout(1500);
    t = await page.evaluate(()=>document.body?document.body.innerText:'').catch(()=>'');
    const fr = page.frames().map(f=>f.url().slice(0,70));
    L('POLL', i, 'status='+(resp?resp.status():'na'), 'len='+t.length, 'frames='+fr.length, 'txt='+t.replace(/\n+/g,' | ').slice(0,80));
    if(await page.locator('#email').count().catch(()=>0)) break;
    if(i===2 || i===6){ const ok = await drag(page); L('DRAG_TRY', i, ok); }
  }
  OUT.s1 = {status: resp?resp.status():null, text: t.replace(/\n+/g,' | ').slice(0,300), frames: page.frames().map(f=>f.url().slice(0,100))};
  OUT.hasForm = await page.locator('#email').count().catch(()=>0);
  L('FINAL', 'HAS_FORM', OUT.hasForm, 'URL', page.url());
  await page.screenshot({path:'probe.png'});
  // login page sanity
  const p2 = await ctx.newPage();
  const r2 = await p2.goto('https://github.com/login', {waitUntil:'domcontentloaded', timeout:45000}).catch(e=>null);
  OUT.login = {status: r2?r2.status():null, hasLogin: await p2.locator('#login').count().catch(()=>0)};
  L('LOGIN_PAGE', JSON.stringify(OUT.login));
  fs.writeFileSync('probe_result.json', JSON.stringify(OUT,null,1));
} catch(e){ L('FATAL', String(e&&e.stack||e).slice(0,400)); }
if(browser) await browser.close().catch(()=>{});
