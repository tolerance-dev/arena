import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const RECIPE = JSON.parse(readFileSync(join(ROOT, 'recipe.json'), 'utf8'));
const WISHES = JSON.parse(readFileSync(join(ROOT, 'wishes.json'), 'utf8'));

export const LETTERS_FOR_WISH = 3;
export const LETTERS_FOR_RECIPE = 3;
const TEXT_MIN = 15;
const TEXT_MAX = 400;
const SIGN_MAX = 40;
const BODY_MAX = 8 * 1024;

// Письма посетителей видят только они сами: в ответ приходит одно из готовых пожеланий.
// Номер посетителя случайный, поэтому и пожелание случайное, но после обновления страницы оно то же.
const wishFor = (visitor) => ({
  text: WISHES[parseInt(visitor.slice(0, 8), 16) % WISHES.length],
  sign: 'Утиная почта',
});

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS letters (
      id INTEGER PRIMARY KEY,
      author TEXT NOT NULL,
      text TEXT NOT NULL,
      sign TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS letters_author ON letters(author);
  `);

  const own = db.prepare(`
    SELECT text, sign FROM letters WHERE author = ? ORDER BY id`);
  const add = db.prepare('INSERT INTO letters (author, text, sign) VALUES (?, ?, ?)');
  return {
    own: (author) => own.all(author),
    add: (author, text, sign) => add.run(author, text, sign),
    close: () => db.close(),
  };
}

const squash = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function checkLetter(body, previous) {
  const text = typeof body?.text === 'string' ? body.text.trim().replace(/\n{3,}/g, '\n\n') : '';
  const sign = typeof body?.sign === 'string' ? body.sign.trim().replace(/\s+/g, ' ') : '';

  if (text.length < TEXT_MIN || squash(text).split(' ').length < 3) {
    throw new HttpError(422, 'Слишком коротко. Напишите хотя бы три слова, так будет приятнее.');
  }
  if (text.length > TEXT_MAX) throw new HttpError(422, `Сократите письмо до ${TEXT_MAX} знаков.`);
  if (sign.length > SIGN_MAX) throw new HttpError(422, `Сократите подпись до ${SIGN_MAX} знаков.`);
  if (/https?:|www\.|t\.me\//i.test(`${text} ${sign}`)) {
    throw new HttpError(422, 'Уберите ссылку: в письмах только пожелания.');
  }
  if (previous.some((l) => squash(l.text) === squash(text))) {
    throw new HttpError(422, 'Такое письмо вы уже отправили. Напишите другое.');
  }
  return { text, sign };
}

async function readJson(req) {
  // Требование JSON не даёт чужому сайту отправить письмо обычной формой.
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(415, 'Ожидается JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_MAX) throw new HttpError(413, 'Письмо слишком большое.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Не удалось прочитать письмо.');
  }
}

function visitor(req, res) {
  const known = req.headers.cookie?.match(/(?:^|;\s*)visitor=([0-9a-f-]{36})(?:;|$)/)?.[1];
  if (known) return known;
  const id = randomUUID();
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `visitor=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`);
  return id;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function sendFile(res, pathname) {
  const file = normalize(join(PUBLIC, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(PUBLIC + sep) || !TYPES[extname(file)]) throw new HttpError(404, 'Страница не найдена.');
  let data;
  try {
    data = await readFile(file);
  } catch {
    throw new HttpError(404, 'Страница не найдена.');
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)], 'Cache-Control': 'no-cache' });
  res.end(data);
}

export function createApp(dbPath) {
  const store = openStore(dbPath);

  const stateOf = (id) => {
    const letters = store.own(id);
    return {
      letters,
      wish: letters.length >= LETTERS_FOR_WISH ? wishFor(id) : null,
      recipe: letters.length >= LETTERS_FOR_RECIPE ? RECIPE : null,
    };
  };

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);

      if (pathname === '/api/me' && req.method === 'GET') {
        sendJson(res, 200, stateOf(visitor(req, res)));
      } else if (pathname === '/api/letters' && req.method === 'POST') {
        const id = visitor(req, res);
        const body = await readJson(req);
        // Дальше всё синхронно, поэтому параллельные запросы не обойдут лимит.
        const previous = store.own(id);
        if (previous.length >= LETTERS_FOR_RECIPE) throw new HttpError(409, 'Все три письма уже отправлены.');
        const { text, sign } = checkLetter(body, previous);
        store.add(id, text, sign);
        sendJson(res, 201, stateOf(id));
      } else if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        await sendFile(res, pathname);
      } else {
        throw new HttpError(404, 'Страница не найдена.');
      }
    } catch (error) {
      const known = error instanceof HttpError || error instanceof URIError;
      if (!known) console.error(error);
      if (res.headersSent) return res.end();
      sendJson(res, error.status ?? (known ? 400 : 500), {
        error: error instanceof HttpError ? error.message : 'На почте сбой. Попробуйте ещё раз.',
      });
    }
  });
  server.on('close', () => store.close());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dataDir = process.env.DATA_DIR ?? join(ROOT, 'data');
  mkdirSync(dataDir, { recursive: true });
  const port = Number(process.env.PORT ?? 3000);
  createApp(join(dataDir, 'letters.db')).listen(port, () => {
    console.log(`Утиная почта открыта: http://localhost:${port}`);
  });
}
