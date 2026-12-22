// Exercise the application's middleware in isolation. No credentials, mail or AI requests.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { start, backend } = require('./mysql-fixture.cjs')

let cleanup
before(async () => {
  // Loading the routers also initializes the backend. Keep all side effects in a disposable DB.
  await start({ after: fn => { cleanup = fn } })
})
after(async () => cleanup?.())

function limiter(group, path) {
  const router = backend('./src/routes/' + group + '.routes')
  const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods.post)
  const middleware = route?.route.stack.find(layer => typeof layer.handle.getKey === 'function')
  assert.ok(middleware, 'Missing rate limiter for ' + path)
  return middleware.handle
}

async function verify(label, middleware, limit, seconds) {
  const app = backend('express')()
  app.post('/test', middleware, (_, res) => res.sendStatus(204))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const request = () => fetch('http://127.0.0.1:' + server.address().port + '/test', {method: 'POST'})
    for (let i = 1; i <= limit; i++) {
      const response = await request()
      assert.equal(response.status, 204)
      assert.equal(response.headers.get('ratelimit-policy'), limit + ';w=' + seconds)
      assert.equal(response.headers.get('ratelimit-remaining'), String(limit - i))
    }
    const blocked = await request()
    assert.equal(blocked.status, 429)
    assert.equal((await blocked.json()).success, false)
    console.log(label, limit, 'per', seconds, 'seconds, next request', blocked.status)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

test('NF-04 | Independent 15-minute limits on four account operations', async () => {
  await verify('login', limiter('auth', '/login'), 5, 900)
  await verify('register', limiter('auth', '/register'), 5, 900)
  await verify('forgot', limiter('auth', '/auth/forgot-password'), 3, 900)
  await verify('reset', limiter('auth', '/auth/reset-password'), 5, 900)
})

test('NF-05 | Shared AI and community quotas, separate contact quota', async () => {
  const ai = limiter('ai', '/ai/fridge-suggest')
  for (const path of ['/ai/step-timers', '/recipes/:id/step-timers', '/ai/distribute-dishes']) {
    assert.equal(limiter('ai', path), ai)
  }
  const write = limiter('community', '/community/posts')
  assert.equal(limiter('community', '/community/events'), write)
  await verify('AI', ai, 10, 60)
  await verify('community', write, 30, 60)
  await verify('contact', limiter('contact', '/contact'), 10, 60)
})
