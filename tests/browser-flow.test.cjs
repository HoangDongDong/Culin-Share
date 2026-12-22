// End-to-end tests against a loopback build. External destinations are blocked.
const {test,before,after} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const {chromium} = require('playwright-core')
const {start,backend} = require('./mysql-fixture.cjs')
const out=path.resolve(process.env.CULIN_ARTIFACTS || 'tests/.artifacts')
let fixture, cleanup, browser, vite, origin, owner, recipeId, otpPage
const title='Canh rau cải thử nghiệm'
const titleInput='input[placeholder*="Phở bò"]'
const screenshots = async (page,label) => page.screenshot({path:path.join(out,label+'.png'),animations:'disabled'})
const {setTimeout:wait}=require('node:timers/promises')
after(async()=>{
  await browser?.close()
  await vite?.close()
  await cleanup?.()
})
before(async()=>{
  fs.mkdirSync(out,{recursive:true})
  const socket=require('node:net').createServer().listen(0,'127.0.0.1')
  await require('node:events').once(socket,'listening')
  const port=socket.address().port
  socket.close()
  process.env.CORS_ORIGIN='http://127.0.0.1:'+port
  fixture = await start({after:f=>{cleanup=f}})
  const {base,sql,token}=fixture
  const [{id}]=await sql('SELECT id FROM users WHERE role="user" ORDER BY id LIMIT 1')
  owner={id,role:'user',fullName:'Bếp thử'}
  const res=await fetch(base+'/api/recipes',{method:'POST',headers:{authorization:'Bearer '+token(owner),'content-type':'application/json'},
    body:JSON.stringify({title,description:'Món canh rau cải',ingredients:[{name:'Cải xanh',quantity:200,unit:'g'}],
      steps:[{instruction:'Luộc rau',timer_seconds:60}],categoryIds:[1],servings:3,prep_time_minutes:10,cook_time_minutes:15,status:'published'})})
  assert.equal(res.status,201)
  recipeId=(await res.json()).data.id
  const root=path.resolve(__dirname,'../frontend')
  process.chdir(root)
  const {createServer}=await import('../frontend/node_modules/vite/dist/node/index.js')
  vite=await createServer({root,mode:'test',configFile:false,envFile:false,logLevel:'error',
    define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('/')},
    server:{host:'127.0.0.1',port,strictPort:true,hmr:false,proxy:{'^/(api/|user/)':{target:base,changeOrigin:true}}}})
  await vite.listen()
  origin='http://127.0.0.1:'+vite.httpServer.address().port
  browser=await chromium.launch({channel:'chrome',headless:true})
  console.log('Chrome '+browser.version()+' | local React + Express + MySQL 8')
})
async function open(route,user,setup){
  const page=await browser.newPage({viewport:{width:1340,height:840},locale:'vi-VN',serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  await page.routeWebSocket('**/*',socket=>socket.close())
  page.on('dialog',async d=>{console.log('Dialog:',d.message().slice(0,100));if(d.type()==='confirm' && d.message().includes('từ chối công thức'))await d.accept();else await d.dismiss()})
  page.on('pageerror',e=>console.log('UI:',e.message.slice(0,160)))
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/') ? r.continue() : r.abort())
  if(user) await page.addInitScript(({user,token})=>{
    if(!sessionStorage.getItem('initialized')){
      localStorage.setItem('token',token)
      localStorage.setItem('user',JSON.stringify(user))
      sessionStorage.setItem('initialized','1')
    }
  },{user,token:fixture.token(user)})
  if(setup) await setup(page)
  await page.goto(origin+route,{waitUntil:'domcontentloaded'})
  return page
}
test('FR-01 | Register, capture mail and display OTP screen',async()=>{
  const p=otpPage=await open('/register')
  await p.fill('#first-name','Bếp')
  await p.fill('#last-name','Thử')
  await p.fill('#signup-email','kitchen26@example.com')
  await p.fill('#signup-password','BepXanh2026!')
  await p.click('form button[type=submit]')
  await p.waitForSelector('#otp-code')
  assert.equal(fixture.sent.at(-1).to,'kitchen26@example.com')
  assert.match(fixture.sent.at(-1).otp,/^\d{6}$/)
  await screenshots(p,'otp-register')
})
test('FR-02 | Wrong OTP keeps the new account unverified',async()=>{
  const p=otpPage
  const wrong=fixture.sent.at(-1).otp==='123456'?'234567':'123456'
  await p.fill('#otp-code',wrong)
  const reply=p.waitForResponse(r=>r.url().endsWith('/api/verify-otp'))
  await p.click('form button[type=submit]')
  assert.equal((await reply).status(),400)
  assert.equal((await fixture.sql("SELECT is_verified FROM users WHERE email=?",['kitchen26@example.com']))[0].is_verified,0)
  await p.getByText(/Mã OTP không đúng/i).first().waitFor()
  await p.fill('#otp-code','')
  await screenshots(p,'otp-invalid')
})
test('FR-02 | Verify email with the delivered code then open login',async()=>{
  const p=otpPage
  await p.fill('#otp-code',fixture.sent.at(-1).otp)
  await p.click('form button[type=submit]')
  await p.waitForURL('**/login')
  assert.equal((await fixture.sql("SELECT is_verified FROM users WHERE email=?",['kitchen26@example.com']))[0].is_verified,1)
  await p.close()
})
test('FR-09 | Database failure, safe error and retry',async t=>{
  const original=fixture.pool.query
  const env=process.env.NODE_ENV
  process.env.NODE_ENV='production'
  const broken=t.mock.method(fixture.pool,'query',async function(query,...args){
    if(String(query).includes('FROM recipes')) throw Error('ER_ACCESS_DENIED_ERROR')
    return original.call(this,query,...args)
  })
  try{
    const p=await open('/')
    const alert=p.locator('[role=alert]').filter({hasText:'Thử lại'})
    await alert.waitFor()
    assert.ok(broken.mock.calls.length)
    const txt=await alert.innerText()
    assert.match(txt,/thử lại/i)
    assert.doesNotMatch(txt,/ER_ACCESS|SQL|database/i)
    await screenshots(p,'home-retry')
    broken.mock.restore()
    await alert.getByText('Thử lại').click()
    await p.getByText(title,{exact:true}).first().waitFor()
    await p.close()
  }finally{process.env.NODE_ENV=env}
})
test('FR-09 | Missing category does not break other cards',async()=>{
  let valid
  const p=await open('/',null,page=>page.route('**/api/home*',async route=>{
    const response=await route.fetch()
    const json=await response.json()
    const [first,second]=json.data.recipes
    delete first.category
    delete first.categories
    valid=second.title
    await route.fulfill({response,json})
  }))
  await p.waitForSelector('a[href*="/recipe/"]')
  assert.ok(valid)
  await p.getByText(valid,{exact:true}).first().waitFor()
  await p.close()
})
for(const [ref,editing] of [['FR-12',false],['FR-13',true]]){
  test(ref+' | Required field feedback and no write on blank title',async()=>{
    const p=await open(editing?'/edit-recipe/'+recipeId:'/submit-recipe',owner)
    const field=p.locator(titleInput)
    if(editing)assert.equal(await field.inputValue(),title)
    await field.fill('')
    const writes=[]
    p.on('request',r=>{if(['POST','PUT'].includes(r.method())&&r.url().includes('/api/recipes'))writes.push(r.method())})
    await p.click('form button[type=submit]')
    await wait(250)
    assert.ok(await field.evaluate(e=>e.validity.valueMissing && !!e.validationMessage && e===document.activeElement))
    assert.equal(writes.length,0)
    const r=await fetch(fixture.base+'/api/recipes'+(editing?'/'+recipeId:''),{method:editing?'PUT':'POST',
      headers:{authorization:'Bearer '+fixture.token(owner),'content-type':'application/json'},body:JSON.stringify({title:'',ingredients:[]})})
    assert.equal(r.status,400)
    assert.equal((await fixture.sql('SELECT title FROM recipes WHERE id=?',[recipeId]))[0].title,title)
    await p.close()
  })
}
test('FR-12 | Invalid time and portions rejected without creating a dish',async()=>{
  const p=await open('/submit-recipe',owner)
  for(const [sel,value] of [[titleInput,'Món thử'],['textarea[placeholder*="nguồn gốc"]','Mô tả'],['input[placeholder*="Định lượng"]','200g'],
    ['input[placeholder*="Tên nguyên liệu"]','Cải'],['textarea[placeholder*="chi tiết"]','Nấu chín']])await p.fill(sel,value)
  const nums=p.locator('section').filter({hasText:'Thông số chi tiết'}).locator('input[type=number]')
  const count=async()=>(await fixture.sql("SELECT COUNT(*) AS n FROM recipes WHERE author_id=?",[owner.id]))[0].n
  const initial=await count()
  for(const n of [0,1,2])await nums.nth(n).fill('-2')
  let msg=''
  p.once('dialog',d=>{msg=d.message()})
  const native=await nums.evaluateAll(ns=>ns.slice(0,3).every(n=>!n.validity.valid))
  await nums.first().scrollIntoViewIfNeeded()
  const submit=native?null:p.waitForResponse(r=>r.url().endsWith('/api/recipes')&&r.request().method()==='POST')
  await p.click('form button[type=submit]')
  if(submit) assert.equal((await submit).status(),400)
  await nums.first().scrollIntoViewIfNeeded()
  await wait(350)
  await screenshots(p,'recipe-duration')
  assert.ok(native||msg.trim().length>0,'Phải thông báo khi không thể đăng món')
  assert.equal(await count(),initial)
  await p.close()
})
test('FR-06 | Expired token during edit redirects to login with feedback',async()=>{
  const p=await open('/edit-recipe/'+recipeId,owner)
  await p.fill(titleInput,'Món đổi tên')
  const expired=backend('jsonwebtoken').sign(owner,process.env.JWT_SECRET,{expiresIn:-60})
  await p.evaluate(v=>localStorage.setItem('token',v),expired)
  const messages=[]
  p.on('dialog',d=>messages.push(d.message()))
  const response=p.waitForResponse(r=>r.url().includes('/api/recipes/')&&r.request().method()==='PUT')
  await p.click('form button[type=submit]')
  assert.equal((await response).status(),401)
  await p.waitForURL('**/login')
  assert.ok(/hết hạn/i.test(messages.join(' ')+await p.locator('body').innerText()),'Không thấy thông báo hết phiên khi về trang đăng nhập')
  await p.close()
})
for(const [ref,hint,type] of [['FR-16','Chia sẻ cảm nhận','comments'],['FR-15','Chia sẻ trải nghiệm','reviews']]){
  test(ref+' | Guest is prompted to sign in before posting '+type,async()=>{
    const p=await open('/recipe/'+recipeId)
    const field=p.locator('textarea[placeholder*="'+hint+'"]')
    await field.fill('Món rau nấu nhanh')
    const writes=[]
    p.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/'+type))writes.push(type)})
    await field.locator('xpath=ancestor::form').locator('[type=submit]').click()
    await p.waitForSelector('dialog[open] #auth-prompt-message')
    assert.match(await p.innerText('#auth-prompt-message'),/đăng nhập/i)
    await screenshots(p,'guest-'+type)
    assert.deepEqual(writes,[])
    await p.getByRole('dialog').getByRole('button',{name:'Đăng nhập',exact:true}).click()
    await p.waitForURL('**/login')
    await p.close()
  })
}
test('FR-15 | Updating an existing review preserves a single rating and the new comment',async()=>{
  const user={id:3,role:'user',fullName:'Người đánh giá'}
  const note='Rau xanh giòn, canh rất ngon'
  const response=await fetch(fixture.base+'/api/recipes/'+recipeId+'/reviews',{method:'POST',headers:{
    'content-type':'application/json',authorization:'Bearer '+fixture.token(user)},body:JSON.stringify({rating:5,comment:note})})
  assert.equal(response.status,201)
  const p=await open('/recipe/'+recipeId,user)
  await p.getByText(note,{exact:true}).first().waitFor()
  const field=p.locator('textarea[placeholder*="Chia sẻ trải nghiệm"]')
  await field.scrollIntoViewIfNeeded()
  await screenshots(p,'review-original')
  console.log('FR-15 existing comment prefilled:',(await field.inputValue())===note)
  await p.click('button[title="3 sao"]')
  await field.fill('Lần hai, ba sao')
  const response2=p.waitForResponse(r=>r.url().endsWith('/reviews')&&r.request().method()==='POST')
  await field.locator('xpath=ancestor::form').locator('[type=submit]').click()
  const status=(await response2).status()
  const rows=await fixture.sql('SELECT rating,comment FROM reviews WHERE user_id=? AND recipe_id=?',[user.id,recipeId])
  console.log('FR-15 second submission HTTP',status,'stored ratings',rows.map(r=>r.rating))
  assert.deepEqual(rows.map(r=>+r.rating),[3])
  assert.ok([200,201].includes(status))
  assert.equal(rows[0].comment,'Lần hai, ba sao')
  await p.getByText('Lần hai, ba sao',{exact:true}).first().waitFor()
  await screenshots(p,'review-updated')
  await p.close()
})

test('FR-34 FR-36 | Dashboard totals and moderation survive a full page reload',async()=>{
  const {sql}=fixture
  const [admin]=await sql("SELECT id,role,username FROM users WHERE role='admin' LIMIT 1")
  assert.ok(admin)
  // Keep the reference dashboard at 12 users and 30 dishes including two pending.
  await sql('DELETE FROM recipes WHERE id > 28')
  const [{n}]=await sql('SELECT COUNT(*) AS n FROM users')
  for(let i=n;i<12;i++)await sql('INSERT INTO users(username,email,password_hash,full_name) VALUES(?,?,?,?)',
    ['sample'+i,'sample'+i+'@example.com','fixture','Bếp '+i])
  const prefix='Canh thử quản trị '
  for(const n of [1,2])await sql("INSERT INTO recipes (author_id,title,slug,status) VALUES(?,?,?,'pending')",[owner.id,prefix+n,'canh-quan-tri-'+n])
  const p=await open('/admin',admin)
  const totals=async()=>{
    for(const [name,label] of [['users','Tổng Người Dùng'],['recipes','Tổng Công Thức']]){
      const [{n}]=await sql('SELECT COUNT(*) AS n FROM '+name)
      await p.getByText(label,{exact:true}).locator('..').getByText(String(n),{exact:true}).waitFor()
    }
  }
  await totals()
  await screenshots(p,'admin-dashboard')
  const moderation=async()=>{
    const pending=p.waitForResponse(r=>r.url().includes('/admin/recipes?status=pending')&&r.status()===200)
    await p.getByText('Duyệt bài',{exact:true}).click()
    await pending
  }
  await moderation()
  for(const [i,action] of [[1,'Phê duyệt'],[2,'Từ chối']]){
    const row=p.locator('tr').filter({hasText:prefix+i})
    await row.getByTitle(action,{exact:true}).click()
    await row.waitFor({state:'detached'})
    await p.getByText(i===1?/Phê duyệt công thức thành công/i:/Đã từ chối và xóa công thức/i).first().waitFor()
    await p.reload()
    await totals()
    await moderation()
    if(i===1)await p.getByText(prefix+2,{exact:true}).waitFor()
    else await p.waitForSelector('text=/Không còn công thức|Hành động phê duyệt/i')
    assert.equal(await row.count(),0)
    const states=await sql('SELECT status FROM recipes WHERE title=?',[prefix+i])
    assert.deepEqual(states.map(r=>r.status),i===1?['published']:[])
  }
  await p.close()
})
