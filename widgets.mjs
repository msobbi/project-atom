import {chromium} from "playwright-core"
let b=await chromium.launch({channel:"chrome"})
try{
let p=await b.newPage({viewport:{width:1150,height:640}})
p.on('pageerror',e=>console.log('error',e.message.slice(0,100)))
for(let [app,url] of [['instagram','https://www.instagram.com/p/fA9uwTtkSN/'],['x','https://x.com/TwitterDev/status/560070183650213889']]){
await p.goto((process.env.ORIGIN||'http://127.0.0.1:4173')+'/#'+app)
await p.fill('#add input',url)
await p.click('#add button')
await p.click('[data-act=play0]')
console.log(app,await p.getAttribute('iframe','src'))
await p.waitForTimeout(6000)
for(let f of p.frames().slice(1))console.log(f.url().split('?')[0].slice(0,65),await f.locator('body').innerText({timeout:1200}).then(s=>s.slice(0,75)).catch(()=>'-'))
await p.click('[data-act=close]')
}
}finally{await b.close()}
