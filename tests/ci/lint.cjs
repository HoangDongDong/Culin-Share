const path=require('node:path'), fs=require('node:fs'),{createRequire}=require('node:module')
const req=createRequire(path.resolve('frontend/package.json')), {ESLint}=req('eslint'), js=req('@eslint/js'), globals=req('globals')
const E=process.argv[2]||path.join(__dirname,'evidence'), manifest=JSON.parse(fs.readFileSync(path.join(E,'scope.json')))
const relative=p=>path.relative(process.cwd(),p).replaceAll('\\','/')
const report={node:process.version,eslint:ESLint.version,at:new Date().toISOString()}
;(async()=>{
for(const part of ['frontend','backend']){
 const a=manifest.files.filter(f=>f.part===part&&f.loc!==null)
 for(const x of a)if(require('node:crypto').createHash('sha256').update(fs.readFileSync(x.path)).digest('hex')!==x.sha256)throw Error(x.path)
 const cwd=path.resolve(part)
 const opts=part==='frontend'?{}:{overrideConfigFile:true,overrideConfig:[{files:['**/*.js'],languageOptions:{sourceType:'commonjs',ecmaVersion:'latest',globals:globals.node},rules:js.configs.recommended.rules}]}
 const linter=new ESLint({cwd,cache:false,fix:false,...opts})
 const result=await linter.lintFiles([part==='frontend'?'.':'**/*.js'])
 const rows=result.flatMap(o=>o.messages.map(m=>({file:relative(o.filePath),line:m.line,col:m.column,level:m.severity===2?'error':'warning',rule:m.ruleId,message:m.message.split('\n')[0]})))
 const missing=a.filter(f=>!result.some(o=>relative(o.filePath)===f.path)).map(f=>f.path)
 const extra=result.filter(o=>!a.some(f=>relative(o.filePath)===f.path)).map(o=>relative(o.filePath))
 const errors=rows.filter(r=>r.level==='error').length,loc=a.reduce((n,f)=>n+f.loc,0)
 report[part]={files:result.length,missing,extra,loc,errors,warnings:rows.length-errors,rate:+(errors*1000/loc).toFixed(3),affected:new Set(rows.map(r=>r.file)).size,rows}
 console.log(part,JSON.stringify({...report[part],rows:undefined}))
 const counts={};for(const {rule,level} of rows)counts[rule+' '+level]=(counts[rule+' '+level]||0)+1
 console.log(counts)
 console.log(rows.slice(0,6).map(m=>[m.file,m.rule,m.line].join(' ')))
}
fs.writeFileSync(path.join(E,'eslint.json'),JSON.stringify(report,null,2))
})().catch(e=>{console.error(e.message);process.exitCode=1})

