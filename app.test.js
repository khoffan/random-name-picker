process.env.ADMIN_PASSWORD = 'test-password-123';
process.env.DB_FILE = ':memory:';
process.env.PORT = '0';

const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const server = require('./app');

let cookie = '';

const call = async (method, path, body) => {
  const response = await fetch(`http://localhost:${server.address().port}${path}`, {
    method,
    headers: { cookie },
    body: body && JSON.stringify(body)
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
};

after(() => server.close());

test('needs a valid session', async () => {
  assert.equal((await call('GET', '/api/events')).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'wrong' })).status, 403);

  cookie = `session=${Date.now() + 100000}.${'0'.repeat(64)}`;
  assert.equal((await call('GET', '/api/events')).status, 401);

  const { status, headers } = await call('POST', '/api/login', { password: 'test-password-123' });
  assert.equal(status, 200);
  [cookie] = headers.get('set-cookie').split(';');
  assert.equal((await call('GET', '/api/events')).status, 200);

  // The signature covers the expiry
  const valid = cookie;
  cookie = valid.replace(/=(\d)/, '=9$1');
  assert.equal((await call('GET', '/api/events')).status, 401);
  cookie = valid;
});

test('keeps the draws of each event apart', async () => {
  const first = `/api/events/${(await call('POST', '/api/events', { name: 'งาน 1' })).body.id}`;
  const second = `/api/events/${(await call('POST', '/api/events', { name: 'งาน 2', names: ['ก'] })).body.id}`;
  await call('POST', `${first}/names`, { names: ['ก', 'ก', 'ข'] });
  await call('POST', `${first}/prizes`, { name: 'รางวัลที่ 1', quantity: 1 });
  assert.equal((await call('POST', `${first}/prizes`, { name: 'รางวัลที่ 1', quantity: 1 })).status, 409);

  // Retrying must neither add the winner twice nor remove the other person with the same name
  const winner = { name: 'ก', prize: 'รางวัลที่ 1', time: 1000 };
  await call('POST', `${first}/winners`, winner);
  await call('POST', `${first}/winners`, winner);
  let event = (await call('GET', first)).body;
  assert.deepEqual(event.winners, [winner]);
  assert.deepEqual(event.names.map(({ removed }) => removed), [1, 0, 0]);
  assert.equal((await call('GET', second)).body.names[0].removed, 0);

  // Cannot delete through another event
  await call('DELETE', `${second}/names/${event.names[0].id}`);
  assert.equal((await call('GET', first)).body.names.length, 3);

  await call('POST', `${first}/restore`);
  event = (await call('GET', first)).body;
  assert.equal(event.names.filter(({ removed }) => removed).length, 0);
  assert.equal(event.winners.length, 1);

  await call('DELETE', `${first}/winners`);
  assert.equal((await call('GET', first)).body.winners.length, 0);

  await call('DELETE', first);
  assert.equal((await call('GET', first)).status, 404);
  assert.equal((await call('GET', '/api/events')).body.length, 1);
});

test('keeps winners in the draw when the event says so', async () => {
  const { body: { id } } = await call('POST', '/api/events', { name: 'งาน 3', names: ['ก'], removeWinner: false });
  await call('POST', `/api/events/${id}/winners`, { name: 'ก', time: 1 });
  assert.equal((await call('GET', `/api/events/${id}`)).body.names[0].removed, 0);
});

test('rejects invalid input without saving part of it', async () => {
  const count = (await call('GET', '/api/events')).body.length;
  assert.equal((await call('POST', '/api/events', { name: ' ' })).status, 400);
  assert.equal((await call('POST', '/api/events', { name: 'งาน', names: ['ก', 5] })).status, 400);
  assert.equal((await call('GET', '/api/events')).body.length, count);
});

test('does not serve files outside dist', async () => {
  assert.equal((await call('GET', '/..%2fapp.js')).status, 404);
  assert.equal((await call('GET', '/..%2fdata%2frandom-name.db')).status, 404);
});

test('limits failed logins', async () => {
  await Array.from({ length: 20 }).reduce(
    (previous) => previous.then(() => call('POST', '/api/login', { password: 'wrong' })),
    Promise.resolve()
  );
  assert.equal((await call('POST', '/api/login', { password: 'test-password-123' })).status, 429);
});
