import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const dir = process.argv[2]
http.createServer((q,r)=>{
  const h={'Access-Control-Allow-Origin':'https://bam-araujo.github.io','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Private-Network':'true'}
  if(q.method==='OPTIONS'){r.writeHead(204,h);return r.end()}
  let b='';q.on('data',d=>b+=d);q.on('end',()=>{
    const name=path.basename(new URL(q.url,'http://x').searchParams.get('name')||'x.json')
    fs.writeFileSync(path.join(dir,name),b); r.writeHead(200,h); r.end('ok '+b.length)})
}).listen(8801,'127.0.0.1',()=>console.log('recv up'))
