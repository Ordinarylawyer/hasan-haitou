// 設例の計算過程の文書（docs/設例の計算過程.md）の中身を作る。
// 金額の表は、設例（site/js/app/examples.js）を計算エンジンで計算した結果から作るので、アプリの結果と必ず一致する。
// 計算の過程の説明は tools/setsurei/narrative.mjs に書く。
import path from 'node:path';
import { loadHB, root } from '../../tests/load.mjs';
import { NARRATIVE } from './narrative.mjs';

export { root };
export const HB = loadHB([path.join(root, 'site/js/app/examples.js')]);
export const yen = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('ja-JP'));
const clone = (x) => JSON.parse(JSON.stringify(x));
const fw = (c) => String(c || '').replace(/[A-Da-c]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0)).replace(/-/g, '－');
const rateShort = (r) => (r ? r.replace(/\.?0+%$/, '%') : '');

export const TITLE = '設例の計算過程';
export const INTRO = [
  'アプリに入っている設例（「テンプレート・設例」の「設例から選ぶ」）について、配当額がどのような順序と考え方で決まるかを、設例ごとに説明する。',
];
export const NOTES = [
  '「計算の過程」は、計算の順序と、そこで使う規則の根拠を書いたもの。規則の結論と根拠の詳細は[論点整理](論点整理.md)にあり、各設例の「論点整理」の番号はその論点の番号である。',
  '「結果」の表は、設例をこのアプリの計算エンジンで計算した結果をそのまま載せたもの（`node tools/setsurei/gen.mjs` で作る）。アプリの画面・印刷・Excel の配当表と同じ値になる。各設例の期待値は手計算で求め、テストで1円単位まで照合している。',
  '設例の当事者・金額は、説明のために作ったもので、実在の事件とは関係がない（書式集の記載例の数値を使ったものは、その旨を書いている）。',
  '金額は円。配当率は百分率で小数点以下4桁に切り捨て、各額の1円未満を切り捨てる（初期値の設定）。',
];
const TREAT = { pay: '支払', deposit: '供託', trust: '寄託', mixed: '支払・供託等', excluded: '参加しない' };

function roundTable(res) {
  const head = ['枝番', '債権者', '債権の種類', '性質', '参加額', '既に受けた額', '配当額', '扱い', '備考'];
  const rows = res.rows.map((r) => {
    const tr = r.forfeited != null ? '1000円未満で配当しない' : TREAT[r.treat];
    const extra = r.trustReleased ? `（寄託から${yen(r.trustReleased)}円）` : '';
    return [r.key, r.creditor, r.type, fw(r.codeConfirmed || r.code), r.participating ? yen(r.participating) : '―', r.prior ? yen(r.prior) : '', yen(r.amount) + extra, tr, (r.note || []).filter(Boolean).join('／')];
  });
  const sum = [`層ごとの配当率：${res.layers.filter((l) => l.c > 0).map((l) => `${l.label} ${l.full ? '満額' : rateShort(l.rate)}`).join('、')}`,
    `配り分ける額 ${yen(res.fund.distributable)}円、配当額の合計 ${yen(res.totals.amount)}円${res.totals.trustReleased ? `、寄託から払う額 ${yen(res.totals.trustReleased)}円` : ''}、切捨てで残る額 ${yen(res.residual)}円`];
  return { title: res.label, head, rows, numCols: [4, 5, 6], sum };
}

export function exampleModel(e) {
  const steps = NARRATIVE[e.id];
  if (!steps || !steps.length) throw new Error(`${e.id}: 計算の過程の説明がありません（tools/setsurei/narrative.mjs）`);
  const tables = [];
  if (e.estatePay) {
    const r = HB.estatePay(clone(e.input));
    tables.push({ title: '財団債権の按分弁済', head: ['順位（法152条）', '財団債権者', '内容', '未払額', '弁済額'], numCols: [3, 4],
      rows: r.rows.map((x) => [x.tierLabel, x.payee, x.label, yen(x.amount), yen(x.pay)]),
      sum: [`弁済に充てる額 ${yen(r.available)}円、弁済額の合計 ${yen(r.totalPay)}円、切捨てで残る額 ${yen(r.residual)}円`] });
  } else {
    const n = (e.input.rounds || []).length;
    for (let i = 0; i < n; i++) { const t = roundTable(HB.distribute(clone(e.input), i)); t.title = `${n > 1 ? `第${i + 1}回　` : ''}${t.title}`; tables.push(t); }
  }
  return { id: e.id, title: e.title, short: e.title.replace(/^(設例\d+).*$/, '$1'), ronten: e.ronten || [], groups: e.groups || [], note: e.note, steps, tables };
}

export function documentModel() {
  const groups = (HB.EXAMPLE_GROUPS || []).map(([g, ids]) => ({ name: g, items: ids.map((id) => HB.EXAMPLES.find((x) => x.id === id)).filter(Boolean).map((e) => ({ id: e.id, short: e.title.replace(/^(設例\d+).*$/, '$1') })) }));
  return { title: TITLE, intro: INTRO, notes: NOTES, groups, examples: HB.EXAMPLES.map(exampleModel) };
}
