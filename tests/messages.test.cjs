const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

test('a post author and buyer can exchange a local demo message without exposing another account’s inbox', () => {
  const values = new Map([['parktalk-demo-accounts-v2', JSON.stringify({ seller: { name: '판매자' }, buyer: { name: '구매자' } })]]);
  const localStorage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const window = { ParkProfiles: { get: () => null } };
  vm.runInNewContext(fs.readFileSync('messages.js', 'utf8'), { window, localStorage, crypto: { randomUUID }, Date });
  const chat = window.ParkMessages;
  const id = chat.open('buyer', 'seller', '판매자', '중고거래');
  assert.ok(id);
  assert.equal(chat.open('seller', 'buyer', '구매자', '중고거래'), id);
  assert.equal(chat.send(id, 'buyer', '아직 판매 중인가요?'), true);
  assert.equal(chat.send(id, 'seller', '네, 판매 중입니다.'), true);
  assert.equal(chat.list('buyer').length, 1);
  assert.equal(chat.list('seller')[0].otherName, '구매자');
  assert.equal(chat.list('stranger').length, 0);
  assert.equal(chat.thread('stranger', id), null);
  assert.equal(chat.thread('buyer', id).messages.length, 2);
  assert.equal(chat.send(id, 'stranger', '허용되지 않음'), false);
});
