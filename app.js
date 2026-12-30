const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const {
  ADMIN_PASSWORD,
  DB_FILE = path.join(__dirname, 'data', 'random-name.db'),
  PORT = 3000
} = process.env;

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
  throw new Error('Set the ADMIN_PASSWORD environment variable to at least 8 characters.');
}

const DIST = path.join(__dirname, 'dist');
const SESSION_AGE = 7 * 24 * 60 * 60; // seconds
const MAX_BODY_SIZE = 2 * 1024 * 1024;
const MAX_FAILED_LOGINS = 20; // per minute

/* ---------- Database ---------- */

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    remove_winner INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS names (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    removed INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS names_event ON names(event_id);
  CREATE TABLE IF NOT EXISTS prizes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    UNIQUE (event_id, name)
  );
  -- Names and prizes are copied, so that the history survives editing the event
  CREATE TABLE IF NOT EXISTS winners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    prize TEXT NOT NULL DEFAULT '',
    time INTEGER NOT NULL,
    UNIQUE (event_id, time, name)
  );
`);

const all = (sql, ...values) => db.prepare(sql).all(...values);
const get = (sql, ...values) => db.prepare(sql).get(...values);
const run = (sql, ...values) => db.prepare(sql).run(...values);

const transaction = (callback) => {
  db.exec('BEGIN');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};

/* ---------- Validation ---------- */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const toText = (value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 200) {
    throw new HttpError(400, 'ข้อความต้องยาว 1-200 ตัวอักษร');
  }
  return text;
};

const toList = (value = []) => {
  if (!Array.isArray(value) || value.length > 20000) {
    throw new HttpError(400, 'รายการไม่ถูกต้อง หรือเกิน 20,000 รายการ');
  }
  return value;
};

const toInteger = (value, max = Number.MAX_SAFE_INTEGER) => {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new HttpError(400, 'ตัวเลขไม่ถูกต้อง');
  }
  return value;
};

/* ---------- Login ---------- */

const sign = (value) => crypto.createHmac('sha256', ADMIN_PASSWORD).update(value).digest('hex');
// Signing both sides gives them the same length
const isEqual = (a, b) => crypto.timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));

const isLoggedIn = (request) => {
  const [, expiry, signature] = /(?:^|;\s*)session=(\d+)\.([0-9a-f]+)/.exec(request.headers.cookie ?? '') ?? [];
  return Boolean(expiry) && isEqual(signature, sign(expiry)) && Number(expiry) > Date.now();
};

const sessionCookie = (value, age) => `session=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

// ponytail: one limit shared by everyone, so an attack can block new logins (not existing
// sessions). Limit per IP once the proxies in front of the app are known to be trusted.
let failedLogins = [];

const login = ({ password }, response) => {
  failedLogins = failedLogins.filter((time) => time > Date.now() - 60000);
  if (failedLogins.length >= MAX_FAILED_LOGINS) {
    throw new HttpError(429, 'ใส่รหัสผ่านผิดหลายครั้งเกินไป กรุณารอ 1 นาที');
  }
  if (typeof password !== 'string' || !isEqual(password, ADMIN_PASSWORD)) {
    failedLogins.push(Date.now());
    throw new HttpError(403, 'รหัสผ่านไม่ถูกต้อง');
  }
  const expiry = String(Date.now() + SESSION_AGE * 1000);
  response.setHeader('Set-Cookie', sessionCookie(`${expiry}.${sign(expiry)}`, SESSION_AGE));
};

/* ---------- API ---------- */

const addNames = (eventId, names, removed) => {
  const statement = db.prepare('INSERT INTO names (event_id, name, removed) VALUES (?, ?, ?)');
  toList(names).forEach((name) => statement.run(eventId, toText(name), removed));
};

const addWinner = (eventId, { name, prize, time }) => run(
  'INSERT OR IGNORE INTO winners (event_id, name, prize, time) VALUES (?, ?, ?, ?)',
  eventId,
  toText(name),
  prize ? toText(prize) : '',
  toInteger(time)
).changes > 0;

const listEvents = () => all(`
  SELECT id, name, created_at AS createdAt,
    (SELECT COUNT(*) FROM names WHERE event_id = events.id AND removed = 0) AS remaining,
    (SELECT COUNT(*) FROM winners WHERE event_id = events.id) AS winners
  FROM events ORDER BY id DESC
`);

// names, removedNames and winners are for importing a draw that was saved in a browser
const createEvent = (body) => transaction(() => {
  const { lastInsertRowid: id } = run(
    'INSERT INTO events (name, remove_winner, created_at) VALUES (?, ?, ?)',
    toText(body.name),
    Number(body.removeWinner !== false),
    Date.now()
  );
  addNames(id, body.removedNames, 1);
  addNames(id, body.names, 0);
  toList(body.winners).forEach((winner) => addWinner(id, winner));
  return { id };
});

const getEvent = (event) => ({
  id: event.id,
  name: event.name,
  removeWinner: Boolean(event.remove_winner),
  names: all('SELECT id, name, removed FROM names WHERE event_id = ? ORDER BY id', event.id),
  prizes: all('SELECT id, name, quantity FROM prizes WHERE event_id = ? ORDER BY id', event.id),
  winners: all('SELECT name, prize, time FROM winners WHERE event_id = ? ORDER BY time, id', event.id)
});

