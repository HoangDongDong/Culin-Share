"""Run at the root of CulinShare with Python 3.11+, Git, Node.js and npm. No cloud deployment."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import Request,urlopen
from xml.etree import ElementTree as XML
from threading import Thread
import hashlib,os,shutil,json,time,sys,tempfile,subprocess as sp,re,collections
B=Path(__file__).resolve().parent
conf=json.loads((B/'pipeline.json').read_text(encoding='utf-8-sig'))
E=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else (Path(tempfile.mkdtemp(prefix='culin-report-')))
E.mkdir(exist_ok=True,parents=True)
print('Evidence:',E,flush=True)
root=Path.cwd()
front,api=conf['frontend'],conf['backend']
npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
def now():return datetime.now(timezone(timedelta(hours=7))).isoformat(timespec='milliseconds')
def save(name,data):(E/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
def git(*args):return sp.check_output(['git',*args],cwd=root,stderr=sp.DEVNULL).decode('utf8').strip()
def sha(b):return hashlib.sha256(b).hexdigest()
def check(ok,msg):
 if not ok:raise RuntimeError(msg)
def fetch(url):
 start=time.monotonic()
 with urlopen(Request(url,headers={'User-Agent':'CulinShare-deployment-verification/1.0'}),timeout=conf['timeoutSec']) as r:
  data=r.read(8000000)
  meta=dict(url=url,time=now(),status=r.status,content=r.headers.get_content_type(),ms=round(1000*(time.monotonic()-start)),server=r.headers.get('server'),date=r.headers.get('date'),bytes=len(data))
 return data,meta
def cmd(cwd,*args,env=None):
 p=sp.run([str(a) for a in args],cwd=cwd,capture_output=True,timeout=320,env=env)
 out=p.stdout.decode('utf-8','replace')+'\n'+p.stderr.decode('utf-8','replace')
 out=re.sub(r'\x1b\[[\d;]*m','',out)
 if p.returncode:
  print('exit',p.returncode,'diagnostics',re.findall(r'(?:npm error code \w+|Error: Cannot find module [^ \n]+|^✖ [^\n]{1,90}|^.*?: error [A-Z_]{3,30})',out,re.M)[:4])
  raise RuntimeError('Command failed: '+Path(args[0]).name)
 return out
def snapshot():
 manifest=[]; paths=['frontend','backend','tests']
 fl=git('ls-files','-z','-co','--exclude-standard','--',*paths).rstrip('\0').split('\0')
 tr=set(git('ls-files','-z','--',*paths).rstrip('\0').split('\0'))
 diff=set(git('diff','--name-only','-z','HEAD','--',*paths).rstrip('\0').split('\0'))
 for f in sorted(set(fl)):
  p=root/f
  if not p.is_file() or p.is_symlink() or p.name.startswith('.env') and f not in ['frontend/.env.production','backend/.env.example']:continue
  src=p.read_bytes()
  if f=='frontend/.env.production':
   keys={s.split('=')[0].strip() for s in src.decode('utf-8-sig').splitlines() if s.strip() and not s.startswith('#')}
   check(keys<= {'VITE_API_BASE_URL'},'Review production env names first')
  target=wd/f;target.parent.mkdir(exist_ok=True,parents=True);target.write_bytes(src)
  part=f.split('/')[0]
  js=part in ('frontend','backend') and p.suffix in ('.js','.jsx','.mjs')
  manifest.append(dict(path=f,part=part,status='new' if f not in tr else 'modified' if f in diff else 'tracked',sha256=sha(src),loc=len(src.decode('utf-8-sig').splitlines()) if js else None))
 check(all((wd/i).exists() for i in ['frontend/package-lock.json','backend/package-lock.json','frontend/vercel.json','backend/server.js']),'Missing source')
 vercel=json.loads((wd/'frontend/vercel.json').read_bytes())
 check(vercel['rewrites'][-1]['destination']=='/spa.html','SPA fallback')
 summary=dict(commit=git('rev-parse','HEAD'),branch=git('branch','--show-current'),fingerprint=sha(''.join(x['path']+' '+x['sha256']+'\n' for x in manifest).encode()),counts={p:dict(collections.Counter(x['status'] for x in manifest if x['part']==p)) for p in paths},files=manifest)
 save('scope.json',summary)
 return dict(files=len(manifest),head=summary['commit'][:12],rewrites=len(vercel['rewrites']),node=cmd(wd,'node','--version').strip(),npm=cmd(wd,npm,'--version').strip())
def dependencies():
 results={}
 for k in ['frontend','backend','tests']:
  log=cmd(wd/k,npm,'ci','--ignore-scripts','--no-audit','--no-fund','--prefer-offline')
  count=re.search(r'added (\d+) packages?',log)
  results[k]=int(count[1]) if count else 'OK'
 return results
def lint():
 cmd(wd,'node',B/'lint.cjs',E)
 data=json.loads((E/'eslint.json').read_bytes())
 for name in ['frontend','backend']:
  check(data[name]['errors']==0 and not data[name]['missing'] and not data[name]['extra'],name+' lint')
 return {k:{t:data[k][t] for t in ['files','errors','warnings']} for k in ['frontend','backend']}
def tests():
 files=sorted(str(p.relative_to(wd)) for p in (wd/'tests').glob('*.test.cjs'))
 args=['node','tests/node_modules/c8/bin/c8.js','--all','--src','backend/src','--src','frontend/src',
       '--include','backend/src/**','--include','frontend/src/**','--extension','.js','--extension','.mjs',
       '--extension','.jsx','--reporter=json-summary','--reporter=html','--reporter=text-summary',
       '--reports-dir',str(E/'coverage'),'node','--test','--test-concurrency=2',
       '--test-reporter=tap','--test-reporter-destination='+str(E/'run.tap'),
       '--test-reporter=junit','--test-reporter-destination='+str(E/'run.xml'),*files]
 env=dict(os.environ,CULIN_ARTIFACTS=str(E/'screenshots'))
 result=sp.run(args,cwd=wd,env=env,capture_output=True,timeout=320)
 (E/'node-tests.txt').write_bytes(result.stdout+result.stderr)
 tap=(E/'run.tap').read_text(encoding='utf8')
 counts={k:int(re.search('^# '+k+r' (\d+)',tap,re.M)[1]) for k in ['tests','pass','fail','skipped','cancelled']}
 counts['files']=len(files)
 counts['exit']=result.returncode
 counts['failures']=re.findall(r'^not ok \d+ - (.*)',tap,re.M)
 save('tests.json',counts)
 return counts
def coverage():
 data=json.loads((E/'coverage/coverage-summary.json').read_bytes())
 src={Path(k).relative_to(wd).as_posix():v for k,v in data.items() if k!='total'}
 check(set(src)=={p.relative_to(wd).as_posix() for part in ['backend','frontend']
     for p in (wd/part/'src').rglob('*') if p.suffix in {'.js','.mjs','.jsx'}},'Coverage file set mismatch')
 save('coverage-summary.json',{'total':data['total'],**src})
 groups={}
 for part in ['backend/src','frontend/src']+['backend/src/'+p for p in ('controllers','services','repositories','middlewares','routes','config')]:
  files=[v for k,v in src.items() if k.startswith(part+'/')]
  entry={'files':len(files)}
  for metric in ('lines','branches','functions'):
   n=sum(v[metric]['total'] for v in files)
   hit=sum(v[metric]['covered'] for v in files)
   entry[metric]=dict(total=n,covered=hit,percent=round(100*hit/n,2) if n else None)
  groups[part]=entry
 save('groups.json',groups)
 return {k:v['lines']['percent'] for k,v in groups.items()}
def build():
 # Bound network use to a public list and two published recipe details. No session, no writes.
 size=conf['localBuildRecipes'];check(0<size<=5,'Sample size')
 raw,meta=fetch(api+'/api/recipes?page=1&limit='+str(size))
 items=[r for r in json.loads(raw)['data'] if r.get('status')=='published'][:size]
 check(len(items)==size,'Insufficient published recipes')
 cache={'/api/recipes?page=1&limit=50':json.dumps(dict(success=True,data=items)).encode(),
 '/api/seo/catalog':json.dumps(dict(success=True,data=dict(categories=[],posts=[]))).encode()}
 urls=[meta]
 for rec in items:
  url='/api/recipes/'+str(int(rec['id']));cache[url],m=fetch(api+url);urls.append(m)
 save('seo-input.json',dict(mode='bounded public sample, no catalog',requests=urls))
 class PublicSample(BaseHTTPRequestHandler):
  def log_message(self,*_):pass
  def do_GET(self):
   if self.path not in cache:self.send_error(404);return
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(cache[self.path])
 srv=ThreadingHTTPServer(('127.0.0.1',0),PublicSample)
 Thread(target=srv.serve_forever,daemon=True).start()
 try:
  env=dict(os.environ,SEO_API_BASE_URL='http://127.0.0.1:'+str(srv.server_port),VITE_API_BASE_URL=api)
  out=cmd(wd/'frontend',npm,'run','build',env=env)
 finally:srv.shutdown();srv.server_close()
 log=[l for l in out.splitlines() if re.match(r'^(vite v|✓|SEO: |> (vite|frontend)|.*Some chunks are larger)',l)]
 (E/'build.txt').write_text('\n'.join(log)+'\n',encoding='utf8')
 nums=re.search(r'SEO: (\d+) URL .*?, (\d+) ',out)
 check(nums and int(nums[2])==size,'SEO result mismatch')
 return dict(urls=int(nums[1]),recipes=size,chunkWarning='Some chunks are larger' in out)


def artifacts():
 dist=wd/'frontend/dist'
 req=['index.html','spa.html','robots.txt','sitemap-build.xml','about/index.html']
 check(all((dist/p).stat().st_size for p in req),'Empty output')
 urls=XML.parse(dist/'sitemap-build.xml').findall('.//{*}loc')
 html=list(dist.rglob('*.html'))
 recipe=sum(bool(re.search(r'"@type"\s*:\s*"Recipe"',p.read_text(encoding='utf8'))) for p in html)
 js=list(dist.rglob('*.js'));css=list(dist.rglob('*.css'))
 check(recipe>=conf['localBuildRecipes'] and urls and js and css,'Missing assets')
 return dict(html=len(html),jsonLd=recipe,js=len(js),css=len(css),urls=len(urls),verified=req)
def smoke():
 cmd(wd,'node',B/'smoke.cjs',E/'smoke.json',env=dict(os.environ,DB_HOST='127.0.0.1'))
 return json.loads((E/'smoke.json').read_bytes())
def live():
 results=[]
 for url in (front+'/',front+'/about',api+'/',front+'/sitemap.xml',api+'/api/recipes?page=1&limit=2'):
  data,m=fetch(url);check(m['status']==200,'HTTP status')
  if url==api+'/':
   obj=json.loads(data);check(obj['success']==True,'Health response');m['verified']='success=true, v'+obj['version']
  elif 'xml' in url:
   loc=XML.fromstring(data).findall('.//{*}loc')
   check(loc,'XML');m['verified']=str(len(loc))+' loc'
  elif '/api/recipes' in url:
   rec=json.loads(data)['data']
   check(len(rec) and all(r.get('status')=='published' for r in rec),'Recipe listing');m['verified']=str(len(rec))+' published'
  else:
   check('CulinShare' in data.decode('utf8'),'HTML');m['verified']='CulinShare'
  results.append(m)
 save('live.json',results)
 return dict(ok=len(results),codes=[r['status'] for r in results])
if __name__=='__main__':
 with tempfile.TemporaryDirectory(prefix='ci-culin-') as area:
  wd=Path(area)
  start=time.monotonic()
  record=dict(start=now(),config=sha((B/'pipeline.json').read_bytes()),stages=[],result='FAIL')
  report_name='pipeline-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.json'
  for key,title in conf['stages']:
   t=time.monotonic();step=dict(id=key,label=title,start=now(),status='FAIL')
   try:
    step['data']=dict(snapshot=snapshot,dependencies=dependencies,lint=lint,tests=tests,coverage=coverage,build=build,artifacts=artifacts,smoke=smoke,live=live)[key]()
    if key=='tests':
     info=step['data']
     check(not (info['exit'] or info['fail'] or info['cancelled'] or info['skipped']) and info['tests']==info['pass']>0,'Automated tests failed')
    if key=='coverage':
     groups=json.loads((E/'groups.json').read_bytes())
     for name in ('backend/src','backend/src/controllers','backend/src/services','backend/src/repositories','backend/src/middlewares'):
      lines=groups[name]['lines']
      check(lines['covered']*100>70*lines['total'],name+' required >70%')
    step['status']='PASS'
    if key=='snapshot':record['source']=json.loads((E/'scope.json').read_bytes())['fingerprint']
   except Exception as ex:
    step['reason']=str(ex)[:80] if isinstance(ex,RuntimeError) else type(ex).__name__
    print('failure:',step['reason'])
   step['seconds']=round(time.monotonic()-t,3)
   record['stages'].append(step)
   print(key,step['seconds'],step['status'],step.get('data'),flush=True)
   # Collect independent diagnostics even after assertions fail. A failed job stays red.
   if step['status']=='FAIL' and key in ('snapshot','dependencies','build'):break
  if all(s['status']=='PASS' for s in record['stages']):record['result']='PASS'
  record['seconds']=round(time.monotonic()-start,3);record['end']=now()
  save(report_name,record)
  if record['result']!='PASS':sys.exit(1)



