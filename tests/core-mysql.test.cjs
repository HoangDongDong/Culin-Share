const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const {start} = require('./mysql-fixture.cjs')
let sql, base, sent, admin, cook, guest, recipe
const account = {username:'cook08',email:'cook08@example.com',full_name:'Bếp Tám',password:'BepVui2026!'}
const item = {title:'Canh đậu',description:'Canh đậu nóng',ingredients:['Đậu'],steps:[{instruction:'Luộc đậu',timer_seconds:60}],categoryIds:[1],servings:2}
let cleanup
require('node:test').after(async()=>cleanup?.())
before(async () => {
  const fixture = await start({after:fn=>{cleanup=fn}})
  ;({sql, base, sent} = fixture)
  await sql('DELETE FROM recipes WHERE id > 30')
  for(let id=8;id<=12;id++){
    await sql('INSERT INTO users(id,username,email,password_hash,full_name,role,is_verified,phone,daily_budget) VALUES(?,?,?,?,?,?,1,?,?)',
      [id,'chef'+id,'chef'+id+'@example.com','fixture','Bếp '+id,id===12?'admin':'user','0901234567',50000])
  }
  admin=fixture.token({id:12,role:'admin'})
  cook=fixture.token({id:8,role:'user'})
  guest=fixture.token({id:9,role:'user'})
  ;[recipe]=await sql("SELECT * FROM recipes WHERE status='published' ORDER BY id LIMIT 1")
})
async function call(method,path,token,body,status=200) {
  const res=await fetch(base+(path.startsWith('/user/')||path==='/admin/profile'?'':'/api')+path,{
    method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
    body:JSON.stringify(body)
  })
  const json=await res.json()
  assert.equal(res.status,status,method+' '+path+' HTTP '+res.status+' '+(json.message||''))
  assert.equal(json.success,status<400)
  return status<400 ? json.data : json.message
}
const get=(path,token,status)=>call('GET',path,token,undefined,status)
const post=(path,token,data={},status)=>call('POST',path,token,data,status)
const put=(path,token,data,status)=>call('PUT',path,token,data,status)
const del=(path,token,status)=>call('DELETE',path,token,undefined,status)
test('FR-34 | Admin totals agree with 12 users and 30 recipes',async()=>{
  const {summary}=await get('/admin/stats',admin)
  assert.deepEqual([summary.totalUsers,summary.totalRecipes],[12,30])
  assert.equal((await get('/admin/users',admin)).length,12)
  assert.equal((await get('/admin/recipes',admin)).length,30)
})
test('FR-03 | Unverified account blocked then verification enables login',async()=>{
  const {email,username,password}=account
  const created=await post('/register',null,account,201)
  assert.equal(created.email,email)
  assert.equal(sent.at(-1).to,email)
  assert.match(await post('/login',null,{username,password},403),/OTP/)
  await post('/verify-otp',null,{email,otp:sent.at(-1).otp})
  assert.equal((await post('/login',null,{username,password})).user.id,created.userId)
})
test('Recovery | mail transport captured, reset invalidates previous password',async()=>{
  const {email,username,password}=account
  await post('/auth/forgot-password',null,{email})
  const newPassword='BepXanh2026!'
  await post('/auth/reset-password',null,{email,otp:sent.at(-1).otp,newPassword,confirmPassword:newPassword})
  await post('/login',null,{username,password},401)
  const login=await post('/login',null,{username,password:newPassword})
  assert.ok(login.token)
  await put('/user/password',login.token,{currentPassword:newPassword,newPassword:password})
})
test('Profile | edit, read back and calculate nutrition',async()=>{
  await put('/user/profile',cook,{fullName:'Bếp thử',bio:'Món miền Nam',cuisinePreferences:['Việt Nam']})
  const profile=await get('/user/profile',cook)
  assert.equal(profile.bio,'Món miền Nam')
  await put('/user/health-stats',cook,{height:170,weight:65,age:26,activity_level:'sedentary',gender:'male'})
  const publicProfile=await get('/users/8')
  assert.equal(publicProfile.id,8)
  assert.ok(['password_hash','otp_code','password','otp'].every(k=>!(k in publicProfile)))
  assert.ok(Array.isArray(await get('/chefs/ranking')))
})
for(const [field,value] of [['phone','09AB12345'],['daily_budget',-100000]]) {
  test('FR-07 | Reject invalid '+field+' and retain stored value',async()=>{
    const read=async()=>(await sql('SELECT phone,daily_budget FROM users WHERE id=8'))[0]
    const prev=await read()
    await put('/user/profile',cook,{[field]:value},400)
    assert.deepEqual(await read(),prev)
  })
}
test('Catalog | category list, ranking, home and slug detail',async()=>{
  assert.ok((await get('/categories')).length)
  assert.equal((await get('/categories/1')).id,1)
  assert.ok((await get('/recipes/ranking')).mostSaved.length)
  assert.equal((await get('/recipes/slug/'+recipe.slug)).id,recipe.id)
  assert.ok(await get('/home'))
})
test('Search | sorted pages and suggestions',async()=>{
  assert.equal((await get('/recipes?page=1&limit=2&sort=rating&minTime=0&maxCalories=99999')).length,2)
  assert.ok(Array.isArray(await get('/recipes/suggestions?q=ca')))
})
test('FR-10 | Literal punctuation yields an empty list',async()=>{
  assert.deepEqual(await get('/recipes?q='+encodeURIComponent("!%_#'&")),[])
})
test('FR-10 | Unknown difficulty gives 400',async()=>{
  assert.match(await get('/recipes?difficulty=unknown',null,400),/Độ khó/)
})
test('FR-11 | Private draft visible only to its author or admin',async()=>{
  const draft=await post('/recipes',cook,{...item,status:'draft'},201)
  assert.equal(draft.status,'draft')
  await get('/recipes/'+draft.id,guest,404)
  await get('/recipes/slug/'+draft.slug,null,404)
  await del('/recipes/'+draft.id,guest,403)
  const edit=await put('/recipes/'+draft.id,cook,{...item,title:'Canh đậu xanh'})
  assert.equal(edit.title,'Canh đậu xanh')
  assert.equal(edit.ingredients.length,1)
  await del('/recipes/'+draft.id,cook)
  await get('/recipes/'+draft.id,cook,404)
})
for(const status of ['published','deleted']){
  test('FR-36 | Moderation persists '+status+' and clears pending list',async()=>{
    const {id}=await post('/recipes',cook,{...item,title:item.title+status,status:'pending'},201)
    const pending=async()=>(await get('/admin/recipes?status=pending',admin)).some(r=>r.id===id)
    assert.ok(await pending())
    if(status==='deleted')await del('/admin/recipes/'+id,admin)
    else await put('/admin/recipes/'+id+'/status',admin,{status})
    assert.equal(await pending(),false)
    const rows=await sql('SELECT status FROM recipes WHERE id=?',[id])
    if(status==='deleted')assert.deepEqual(rows,[])
    else {
      assert.equal(rows[0].status,status)
      await del('/admin/recipes/'+id,admin)
    }
  })
}
test('Comments | nested reply, read back and delete',async()=>{
  const path='/recipes/'+recipe.id+'/comments'
  const comment=await post(path,cook,{content:'Canh ngon'},201)
  const reply=await post(path,guest,{content:'Cảm ơn',parentId:comment.id},201)
  assert.ok((await get(path)).length)
  const detail=await get('/recipes/'+recipe.id)
  assert.ok(detail.comments.find(c=>c.id===comment.id).replies.some(r=>r.id===reply.id))
  await del('/comments/'+reply.id,guest)
  await del('/comments/'+comment.id,cook)
})
test('Reviews | create, update rating and delete',async()=>{
  const path='/recipes/'+recipe.id+'/reviews'
  const review=await post(path,cook,{rating:5,comment:'Dễ nấu'},201)
  assert.ok((await get(path)).some(r=>r.id===review.id && +r.rating===5))
  await put('/reviews/'+review.id,cook,{rating:4,comment:'Khá dễ'})
  assert.ok((await get(path)).some(r=>r.id===review.id && +r.rating===4))
  await del('/reviews/'+review.id,cook)
})
test('Collections | save, move, unsave',async()=>{
  const path='/recipes/'+recipe.id
  await post(path+'/save',cook)
  assert.ok((await get('/me/saved-recipes',cook)).some(r=>r.id===recipe.id))
  await post(path+'/save',cook)
  await put(path+'/saved-collection',cook,{collection:'quick_dinner'})
  assert.deepEqual((await get('/me/saved-recipes',cook)).filter(r=>r.id===recipe.id).map(r=>r.collection_name),['quick_dinner'])
  assert.ok(await get(path+'/saved-status',cook))
  await del(path+'/save',cook)
  assert.equal((await get('/me/saved-recipes',cook)).length,0)
})
test('Follow | both directions, notifications, mark as read and unfollow',async()=>{
  await post('/users/8/follow',guest)
  assert.ok((await get('/users/8/followers')).some(u=>u.id===9))
  assert.ok((await get('/users/9/following')).some(u=>u.id===8))
  assert.ok(await get('/users/8/follow-status',guest))
  const {notifications:notes}=await get('/notifications',cook)
  assert.ok(notes.length)
  assert.ok((await get('/notifications/unread-count',cook)).unreadCount>0)
  await put('/notifications/'+notes[0].id+'/read',cook,{})
  await put('/notifications/read-all',cook,{})
  assert.equal(+((await get('/notifications/unread-count',cook)).unreadCount),0)
  await del('/users/8/follow',guest)
})
for(const [ref,method,path,pattern] of [
  ['FR-16','DELETE','/comments/999999',/bình luận/i],
  ['FR-14','POST','/recipes/999999/save',/công thức/i],
]) test(ref+' | Missing resource '+path,async()=>{
  assert.match(await call(method,path,cook,{},404),pattern)
})
test('FR-17 | Refuse blank ingredient before AI',async()=>{
  assert.match(await post('/ai/fridge-suggest',cook,{ingredients:['   ']},400),/nguyên liệu/)
})
test('Community | post, like, save, comment, remove',async()=>{
  const path='/community/posts'
  const {id}=await post(path,cook,{content:'Mẹo nấu ăn',recipeIds:[recipe.id]})
  const one=path+'/'+id
  assert.equal((await get(one)).id,id)
  await put(one+'/like',guest,{})
  await put(one+'/save',guest,{})
  await put(one+'/like',guest,{})
  await put(one+'/save',guest,{})
  for(const table of ['community_post_likes','community_saved_posts']){
    assert.equal((await sql('SELECT post_id FROM '+table+' WHERE post_id=? AND user_id=9',[id])).length,1)
  }
  assert.ok((await get(path+'?tab=saved',guest)).posts.some(p=>p.id===id))
  const parent=await post(one+'/comments',guest,{content:'Hay quá'})
  const reply=await post(one+'/comments',cook,{content:'Cảm ơn',parentId:parent.id})
  const child=(await get(one+'/comments')).comments.find(r=>r.id===reply.id)
  assert.deepEqual([child.post_id,child.parent_id,child.user_id],[id,parent.id,8])
  await del(one+'/like',guest)
  await del(one+'/save',guest)
  await del(one,cook)
  await get(one,null,404)
})
test('Admin | category lifecycle and role checks',async()=>{
  await get('/admin/stats',cook,403)
  await get('/admin/users',null,401)
  const c=await post('/admin/categories',admin,{name:'Món thử nghiệm',description:'Bếp'},201)
  assert.equal((await get('/categories/'+c.id)).name,'Món thử nghiệm')
  await sql('INSERT INTO recipe_categories(recipe_id,category_id) VALUES(?,?)',[recipe.id,c.id])
  await del('/admin/categories/'+c.id,admin)
  assert.equal((await sql('SELECT recipe_id FROM recipe_categories WHERE category_id=?',[c.id])).length,0)
  assert.equal((await get('/recipes/'+recipe.id)).id,recipe.id)
  await put('/admin/users/10/role',admin,{role:'admin'})
  assert.equal((await get('/admin/users',admin)).find(u=>u.id===10).role,'admin')
  await put('/admin/users/10/role',admin,{role:'user'})
  await get('/admin/reports',admin)
})
test('Contact | submit and retrieve message',async()=>{
  await post('/contact',null,{name:'Người thử',email:'test@example.com',subject:'Góp ý',message:'Cần thêm món ăn chay'},201)
  assert.match(JSON.stringify(await get('/admin/contacts',admin)),/món ăn chay/)
})

