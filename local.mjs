// Local-only handoff helper. Run from the project root and restart after editing.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const code=execFileSync(process.execPath,['pack.mjs'])
const worker=(await import('data:text/javascript;base64,'+code.toString('base64'))).default
const host='127.0.0.1:4173', base='http://'+host
createServer(async(req,res)=>{
  try {
    if(req.headers.host!==host||!['GET','HEAD'].includes(req.method))return res.writeHead(403).end()
    const u=new URL(req.url,base)
    if(u.origin!==base)return res.writeHead(400).end()
    if(/^\/(360|480|720|1080)-(24|30|60)\.mp4$/.test(u.pathname)){
      const data=readFileSync('public'+u.pathname)
      return res.writeHead(200,{'content-type':'video/mp4','content-length':data.length}).end(data)
    }
    const response=await worker.fetch(new Request(u,{method:req.method,headers:req.headers}),{NEWS_KEY:process.env.NEWS_KEY})
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  }catch{res.writeHead(500).end('Local request failed')}
}).listen(4173,'127.0.0.1',()=>console.log('Atom local preview '+base))
