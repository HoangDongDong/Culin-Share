const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url')
const root=process.cwd()
async function main(){
 const fe=path.join(root,'frontend')
 process.chdir(path.join(root,'backend'))
 process.env.VERCEL='1'
 const app=require(path.join(root,'backend/server.js'))
 const backend=app.listen(0,'127.0.0.1')
 await new Promise(resolve=>backend.once('listening',resolve))
 process.chdir(fe)
 const {preview}=await import(pathToFileURL(path.join(fe,'node_modules/vite/dist/node/index.js')))
 const v=await preview({root:fe,preview:{host:'127.0.0.1',port:0,open:false},logLevel:'silent'})
 try{
   const front=await fetch('http://127.0.0.1:'+v.httpServer.address().port+'/about')
   const api=await fetch('http://127.0.0.1:'+backend.address().port+'/')
   const data=await api.json()
   const output={frontend:front.status,backend:api.status,about:(await front.text()).includes('CulinShare'),api:data.success,version:data.version}
   fs.writeFileSync(process.argv[2],JSON.stringify(output,null,2))
   if(!output.about||!data.success||!front.ok||!api.ok)throw Error('smoke')
 }finally{backend.close();v.httpServer.close()}
}
main().then(()=>process.exit(0)).catch(err=>{console.error(err.code||err.name);process.exit(1)})