/** Handlers of /api/events/:id/..., keyed by method and the path after the event ID */
const eventRoutes = {
  'GET ': getEvent,
  'PATCH ': (event, body) => {
    run(
      'UPDATE events SET name = ?, remove_winner = ? WHERE id = ?',
      body.name === undefined ? event.name : toText(body.name),
      body.removeWinner === undefined ? event.remove_winner : Number(Boolean(body.removeWinner)),
      event.id
    );
  },
  'DELETE ': (event) => { run('DELETE FROM events WHERE id = ?', event.id); },
  'POST names': (event, body) => transaction(() => addNames(event.id, body.names, 0)),
  'DELETE names': (event, body, id) => {
    if (id) {
      run('DELETE FROM names WHERE event_id = ? AND id = ?', event.id, id);
    } else {
      run('DELETE FROM names WHERE event_id = ?', event.id);
    }
  },
  'POST restore': (event) => { run('UPDATE names SET removed = 0 WHERE event_id = ?', event.id); },
  'POST prizes': (event, body) => {
    const name = toText(body.name);
    const { changes } = run(
      'INSERT OR IGNORE INTO prizes (event_id, name, quantity) VALUES (?, ?, ?)',
      event.id,
      name,
      toInteger(body.quantity, 20000)
    );
    if (!changes) {
      throw new HttpError(409, `มีรางวัล "${name}" อยู่แล้ว`);
    }
  },
  'DELETE prizes': (event, body, id) => { run('DELETE FROM prizes WHERE event_id = ? AND id = ?', event.id, id); },
  // Sending the same winner again is safe, the browser retries when the connection drops
  'POST winners': (event, body) => transaction(() => {
    if (addWinner(event.id, body) && event.remove_winner) {
      run(
        'UPDATE names SET removed = 1 WHERE id = (SELECT id FROM names WHERE event_id = ? AND name = ? AND removed = 0 LIMIT 1)',
        event.id,
        toText(body.name)
      );
    }
  }),
  'DELETE winners': (event) => transaction(() => {
    run('DELETE FROM winners WHERE event_id = ?', event.id);
    run('UPDATE names SET removed = 0 WHERE event_id = ?', event.id);
  })
};

const readBody = async (request) => {
  const chunks = [];
  let size = 0;
  // eslint-disable-next-line no-restricted-syntax
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_SIZE) {
      throw new HttpError(413, 'ข้อมูลมีขนาดใหญ่เกินไป');
    }
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (body && typeof body === 'object') {
      return body;
    }
  } catch { /* handled below */ }
  throw new HttpError(400, 'ข้อมูลไม่ถูกต้อง');
};

const handleApi = async (request, response, pathname) => {
  const body = await readBody(request);
  const route = `${request.method} ${pathname}`;

  if (route === 'POST /api/login') {
    return login(body, response);
  }
  if (!isLoggedIn(request)) {
    throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
  }
  if (route === 'POST /api/logout') {
    response.setHeader('Set-Cookie', sessionCookie('', 0));
    return undefined;
  }
  if (route === 'GET /api/events') {
    return listEvents();
  }
  if (route === 'POST /api/events') {
    return createEvent(body);
  }

  const [, eventId, resource = '', id] = /^\/api\/events\/(\d+)(?:\/([a-z]+)(?:\/(\d+))?)?$/.exec(pathname) ?? [];
  const handler = eventRoutes[`${request.method} ${resource}`];
  const event = eventId && get('SELECT * FROM events WHERE id = ?', Number(eventId));
  if (!handler || !event) {
    throw new HttpError(404, 'ไม่พบข้อมูลที่ต้องการ');
  }
  return handler(event, body, Number(id));
};

/* ---------- Pages ---------- */

const PAGES = [
  [/^\/$/, 'index.html'],
  [/^\/login\/?$/, 'login.html'],
  [/^\/manage\/?$/, 'manage.html'],
  [/^\/manage\/\d+\/?$/, 'event.html'],
  [/^\/draw\/\d+\/?$/, 'draw.html'],
  [/^\/report\/\d+\/?$/, 'report.html']
];

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const servePage = async (request, response, pathname) => {
  const [, page] = PAGES.find(([pattern]) => pattern.test(pathname)) ?? [];
  const file = path.join(DIST, page ?? pathname);
  const content = file.startsWith(DIST + path.sep) && ['GET', 'HEAD'].includes(request.method)
    ? await fs.promises.readFile(file).catch(() => null)
    : null;
  if (!content) {
    throw new HttpError(404, 'ไม่พบหน้านี้');
  }
  response.setHeader('Content-Type', CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream');
  response.setHeader('Cache-Control', 'no-cache');
  response.end(request.method === 'HEAD' ? undefined : content);
};

const server = http.createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    let pathname;
    try {
      pathname = decodeURIComponent(request.url.split('?')[0]);
    } catch {
      throw new HttpError(400, 'ที่อยู่ไม่ถูกต้อง');
    }

    if (!pathname.startsWith('/api/')) {
      await servePage(request, response, pathname);
      return;
    }

    response.setHeader('Cache-Control', 'no-store');
    const result = await handleApi(request, response, pathname);
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify(result ?? {}));
  } catch (error) {
    if (!error.status) {
      console.error(error);
    }
    response.statusCode = error.status ?? 500;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ message: error.status ? error.message : 'เซิร์ฟเวอร์ขัดข้อง' }));
  }
});

// Passenger (Plesk) replaces the port with its own socket
server.listen(PORT);

module.exports = server;
