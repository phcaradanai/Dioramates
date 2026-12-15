import {createServer} from 'vite';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});
await server.listen();
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1700,height:1200}});
const noctule=process.argv.includes('--noctule');
const nimbus=process.argv.includes('--nimbus');
const family=noctule?'noctule':nimbus?'nimbus':'cinderpuff';
const prefix=noctule?'NOC-':nimbus?'NIM-':'CIN-';
const loaded=new Set();
page.on('response',r=>{if(r.ok() && r.url().includes('/variants/'+family+'/'+prefix) && r.url().endsWith('.runtime.glb'))loaded.add(r.url())});
try {
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/');
 const button=name=>page.getByRole('button',{name}).first();
 await button(/Collection Library/i).click();
 await button(/^Creatures/i).click();
 await page.getByLabel('Search inventory').fill(prefix);
 const cards=page.locator('.cl-card[data-key^="creature:'+prefix+'"]');
 await cards.nth(7).waitFor({state:'attached'});
 for(let i=0;i<8;i++){
   const card=cards.nth(i);
   await card.scrollIntoViewIfNeeded();
   await card.locator('[data-preview-state="loaded"]').waitFor();
   assert.match(await card.innerText(),/ready/i);
 }
 assert.equal(loaded.size,8);
 const shot=name=>page.screenshot({path:'reports/screenshots/creature-integration/'+name+'.png'});
 await cards.first().scrollIntoViewIfNeeded();
 await shot(noctule?'studio-collection-52':nimbus?'studio-collection-44':'studio-collection-36');
 const card=page.locator('[data-key="creature:'+prefix+'008"]');
 await card.getByText('Inspect',{exact:true}).click();
 await button(/^Play$/).click();
 await button(/^Pause$/).waitFor();
 await page.waitForTimeout(650);
 await shot(noctule?'studio-nyxora-playing':nimbus?'studio-nebuloom-playing':'studio-solstice-playing');
 console.log([...loaded]);
} catch(e) {console.log((await page.locator('body').innerText()).slice(0,800),loaded);throw e;}
finally{await browser.close();await server.close();}
