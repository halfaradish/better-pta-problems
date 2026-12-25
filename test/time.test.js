// 关闭时间的解析与倒计时文案
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtAgoShort, fmtCloseLocal, fmtCountdown, parseCloseTime } from '../src/shared/time.js';

test('parseCloseTime：带日期与当天两种写法', () => {
  const dated = parseCloseTime('关闭时间: 2026-10-17 23:59 · 还有 3 天');
  assert.equal(fmtCloseLocal(dated), '2026-10-17 23:59');

  const today = parseCloseTime('关闭时间: 12:22');
  const now = new Date();
  assert.equal(today.getFullYear(), now.getFullYear());
  assert.equal(today.getMonth(), now.getMonth());
  assert.equal(today.getDate(), now.getDate());
  assert.equal(today.getHours(), 12);
  assert.equal(today.getMinutes(), 22);
});

test('parseCloseTime：PTA 2026-12 改版后的「关闭 23:59 / 关闭 12-20 23:59 / 关闭 2027-03-01 23:59」', () => {
  const today = parseCloseTime('开放 12-15 19:40 关闭 23:59 （23时13分后）');
  const now = new Date();
  assert.equal(today.getFullYear(), now.getFullYear());
  assert.equal(today.getMonth(), now.getMonth());
  assert.equal(today.getDate(), now.getDate());
  assert.equal(today.getHours(), 23);
  assert.equal(today.getMinutes(), 59);

  const md = parseCloseTime('开放 12-15 19:30 关闭 12-20 23:59 （1天23时后）');
  assert.equal(md.getFullYear(), now.getFullYear());
  assert.equal(md.getMonth(), 11);
  assert.equal(md.getDate(), 20);
  assert.equal(md.getHours(), 23);
  assert.equal(md.getMinutes(), 59);

  const ymd = parseCloseTime('开放 12-15 18:00 关闭 2027-03-01 23:59 （72天23时后）');
  assert.equal(fmtCloseLocal(ymd), '2027-03-01 23:59');
});

test('parseCloseTime：没有时间信息时返回 null', () => {
  assert.equal(parseCloseTime(''), null);
  assert.equal(parseCloseTime('距离关闭还有 2 天'), null);
  assert.equal(parseCloseTime(undefined), null);
});

test('fmtCloseLocal：整点零分与 PTA 一致省略时刻', () => {
  assert.equal(fmtCloseLocal(new Date(2026, 9, 17, 0, 0)), '2026-10-17');
  assert.equal(fmtCloseLocal(new Date(2026, 9, 17, 23, 59)), '2026-10-17 23:59');
  assert.equal(fmtCloseLocal(null), '');
});

test('fmtCountdown：分档文案与等级，超 7 天或已截止不显示', () => {
  const now = new Date(2026, 9, 12, 10, 0).getTime();
  const at = ms => fmtCountdown(now + ms, now);
  assert.deepEqual(at(30 * 60000), { text: '剩 30 分钟', level: 3 });
  assert.deepEqual(at(5 * 3600000), { text: '剩 5 小时', level: 3 });
  assert.deepEqual(at(30 * 3600000), { text: '剩 1 天 6 小时', level: 2 });
  assert.deepEqual(at(3 * 86400000), { text: '剩 3 天', level: 1 });
  assert.equal(at(8 * 86400000), null);
  assert.equal(at(-1000), null);
});

test('fmtAgoShort：相对时间分档，未来与非法输入不显示', () => {
  const now = Date.parse('2026-10-24T12:00:00Z');
  assert.equal(fmtAgoShort(now - 30 * 1000, now), '刚刚');
  assert.equal(fmtAgoShort(now - 5 * 60000, now), '5 分钟前');
  assert.equal(fmtAgoShort(now - 3 * 3600000, now), '3 小时前');
  assert.equal(fmtAgoShort(now - 2 * 86400000, now), '2 天前');
  assert.equal(fmtAgoShort(now + 1000, now), '');
  assert.equal(fmtAgoShort(NaN, now), '');
});