test('Admin | reject invalid changes and protect own account',async()=>{
  await put('/admin/users/12/role',admin,{role:'user'},400)
  await put('/admin/users/11/role',admin,{role:'unknown'},400)
  await put('/admin/recipes/1/status',admin,{status:'unknown'},400)
  await del('/admin/users/12',admin,400)
  await post('/admin/categories',admin,{},400)
  await del('/admin/users/11',admin)
  assert.ok(!(await get('/admin/users',admin)).some(u=>u.id===11))
})
test('Fridge history | empty list, missing entry and invalid portions',async()=>{
  await get('/ai/fridge-history',cook)
  await get('/ai/fridge-history/99999',cook,404)
  await del('/ai/fridge-history/99999',cook,404)
  await post('/ai/fridge-suggest',cook,{ingredients:['Đậu'],peopleCount:0},400)
  await post('/ai/distribute-dishes',cook,{},400)
})
test('Guests | blocked when posting a comment or review',async()=>{
  await post('/recipes/'+recipe.id+'/comments',null,{content:'Món ngon'},401)
  await post('/recipes/'+recipe.id+'/reviews',null,{rating:4},401)
})

test('Session | sign in, renew session, revoke and confirm logout',async()=>{
  const headers={'x-culin-session':'1','content-type':'application/json'}
  const request=(path,body)=>fetch(base+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)})
  const login=await request('login',{username:account.username,password:account.password,remember:true})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  headers.authorization='Bearer '+(await login.json()).data.token
  const refresh=await request('auth/refresh',{})
  assert.equal(refresh.status,200)
  headers.cookie=refresh.headers.get('set-cookie').split(';')[0]
  const token=(await refresh.json()).token
  assert.equal((await get('/user/profile',token)).username,account.username)
  headers.authorization='Bearer '+token
  assert.equal((await request('auth/logout',{})).status,200)
  await get('/user/profile',token,401)
  assert.equal((await request('auth/refresh',{})).status,401)
})
test('Profile | role separation, avatar required, password validation',async()=>{
  await get('/admin/profile',cook,403)
  assert.equal((await get('/admin/profile',admin)).role,'admin')
  await get('/users/999999',null,404)
  await post('/user/avatar',cook,{},400)
  await put('/user/password',cook,{},400)
  await put('/user/password',cook,{currentPassword:'old',newPassword:'abc'},400)
})
test('Recipe | negative time and invalid portions refused independently',async()=>{
  for(const key of ['prep_time_minutes','cook_time_minutes','servings'])
    await post('/recipes',cook,{...item,[key]:-2},400)
})
test('FR-31 | Reject a self-follow and keep repeated follows unique',async()=>{
  const notifications=()=>sql("SELECT id FROM notifications WHERE user_id=8 AND sender_id=9 AND type='follow'")
  const initial=(await notifications()).length
  await post('/users/8/follow',cook,{},400)
  await post('/users/8abc/follow',guest,{},400)
  await post('/users/8/follow',guest)
  await post('/users/8/follow',guest)
  const rows=await sql('SELECT follower_id FROM follows WHERE following_id=8 AND follower_id IN (8,9)')
  assert.deepEqual(rows.map(r=>r.follower_id),[9])
  assert.equal((await notifications()).length,initial+1)
  await del('/users/8/follow',guest)
})
test('FR-31 | A missing author cannot produce a successful follow',async()=>{
  const [user]=await sql('SELECT id FROM users WHERE id=999999')
  assert.equal(user,undefined)
  const res=await fetch(base+'/api/users/999999/follow',{method:'POST',headers:{authorization:'Bearer '+cook}})
  const body=await res.json()
  const rows=await sql('SELECT follower_id FROM follows WHERE follower_id=8 AND following_id=999999')
  const notices=await sql("SELECT id FROM notifications WHERE user_id=999999 AND type='follow'")
  console.log('FR-31 missing author',res.status,body.success,body.message,'stored links',rows.length,'notifications',notices.length)
  assert.equal(rows.length,0)
  assert.equal(notices.length,0)
  assert.equal(res.status,404)
  assert.equal(body.success,false)
  assert.match(body.message,/Không tìm thấy tác giả/)
})
test('FR-36 | Publish then withdraw a dish and confirm guest visibility',async()=>{
  const dish=await post('/recipes',cook,{...item,title:'Canh cải kiểm duyệt'},201)
  assert.equal(dish.status,'pending')
  await get('/recipes/'+dish.id,null,404)
  await put('/admin/recipes/'+dish.id+'/status',admin,{status:'published'})
  assert.equal((await get('/recipes/'+dish.id)).id,dish.id)
  await put('/admin/recipes/'+dish.id+'/status',admin,{status:'draft'})
  await get('/recipes/'+dish.id,null,404)
  await del('/recipes/'+dish.id,cook)
})
test('FR-04 | Map verified Google email to the existing account with a stubbed provider',async t=>{
  const {backend}=require('./mysql-fixture.cjs')
  t.mock.method(backend('axios'),'get',async()=>({data:{email:'chef8@example.com',name:'Bếp 8'}}))
  const login=await post('/auth/google',null,{idToken:'local-test-only'})
  assert.equal(login.user.id,8)
  assert.ok(login.token)
})
test('FR-21 | Two dishes need 500 g meat, 300 g in stock, only 200 g to buy',()=>{
  const {shoppingPlan}=require('../backend/src/services/fridgeMatching.service')
  const dish=quantity=>({ingredients:[{name:'Thịt bò',quantity,unit:'g'}]})
  const list=shoppingPlan([dish(200),dish(300)],[{name:'Thịt bò',quantity:'300g'}])
  assert.deepEqual(list.shoppingList,['200 g Thịt bò'])
})
test('FR-25 FR-29 FR-38 | Report one post, admin reviews it and stores reviewer',async()=>{
  const path='/community/posts'
  const {id}=await post(path,cook,{content:'Cách nấu cơm niêu'})
  const feed=await get(path+'?limit=50')
  assert.ok(feed.posts.length<=20 && feed.posts.some(p=>p.id===id))
  await post(path+'/'+id+'/report',guest,{reason:'other',description:'Kiểm tra nội dung'})
  const report=(await get('/admin/reports',admin)).reports.find(r=>r.post_id===id)
  assert.ok(report && !report.comment_id)
  await put('/admin/reports/'+report.id+'/status',admin,{status:'reviewed'})
  const [row]=await sql('SELECT status,reviewed_by FROM community_reports WHERE id=?',[report.id])
  assert.equal(row.status,'reviewed')
  assert.equal(row.reviewed_by,12)
})
for(const [kind,action,table,column] of [
  ['challenges','join','community_challenge_participants','challenge_id'],
  ['events','register','community_event_registrations','event_id']
])test('FR-30 FR-39 | Admin publishes, user joins once and leaves '+kind,async()=>{
  const payload={title:'Bữa cơm gia đình',description:'Món Việt',location:'TP.HCM',
    startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+86400000)}
  const url='/community/'+kind
  await post(url,cook,payload,403)
  const {id}=await post(url,admin,payload)
  assert.ok((await get('/community/metadata',guest))[kind].some(r=>r.id===id))
  const subscription=url+'/'+id+'/'+action
  const count=async()=>(await sql('SELECT user_id FROM '+table+' WHERE '+column+'=? AND user_id=9',[id])).length
  await put(subscription,guest,{})
  await put(subscription,guest,{})
  assert.equal(await count(),1)
  await del(subscription,guest)
  assert.equal(await count(),0)
})
test('FR-33 FR-40 | New contact goes from pending through read to resolved',async()=>{
  const {id}=await post('/contact',null,{name:'Bếp thử',email:'bep@example.com',subject:'Tư vấn',message:'Xin tư vấn cách lưu công thức.'},201)
  const state=async()=>(await get('/admin/contacts',admin)).items.find(r=>r.id===id).status
  assert.equal(await state(),'pending')
  for(const status of ['read','resolved']){
    await put('/admin/contacts/'+id+'/status',admin,{status})
    assert.equal(await state(),status)
  }
})

test('NF-10 | Search permits 50 results per page and rejects 51',async()=>{
  const data=await get('/recipes?limit=50')
  assert.ok(data.length>0 && data.length<=50)
  await get('/recipes?limit=51',null,400)
})
