// 入力を外に出さないための約束を確かめる：CSP で外部との通信を禁止し、通信の API を使わない
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './load.mjs';

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  NG  ', name); console.log('       ' + e.message); } };
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
t('CSP で connect-src を禁止している', () => {
  const m = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(m, 'CSP がない');
  assert.match(m[1], /connect-src 'none'/);
  assert.match(m[1], /default-src 'self'/);
  assert.match(m[1], /form-action 'none'/);
});
t('外部のスクリプト・スタイルを読み込まない', () => {
  for (const m of html.matchAll(/<(?:script|link(?![^>]*rel="canonical"))[^>]+(?:src|href)="([^"]+)"/g)) assert.ok(!/^https?:/.test(m[1]) || /github\.com/.test(m[1]), m[1]);
});
t('自作のスクリプトに通信の API がない', () => {
  const files = ['site/js/engine/hasan.js', 'site/js/app/main.js', 'site/js/app/table.js', 'site/js/app/excel.js', 'site/js/app/examples.js'];
  for (const f of files) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|localStorage|indexedDB/.test(s), `${f} に通信・保存の API がある`);
  }
});
t('振込先（bank）を印刷・Excel に出さない', () => {
  for (const f of ['site/js/app/table.js', 'site/js/app/excel.js']) assert.ok(!/\.bank\b/.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
t('OGP：og:image が自分の公開ページの画像を指し、その画像が site/ にある', () => {
  const img = (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  assert.ok(img, 'og:image がない');
  const base = 'https://ordinarylawyer.github.io/hasan-haitou/';
  assert.ok(img.startsWith(base), img);
  assert.ok(fs.existsSync(path.join(root, 'site', img.slice(base.length))), `${img} が site/ にない`);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.ok(html.includes(`<link rel="canonical" href="${base}">`), 'canonical が公開ページを指していない');
  for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']) assert.ok(fs.existsSync(path.join(root, 'site', f)), f);
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
