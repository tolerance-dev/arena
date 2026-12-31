import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { createApp } from './server.js';

let server;
let base;

before(async () => {
  server = createApp(':memory:').listen(0);
  await once(server, 'listening');
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

function person() {
  let cookie = '';
  const call = async (path, options = {}) => {
    const response = await fetch(base + path, { ...options, headers: { ...options.headers, cookie } });
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: response.status, body: await response.json() };
  };
  return {
    me: () => call('/api/me'),
    write: (text, sign = '') => call('/api/letters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sign }),
    }),
  };
}

test('письмо открывается на третьем, рецепт на пятом', async () => {
  const anna = person();
  for (let n = 1; n <= 5; n++) {
    const { status, body } = await anna.write(`Анна желает счастья номер ${n}`, 'Анна');
    assert.equal(status, 201);
    assert.equal(Boolean(body.wish), n >= 3);
    assert.equal(Boolean(body.recipe), n >= 5);
    if (body.wish) assert.equal(body.wish.house, true, 'своё письмо себе не приходит');
  }
  assert.equal((await anna.write('Шестое письмо уже лишнее')).status, 409);

  const boris = person();
  let last;
  for (let n = 1; n <= 3; n++) last = await boris.write(`Борис желает удачи номер ${n}`);
  assert.match(last.body.wish.text, /^Анна/);
  assert.equal(last.body.wish.house, false);

  const again = await boris.me();
  assert.equal(again.body.wish.text, last.body.wish.text, 'письмо не меняется после обновления');

  const annaNow = (await anna.me()).body;
  assert.match(annaNow.wish.text, /^Борис/, 'письмо от сайта заменяется настоящим');
  assert.equal(annaNow.letters.filter((l) => l.delivered).length, 1);
});

test('пустые, повторные письма и ссылки не засчитываются', async () => {
  const vera = person();
  assert.equal((await vera.write('ок')).status, 422);
  assert.equal((await vera.write('Заходите ко мне на https://example.com')).status, 422);
  assert.equal((await vera.write('Пусть всё сбудется в срок')).status, 201);
  assert.equal((await vera.write('пусть  всё сбудется, в срок!')).status, 422);
  assert.equal((await vera.write('Очень длинно '.repeat(50))).status, 422);
  assert.equal((await vera.me()).body.letters.length, 1);
});

test('рецепт и база не раздаются как файлы', async () => {
  for (const path of ['/recipe.json', '/..%2frecipe.json', '/%2e%2e/recipe.json', '/..%2fdata%2fletters.db']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
  assert.equal((await fetch(`${base}/`)).status, 200);
});
