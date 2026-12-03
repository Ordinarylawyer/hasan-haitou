// Excel 出力のテスト：書式045・048の列で書き出し、書き出したものを点検の読み込みで読み戻すと計算と一致する
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadCtx, root } from './load.mjs';

const CTX = loadCtx(['site/vendor/jszip.min.js', 'site/js/app/table.js', 'site/js/app/excel.js', 'site/js/app/examples.js'].map((f) => path.join(root, f)), { setTimeout, clearTimeout, setImmediate, Uint8Array, ArrayBuffer, TextEncoder, TextDecoder });
const HB = CTX.HB;
// 書き出した xlsx を読み戻す（テスト用）。A 届出番号・B 枝番・L 参加額・M 配当額（10行目から合計の行まで）
async function readBack(buf) {
  const zip = await CTX.JSZip.loadAsync(buf);
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  const cell = {};
  for (const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    if (!m[3]) continue;
    const v = (m[3].match(/<v>([\s\S]*?)<\/v>/) || [])[1] ?? [...m[3].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('');
    (cell[m[2]] = cell[m[2]] || {})[m[1]] = v;
  }
  const rows = []; let no = null;
  for (const rn of Object.keys(cell).map(Number).sort((a, b) => a - b)) {
    if (rn < 10) continue; const c = cell[rn];
    if (c.F === '合計') break;
    if (c.A) no = String(Number(c.A));
    rows.push({ key: `${no}-${c.B || '1'}`, participating: Number(c.L || 0), amount: Number(c.M || 0) });
  }
  return rows;
}
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  NG  ', name); console.log('       ' + String(e.message)); } };
const clone = (x) => JSON.parse(JSON.stringify(x));

for (const ex of HB.EXAMPLES.filter((e) => !e.estatePay)) {
  await t(`Excel の書出し（読み戻して計算と照合）：${ex.title}`, async () => {
    const input = clone(ex.input);
    const last = input.rounds.length - 1;
    const res = HB.distribute(input, last);
    const m = HB.tableModel(input, 'round', res);
    const zip = HB.buildXlsx([{ name: '配当表', xml: HB.sheetMain(m) }, { name: '計算明細', xml: HB.sheetTrace(res) }]);
    const buf = await zip.generateAsync({ type: 'uint8array' });
    assert.ok(buf.length > 1000, 'xlsx の大きさ');
    const back = await readBack(buf);
    for (const row of res.rows) {
      const x = back.find((y) => y.key === row.key);
      assert.ok(x, `${row.key} が Excel にない`);
      assert.equal(x.participating, row.participating > 0 ? row.participating : 0, `${row.key} の参加額`);
      assert.equal(x.amount, row.participating > 0 || row.amount ? row.amount : 0, `${row.key} の配当額`);
    }
    const xml = HB.sheetMain(m);
    assert.ok(xml.includes('配当の手続に参加することができる債権の額'), '書式048の列見出し');
    assert.ok(!/口座|bank/.test(xml), '振込先を出さない');
  });
}
await t('按分弁済表の Excel', async () => {
  const ex = HB.EXAMPLES.find((e) => e.estatePay);
  const er = HB.estatePay(clone(ex.input));
  const buf = await HB.buildXlsx([{ name: '按分弁済表', xml: HB.sheetEstate(clone(ex.input), er) }]).generateAsync({ type: 'uint8array' });
  assert.ok(buf.length > 1000);
});
await t('区分形式の配当表（設例2・設例16）', async () => {
  for (const id of ['ex2', 'ex16']) {
    const input = clone(HB.EXAMPLES.find((e) => e.id === id).input);
    const res = HB.distribute(input);
    const m = HB.sectionedModel(input, res);
    assert.equal(m.total.amount, res.totals.amount, '合計');
    assert.equal(m.sections.reduce((a, x) => a + x.subtotal.amount, 0), res.totals.amount, '小計の合計');
    const html = HB.renderSectioned(m);
    assert.ok(html.includes('【優先的破産債権】'));
    const buf = await HB.buildXlsx([{ name: '配当表', xml: HB.sheetSectioned(m) }]).generateAsync({ type: 'uint8array' });
    assert.ok(buf.length > 1000);
  }
  const m2 = HB.sectionedModel(clone(HB.EXAMPLES.find((e) => e.id === 'ex2').input), HB.distribute(clone(HB.EXAMPLES.find((e) => e.id === 'ex2').input)));
  assert.deepEqual(clone(m2.sections[0].rows.map((r) => r.rank)), [1, 1, 2, 3, 3, 4]);
});
await t('配当率の表示（HB.rateShort）：小数部の末尾の0だけを落とし、整数部の0は残す', () => {
  const cases = [['50.0000%', '50％'], ['12.3400%', '12.34％'], ['100.0000%', '100％'], ['10%', '10％'], ['0.0000%', '0％'], ['26.3235%', '26.3235％'], ['', '']];
  for (const [r, want] of cases) assert.equal(HB.rateShort(r), want, r);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
