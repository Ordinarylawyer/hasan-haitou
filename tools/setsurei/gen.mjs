// docs/設例の計算過程.md を作る。中身は tools/setsurei/model.mjs、説明文は narrative.mjs。
// 使い方：node tools/setsurei/gen.mjs            … 書き出す
//         node tools/setsurei/gen.mjs --check    … 書き出した文書が最新かを確かめる（違えば終了コード1）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentModel, root } from './model.mjs';

const OUT = path.join(root, 'docs/設例の計算過程.md');
const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '｜').replace(/\r?\n/g, '／');
const RONTEN_ANCHOR = { 1: '第1-アプリの対象と書面', 2: '第2-財団債権か破産債権か', 3: '第3-破産債権の順位', 4: '第4-債権調査と確定債権管理', 5: '第5-配当の計算最後配当簡易配当', 6: '第6-中間配当追加配当同意配当簡易分配', 7: '第7-財団債権の弁済と按分弁済' };
const rontenLink = (r) => `[${r}](論点整理.md#${encodeURIComponent(RONTEN_ANCHOR[r.split('-')[0]] || '')})`;

function section(x) {
  const out = [`<a id="${x.id}"></a>`, '', `### ${x.title}`, ''];
  out.push(`- 論点整理：${x.ronten.map(rontenLink).join('、')}`);
  out.push(`- 分類：${x.groups.join('／')}`);
  out.push('', `**事案**　${x.note}`, '', '**計算の過程**', '');
  x.steps.forEach((s, i) => out.push(`(${i + 1}) ${s}`, ''));
  out.push('**結果**', '');
  for (const t of x.tables) {
    out.push(`${t.title}`, '');
    out.push(`| ${t.head.join(' | ')} |`, `|${t.head.map((_, i) => (t.numCols.includes(i) ? '--:' : '---')).join('|')}|`);
    for (const r of t.rows) out.push(`| ${r.map(cell).join(' | ')} |`);
    out.push('');
    for (const s of t.sum) out.push(`- ${s}`);
    out.push('');
  }
  return out.join('\n');
}

export function buildMarkdown() {
  const m = documentModel();
  const head = [`# ${m.title}`, '', ...m.intro, '', ...m.notes.map((n) => `- ${n}`), '', '## 目次（論点の分類）', '', '複数の論点にわたる設例は、関係する分類のそれぞれに挙げている。', ''];
  for (const g of m.groups) head.push(`- ${g.name}：${g.items.map((it) => `[${it.short}](#${it.id})`).join('、')}`);
  head.push('', '## 設例', '');
  return `${head.join('\n')}\n${m.examples.map(section).join('\n')}`.replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = buildMarkdown();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('docs/設例の計算過程.md が最新ではありません。node tools/setsurei/gen.mjs で作り直してください。'); process.exit(1); }
    console.log('docs/設例の計算過程.md は最新です。');
  } else {
    fs.writeFileSync(OUT, text);
    console.log(`書き出しました：${path.relative(root, OUT)}`);
  }
}
