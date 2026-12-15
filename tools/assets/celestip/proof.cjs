// Three.js r187 WebGL2, same model registration as the desktop window.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../../..')
const dir=path.join(root,'reports/art-production/celestip-optics')
;(async()=>{
 const {rolldown}=await import('rolldown')
 const baseline='4ce90ab052b1ba8835b70f6a102feb8eac1ebab3'
 for(const phase of process.argv.slice(2).length?process.argv.slice(2):['before','after']){
 if(!['before','after'].includes(phase))throw Error('Unknown capture phase')
 const plugins=phase==='before'?[{name:'approved-loader',load(id){
    if(id.replaceAll(String.fromCharCode(92),'/').endsWith('/src/render/variantRig.ts'))
      return require('node:child_process').execFileSync('git',['show',baseline+':src/render/variantRig.ts'],{cwd:root,encoding:'utf8'})
 }}]:[]
 const b=await rolldown({plugins,input:path.join(__dirname,'runtime.js'),platform:'browser'})
 const code=(await b.generate({format:'iife',minify:true})).output[0].code
 await b.close()
 const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
   const page=await browser.newPage()
   const failures=[]
   page.on('pageerror',e=>failures.push(e.message))
   page.on('console',m=>{if(m.type()==='error')failures.push(m.text())})
   await page.addScriptTag({content:code})
   for(const n of [9,6]){
      const id='PIP-00'+n
      const bytes=fs.readFileSync(path.join(root,'public/assets/creature/variants/pipkin',id+'.runtime.glb'))
      const {info,images}=await page.evaluate(([id,data])=>window.capture(id,data),[id,bytes.toString('base64')])
      if(info.glError||Math.abs(info.minY)>.0001||info.worldHeight>1)throw Error('Bad render '+id)
      fs.mkdirSync(path.join(dir,phase,id),{recursive:true})
      for(const [key,value] of Object.entries(images))fs.writeFileSync(path.join(dir,phase,id,key+'.png'),Buffer.from(value,'base64'))
      fs.writeFileSync(path.join(dir,phase,id,'runtime.json'),JSON.stringify(info,null,2))
      console.log(id,info.webgl,info.worldHeight,info.materials.length)
   }
   const {images,heights}=await page.evaluate(()=>window.capturePair())
   if(failures.length)throw Error(failures.join('\n'))
   for(const [k,v] of Object.entries(images))fs.writeFileSync(path.join(dir,phase,'pair-'+k+'.png'),Buffer.from(v,'base64'))
   fs.writeFileSync(path.join(dir,phase,'pair-bounds.json'),JSON.stringify(heights))
 }finally{await browser.close()}
 }
})()
