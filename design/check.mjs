import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
const hash=x=>createHash('sha256').update(x).digest('hex');
const manifest=JSON.parse(fs.readFileSync('design/original-hashes.json','utf8'));
let failures=[];
for(const file of ['public/index.html','public/atom.css','public/mark.svg','public/atom.js','design/approved-launcher.png']){
 if(hash(fs.readFileSync(file))!==manifest[file]) failures.push('Changed protected source or image '+file);
}
if(process.argv.includes('--source-only')){
 if(failures.length)throw Error(failures.join('\n'));
 console.log('Protected source files and approved image match RC2.');
 process.exit(0);
}
const code=execFileSync(process.execPath,['pack.mjs']);
const worker=(await import('data:text/javascript;base64,'+code.toString('base64'))).default;
const url='https://atom.invalid/';
const response=await worker.fetch(new Request(url),{});
const body=await response.text();
const browser=await chromium.launch({channel:'chrome'});
try{
 console.log('Chrome',browser.version());
 const page=await browser.newPage({hasTouch:true,viewport:{width:1200,height:720},deviceScaleFactor:1,locale:'en-AU',timezoneId:'Australia/Sydney'});
 page.setDefaultTimeout(5000);
 await page.clock.setFixedTime(new Date('2026-12-30T13:42:00+11:00'));
 await page.route('**/*',route=>route.request().url()===url?route.fulfill({body,headers:Object.fromEntries(response.headers)}):route.abort());
 await page.goto(url);
 fs.mkdirSync('design/current',{recursive:true});
 for(const [name,w,h] of [['home',1200,720],['home',960,540],['home',800,480],['home',390,844],...['tiktok','instagram','x','reddit','news','settings','diagnostics'].map(n=>[n,1200,720])]){
   await page.setViewportSize({width:w,height:h});
   await page.evaluate(n=>location.hash=n,name);
   await page.waitForSelector('body.'+name+' main '+(name==='home'?'.apps':'h1'));
   await page.mouse.move(1,1);
   if(name==='home'){
     const names=await page.locator('.apps a').allTextContents();
     if(names.join(',')!=='TikTok,Instagram,X,Reddit,News')failures.push('Dock content changed');
     if(await page.evaluate(()=>document.body.scrollWidth>innerWidth||document.body.scrollHeight>innerHeight))failures.push('Overflow at '+w);
   }
   const file=name+'-'+w+'x'+h+'.png';
   const shot=await page.screenshot({path:'design/current/'+file});
   const ref='design/'+(name==='home'&&w===1200?'approved-launcher.png':file);
   if(!fs.existsSync(ref)){failures.push('No reference for '+file);continue}
   if(name==='diagnostics'){console.log(file,'runtime data, inspect visually');continue}
   const original=fs.readFileSync(ref);
   const pixels=shot.equals(original)?0:await page.evaluate(async ([a,b])=>{
     async function decode(src){
       const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
       const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
       const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,img.width,img.height).data
     }
     const x=await decode(a),y=await decode(b);let diff=0;
     for(let i=0;i<x.length;i+=4)if(x[i]!==y[i]||x[i+1]!==y[i+1]||x[i+2]!==y[i+2]||x[i+3]!==y[i+3])diff++;
     return diff;
   },[shot.toString('base64'),original.toString('base64')]);
   console.log(file,pixels,'different pixels');
   if(pixels)failures.push('Review '+file);
 }
}finally{await browser.close()}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1}
