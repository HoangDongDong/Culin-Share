const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadApi(sessionRequest) {
  const storage = new Map([['token', 'current-token'], ['user', '{}'], ['fridgeItems', '[]'],
    ['fridgeSuggestions', '[{"name":"Món riêng tư"}]'], ['fridgeShoppingList', '["Gà"]']]);
  const redirects = [];
  let requestHandler, rejectHandler, expired = 0;
  const retries = [];
  const client = config => {
    const request = requestHandler(config);
    retries.push(request);
    return Promise.resolve(request);
  };
  client.interceptors = {
    request: { use: handler => { requestHandler = handler; } },
    response: { use: (_, handler) => { rejectHandler = handler; } },
  };
  const context = {
    axios: { create: () => client },
    sessionRequest,
    toast: { error() {} },
    window: {
      localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
      location: { replace: url => redirects.push(url) },
    },
    Promise,
  };
  // Execute the actual interceptor source with browser/Axios boundaries stubbed.
  const source = fs.readFileSync(path.join(__dirname, '../frontend/src/services/api.js'), 'utf8')
    .replace(/^import .*$/gm, '')
    .replaceAll('import.meta.env.VITE_API_BASE_URL', 'undefined')
    .replaceAll('export const ', 'const ')
    .replace('export default api', '');
  vm.runInNewContext(`${source}\nsetAuthExpiredHandler(() => onExpired());`, { ...context, onExpired: () => { expired++; } });
  return { storage, redirects, retries, request: config => requestHandler(config),
    reject: error => rejectHandler(error), expired: () => expired };
}

test('concurrent expired requests share one renewal and retry with the new token', async () => {
  let renewals = 0;
  const api = loadApi(async (action, authorization) => {
    renewals++;
    assert.equal(action, 'refresh');
    assert.equal(authorization, 'Bearer current-token');
    return { ok: true, status: 200, json: async () => ({ token: 'renewed-token' }) };
  });
  api.storage.set('renewableSession', '1');
  const expired = url => ({
    config: api.request({ url, headers: {} }),
    response: { status: 401, data: { code: 'ACCESS_TOKEN_EXPIRED' } },
  });
  await Promise.all([api.reject(expired('/api/recipes')), api.reject(expired('/api/ai/fridge-suggest'))]);
  assert.equal(renewals, 1);
  assert.equal(api.retries.length, 2);
  assert.ok(api.retries.every(config => config.headers.Authorization === 'Bearer renewed-token'));
  assert.deepEqual(api.redirects, []);
});

test('failed login preserves the current session and does not reload the page', async () => {
  const api = loadApi();
  const config = api.request({ url: '/api/login', headers: {} });
  assert.equal(config.headers.Authorization, undefined);
  await assert.rejects(api.reject({ config, response: { status: 401 } }));
  assert.equal(api.storage.get('token'), 'current-token');
  assert.deepEqual(api.redirects, []);
});

test('expired authenticated request clears private storage and notifies the store once', async () => {
  const api = loadApi();
  const config = api.request({ url: '/api/ai/distribute-dishes', headers: {} });
  const error = { config, response: { status: 401 } };
  await assert.rejects(api.reject(error));
  await assert.rejects(api.reject(error));
  assert.equal(api.storage.size, 0);
  assert.equal(api.expired(), 1);
  assert.deepEqual(api.redirects, ['/login']);
});

test('late 401 from an old session cannot log out the newly signed-in account', async () => {
  const api = loadApi();
  await assert.rejects(api.reject({ config: { url: '/api/notifications', headers: { Authorization: 'Bearer old-token' } }, response: { status: 401 } }));
  assert.equal(api.storage.get('token'), 'current-token');
  assert.equal(api.expired(), 0);
  assert.deepEqual(api.redirects, []);
});
