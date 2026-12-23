import { firefox } from 'playwright';
import fs from 'fs';
const OUT = { engine:'firefox', startedAt: new Date().toISOString() };
const L=(...a)=>{const s=a.join(' '); console.log(s); fs.appendFileSync('probe_log.txt', s+'\n');};
async function geo(){ try{ const r=await fetch('https://ipinfo.io/json'); const j=await r.json(); return j; }catch(e){ return {}; } }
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
  let resp = await page.goto('https://github.com/signup', {waitUntil:'domcontentloaded', timeout:60000}).catch(e=>{L('GOTO_ERR',e.message.slice(0,100)); return null;});
  await page.waitForTimeout(4000);
  let t = await page.evaluate(()=>document.body?document.body.innerText:'').catch(()=>'');
  OUT.s1 = {status: resp?resp.status():null, text: t.replace(/\n+/g,' | ').slice(0,300)};
  L('S1', OUT.s1.status, OUT.s1.text.slice(0,150));
  if(/Verification Required|Slide right/i.test(t)){
    const ok = await drag(page); L('DRAGGED', ok);
    if(ok){ await page.waitForTimeout(6500); t=await page.evaluate(()=>document.body?document.body.innerText:'').catch(()=>''); OUT.s2={text:t.replace(/\n+/g,' | ').slice(0,300)}; L('S2', OUT.s2.text.slice(0,180)); }
  }
  OUT.hasForm = await page.locator('#email').count().catch(()=>0);
  L('HAS_FORM', OUT.hasForm, 'URL', page.url());
  await page.screenshot({path:'probe.png'});
  fs.writeFileSync('probe_result.json', JSON.stringify(OUT,null,1));
  await ctx.close().catch(()=>{});
} catch(e){ L('FATAL', String(e&&e.stack||e).slice(0,400)); }
if(browser) await browser.close().catch(()=>{});
