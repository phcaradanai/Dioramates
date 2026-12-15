// Three.js r187 WebGL2, same model registration as the desktop window.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../../..')
const dir=path.join(root,'reports/art-production/pipkin-q4-candidates')
;(async()=>{
 const {rolldown}=await import('rolldown')
 const b=await rolldown({input:path.join(__dirname,'runtime.js'),platform:'browser'})
 const code=(await b.generate({format:'iife',minify:true})).output[0].code
 await b.close()
 const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
   const page=await browser.newPage()
   page.on('pageerror',e=>console.log(e.message))
   page.on('console',m=>console.log(m.text().slice(0,220)))
   await page.addScriptTag({content:code})
   for(let n=1;n<=9;n++){
      const id='PIP-00'+n
      const bytes=fs.readFileSync(path.join(root,'public/assets/creature/variants/pipkin',id+'.runtime.glb'))
      const {info,images}=await page.evaluate(([id,data])=>window.capture(id,data),[id,bytes.toString('base64')])
      if(info.glError||Math.abs(info.minY)>.0001||info.worldHeight>1)throw Error('Bad render '+id)
      fs.mkdirSync(path.join(dir,id),{recursive:true})
      for(const [key,value] of Object.entries(images))fs.writeFileSync(path.join(dir,id,key+'.png'),Buffer.from(value,'base64'))
      fs.writeFileSync(path.join(dir,id,'runtime.json'),JSON.stringify(info,null,2))
      console.log(id,info.webgl,info.worldHeight,info.materials.length)
   }
 }finally{await browser.close()}
})()
