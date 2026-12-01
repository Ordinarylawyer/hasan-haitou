// 計算エンジンのテスト。設例（site/js/app/examples.js）の期待値と、不変条件・補助計算を確かめる
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadHB, root } from './load.mjs';

const HB = loadHB([path.join(root, 'site/js/app/examples.js')]);
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  NG  ', name); console.log('       ' + String(e.message).split('\n').join('\n       ')); } };
const clone = (x) => JSON.parse(JSON.stringify(x));
// vm の別の realm で作られたオブジェクトを比べるため、JSON を通してから比べる
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);
const row = (r, key) => { const x = r.rows.find((y) => y.key === key); assert.ok(x, `行 ${key} がない`); return x; };

// 不変条件（エンジン仕様 第12）
function invariants(r, settings) {
  // 配当額＋寄託から払う額の合計 ≦ 配当可能額（寄託額を戻した後）
  const tot = r.rows.reduce((s, x) => s + x.amount + (x.trustReleased || 0), 0);
  assert.ok(tot <= r.fund.distributable, `配当額の合計 ${tot} が配当可能額 ${r.fund.distributable} を超える`);
  assert.equal(r.residual, r.fund.distributable - tot, '残りの額');
  // 内訳（支払・供託・寄託）の合計＝配当額＋寄託から払う額
  for (const x of r.rows) assert.equal(x.split.pay + x.split.deposit + x.split.trust, x.amount + (x.trustReleased || 0), `${x.key}: 内訳の合計`);
  for (const x of r.rows) assert.ok(x.cumulative <= x.participating || x.participating === 0 && x.amount === 0, `${x.key}: 累積受領額 ${x.cumulative} が参加額 ${x.participating} を超える`);
  // 下の層に配るのは上の層が満額のときだけ
  const L = r.layers;
  for (let i = 0; i < L.length; i++) if (!L[i].full && L[i].c > 0) for (let j = i + 1; j < L.length; j++) assert.equal(L[j].paid, 0, `${L[j].label} に配当しているのに ${L[i].label} が満額でない`);
  void settings;
}
function check(r, e, label) {
  if (e.fund != null) assert.equal(r.fund.distributable, e.fund, `${label}配当可能額`);
  for (const [k, v] of Object.entries(e.amount || {})) assert.equal(row(r, k).amount, v, `${label}${k} の配当額`);
  for (const [k, v] of Object.entries(e.participating || {})) assert.equal(row(r, k).participating, v, `${label}${k} の参加額`);
  for (const [k, v] of Object.entries(e.treat || {})) assert.equal(row(r, k).treat, v, `${label}${k} の扱い`);
  for (const [k, v] of Object.entries(e.rates || {})) { const l = r.layers.find((x) => x.key === k); assert.ok(l, `層 ${k} がない`); assert.equal(l.rate, v, `${label}${k} の配当率`); }
  if (e.forfeited) eq(r.rows.filter((x) => x.forfeited != null).map((x) => x.key).sort(), e.forfeited.slice().sort(), `${label}1000円未満で配当しない枝番`);
  if (e.residual != null) assert.equal(r.residual, e.residual, `${label}切捨てで残る額`);
  for (const [k, v] of Object.entries(e.deposit || {})) assert.equal(row(r, k).split.deposit, v, `${label}${k} の供託額`);
  for (const [k, v] of Object.entries(e.trust || {})) assert.equal(row(r, k).split.trust, v, `${label}${k} の寄託額`);
  for (const [k, v] of Object.entries(e.trustReleased || {})) assert.equal(row(r, k).trustReleased, v, `${label}${k} の寄託から払う額`);
  for (const w of e.warnings || []) assert.ok(r.warnings.some((x) => x.includes(w)), `${label}警告「${w}」がない：${r.warnings.join('／')}`);
  for (const [k, v] of Object.entries(e.confirmed || {})) assert.equal(row(r, k).confirmed, v, `${label}${k} の確定債権額（調査の結果）`);
  for (const [k, v] of Object.entries(e.notes || {})) assert.ok(row(r, k).note.some((n) => n.includes(v)), `${label}${k} の備考に「${v}」がない：${row(r, k).note.join('／')}`);
  if (e.schedule) for (const [k, v] of Object.entries(e.schedule)) assert.equal(r.schedule[k], v, `${label}期間 ${k}`);
  invariants(r);
}

for (const ex of HB.EXAMPLES) {
  t(ex.title, () => {
    if (ex.estatePay) {
      const r = HB.estatePay(clone(ex.input));
      for (const [id, v] of Object.entries(ex.expect.pay)) assert.equal(r.rows.find((x) => x.id === id).pay, v, `${id} の弁済額`);
      assert.equal(r.residual, ex.expect.residual, '残りの額');
      assert.equal(r.totalPay + r.residual, r.available, '弁済額＋残り＝弁済に充てる額');
      return;
    }
    if (ex.expectRounds) ex.expectRounds.forEach((e, i) => check(HB.distribute(clone(ex.input), i), e, `第${i + 1}回 `));
    else check(HB.distribute(clone(ex.input)), ex.expect, '');
  });
}

// ----- 補助計算 -----
t('租税の区分（納期限から1年・包括的禁止命令の期間）', () => {
  assert.equal(HB.classifyTax({ dueDate: '2025-04-30', startAt: '2026-06-15' }).result, 'priority');
  assert.equal(HB.classifyTax({ dueDate: '2025-06-15', startAt: '2026-06-15' }).result, 'estate'); // 1年の満了日当日
  assert.equal(HB.classifyTax({ dueDate: '2025-06-14', startAt: '2026-06-15' }).result, 'priority');
  assert.equal(HB.classifyTax({ dueDate: '2026-07-31', startAt: '2026-06-15' }).result, 'estate'); // 未到来
  assert.equal(HB.classifyTax({ dueDate: '2025-06-01', startAt: '2026-06-15', banPeriods: [{ from: '2026-05-01', to: '2026-06-14' }] }).result, 'estate');
});
t('給料の3か月の境目（応当日・月末）', () => {
  assert.equal(HB.wageBoundary('2026-06-15T17:00'), '2026-03-15');
  assert.equal(HB.wageBoundary('2026-05-31'), '2026-02-28');
});
t('退職手当（法149条2項）', () => {
  eq(HB.retireSplit({ amount: 3000000, last3mBeforeRetire: 900000, last3mBeforeStart: 600000 }), { estate: 900000, priority: 2100000, cap: 900000 });
  eq(HB.retireSplit({ amount: 500000, last3mBeforeRetire: 900000, last3mBeforeStart: 0 }), { estate: 500000, priority: 0, cap: 900000 });
});
t('子の監護の費用（月8万円×子の数、開始後の分）', () => {
  const r = HB.supportSplit({ startAt: '2026-06-15', installments: [{ due: '2026-04-30', amount: 100000, children: 1 }, { due: '2026-05-31', amount: 150000, children: 2 }, { due: '2026-06-30', amount: 100000, children: 1 }] });
  assert.equal(r.priority, 80000 + 150000); assert.equal(r.general, 20000); assert.equal(r.afterStart, 100000);
});
t('期限付無利息債権の中間利息（法99条1項2号）', () => {
  eq(HB.noInterestSplit({ amount: 1000000, due: '2029-06-14', startAt: '2026-06-15' }), { general: 940000, subordinated: 60000, years: 2, rate: 3 });
  assert.equal(HB.noInterestSplit({ amount: 1000000, due: '2029-06-15', startAt: '2026-06-15' }).years, 3);
  assert.equal(HB.legalRate('2020-03-31'), 5);
  assert.ok(HB.noInterestSplit({ amount: 1, due: '2031-01-01', startAt: '2029-04-01' }).error);
});
t('性質の記号', () => {
  assert.equal(HB.natureCode('A:gpp3', {}), 'A-c(3)');
  assert.equal(HB.natureCode('B', { secured: { rootMortgage: true } }), '別根B');
  assert.equal(HB.natureCode('B', { condition: 'future' }), '停B');
});
t('期間の計算（末日が休日・年末年始・成人の日）', () => {
  eq(HB.schedule({ kind: 'simple', arrivalReportedOn: '2026-12-25' }), { start: '2026-12-25', exclusionEnd: '2027-01-04', objectionEnd: '2027-01-12' });
  assert.ok(HB.isClosedDay('2026-09-22')); // 国民の休日（敬老の日と秋分の日の間）
  assert.ok(HB.isClosedDay('2026-05-06')); // 振替休日
  assert.ok(!HB.isClosedDay('2026-12-28'));
});

// ----- 債権調査の状態 -----
t('取下げ・一部の名義変更・異議の撤回', () => {
  const input = {
    meta: { startAt: '2026-06-15' },
    creditors: [{ id: 'a', name: 'A銀行' }, { id: 'b', name: 'B保証協会', acceptSmall: false }, { id: 'x', name: 'X' }],
    filings: [{ no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 1000000, nature: 'B' }, { branch: 2, type: '遅延損害金', filed: 100000, nature: 'B', objections: [{ by: 'x', amount: 100000 }] }],
      events: [{ type: 'transfer', branch: 1, to: 'b', amount: 400000, on: '2026-10-01' }, { type: 'objectionWithdraw', branch: 2, on: '2026-10-05' }] }],
  };
  const L = HB.ledger(input);
  eq(L.rows.map((x) => [x.key, x.creditorId, x.confirmed]), [['1-1-a', 'a', 600000], ['1-1-b', 'b', 400000], ['1-2', 'a', 100000]]);
  assert.equal(L.rows[1].acceptSmall, false);
  const before = HB.ledger(input, '2026-09-30');
  assert.equal(before.rows.find((x) => x.key === '1-2').confirmed, 0);
  input.filings[0].events.push({ type: 'transfer', branch: 1, to: 'x', amount: 100000, on: '2026-10-03' });
  eq(HB.ledger(input).rows.map((x) => [x.key, x.creditorId, x.confirmed]), [['1-1-a', 'a', 500000], ['1-1-b', 'b', 400000], ['1-1-c', 'x', 100000], ['1-2', 'a', 100000]]);
  input.filings[0].events.push({ type: 'transfer', branch: 1, to: 'b', amount: 100000, on: '2026-10-04', partialPayment: true });
  assert.ok(HB.ledger(input).warnings.some((w) => /開始時現存額主義/.test(w)));
});
t('破産債権者表の行（書式045の列）', () => {
  const ex = HB.EXAMPLES.find((x) => x.id === 'ex1');
  const T = HB.creditorTable(clone(ex.input));
  assert.equal(T.rows.length, 5);
  assert.equal(T.rows.find((x) => x.key === '1-1').code, 'A-a');
  assert.equal(T.totals.confirmed, 400000 + 7100000);
});

// ----- 配分の個別の論点 -----
t('端数を使い切る方式（論点 5-7）', () => {
  const input = { meta: { startAt: '2026-06-15' }, creditors: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
    filings: [{ no: 1, creditorId: 'a', branches: [{ branch: 1, filed: 100000 }] }, { no: 2, creditorId: 'b', branches: [{ branch: 1, filed: 200000 }] }, { no: 3, creditorId: 'c', branches: [{ branch: 1, filed: 300001 }] }],
    rounds: [{ kind: 'final', fund: 100000 }] };
  const a = HB.distribute(clone(input));
  eq(a.rows.map((x) => x.amount), [16666, 33333, 49999]); assert.equal(a.residual, 2);
  input.settings = { remainder: 'exhaust' };
  const b = HB.distribute(input);
  eq(b.rows.map((x) => x.amount), [16667, 33333, 50000]); assert.equal(b.residual, 0);
});
t('一部代位：原債権者優先と同列按分（論点 7-7）', () => {
  const input = { meta: { startAt: '2026-06-15' }, creditors: [{ id: 'w', name: '元従業員' }, { id: 'j', name: '機構' }, { id: 'x', name: 'X' }],
    filings: [
      { no: 1, creditorId: 'w', branches: [{ branch: 1, filed: 200000, nature: 'A:gpp2', subrogation: { group: 'g1', role: 'original' } }] },
      { no: 2, creditorId: 'j', branches: [{ branch: 1, filed: 800000, nature: 'A:gpp2', subrogation: { group: 'g1', role: 'subrogee' } }] },
      { no: 3, creditorId: 'x', branches: [{ branch: 1, filed: 1000000, nature: 'A:gpp2' }] }],
    rounds: [{ kind: 'final', fund: 500000 }] };
  const a = HB.distribute(clone(input));
  eq(a.rows.map((x) => x.amount), [200000, 50000, 250000]);
  input.settings = { subrogationPriority: 'prorata' };
  eq(HB.distribute(input).rows.map((x) => x.amount), [50000, 200000, 250000]);
});
t('機構の立替払の充当（按分・優先部分から。論点 7-6）', () => {
  const w = { name: '元従業員F', retire: { estate: 600000, priority: 400000 }, wages: [{ label: '5月分', due: '2026-05-25', estate: 300000, priority: 0 }, { label: '4月分', due: '2026-04-25', estate: 300000, priority: 0 }], advance: 1280000 };
  const r = HB.jlhs(w);
  eq(r.agency.map((x) => [x.label, x.class, x.amount, !!x.subrogation]), [['退職手当', 'estate', 600000, false], ['退職手当', 'priority', 400000, false], ['4月分', 'estate', 280000, true]]);
  eq(r.worker.map((x) => [x.label, x.class, x.amount, !!x.subrogation]), [['4月分', 'estate', 20000, true], ['5月分', 'estate', 300000, false]]);
  const p = HB.jlhs(Object.assign({}, w, { advance: 500000 }));
  eq(p.agency.map((x) => [x.class, x.amount]), [['estate', 300000], ['priority', 200000]]);
  const q = HB.jlhs(Object.assign({}, w, { advance: 500000 }), { jlhsRetireSplit: 'priorityFirst' });
  eq(q.agency.map((x) => [x.class, x.amount]), [['estate', 100000], ['priority', 400000]]);
});
t('按分弁済で一部代位を原債権者優先で配り分ける', () => {
  const input = { estateClaims: [
    { id: 'j', payee: '機構', tier: 'general', amount: 280000, subrogation: { group: 'g', role: 'subrogee' } },
    { id: 'w', payee: '元従業員', tier: 'general', amount: 20000, subrogation: { group: 'g', role: 'original' } },
    { id: 'x', payee: '○○税務署', tier: 'general', amount: 700000 }], estatePay: { available: 500000 } };
  const r = HB.estatePay(input);
  eq(r.rows.map((x) => x.pay), [130000, 20000, 350000]);
});
t('同意配当の手修正と簡易配当の要件の警告', () => {
  const ex = clone(HB.EXAMPLES.find((x) => x.id === 'ex6').input);
  ex.rounds[0] = { kind: 'consent', fund: 500000, overrides: { '1-1': 150000, '2-1': 350000 } };
  const r = HB.distribute(ex);
  eq(r.rows.map((x) => [x.amount, !!x.overridden]), [[150000, true], [350000, true]]);
  const ex5 = clone(HB.EXAMPLES.find((x) => x.id === 'ex5').input);
  ex5.rounds[1].kind = 'simple';
  assert.ok(HB.distribute(ex5).warnings.some((w) => /法207条/.test(w)));
});
t('実体法上の残額を超える配当は減額せず注記（最決平成29年9月12日）', () => {
  const input = { creditors: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    filings: [{ no: 1, creditorId: 'a', branches: [{ branch: 1, filed: 1000000, remaining: 200000 }] }, { no: 2, creditorId: 'b', branches: [{ branch: 1, filed: 1000000 }] }],
    rounds: [{ kind: 'final', fund: 1000000 }] };
  const r = HB.distribute(input);
  assert.equal(r.rows[0].amount, 500000);
  assert.ok(r.rows[0].note.some((n) => /最決平成29年9月12日/.test(n)));
});
t('財団債権の基準時の後に知れたものは控除しない（法203条）', () => {
  const ex = clone(HB.EXAMPLES.find((x) => x.id === 'ex1').input);
  ex.estateClaims.push({ id: 'late', payee: '○○年金事務所', tier: 'general', amount: 100000, knownOn: '2026-12-31' });
  const r = HB.distribute(ex);
  assert.equal(r.fund.distributable, 3950000);
  assert.ok(r.warnings.some((w) => /法203条/.test(w)));
});

t('租税の不服申立てが最後配当までに終わったときは寄託額を支払う（法214条2項の反対）', () => {
  const ex = clone(HB.EXAMPLES.find((x) => x.id === 'ex11').input);
  ex.filings[0].branches[0].publicClaim.appealEndedOn = '2027-03-01';
  const r = HB.distribute(ex, 1);
  eq(row(r, '1-1').split, { pay: 1000000, deposit: 0, trust: 0 });
  assert.equal(row(r, '1-1').trustReleased, 1000000);
});
t('有名義債権：中間配当では異議の訴訟係属中の部分を寄託', () => {
  const ex = clone(HB.EXAMPLES.find((x) => x.id === 'ex10').input);
  ex.rounds[0].kind = 'interim';
  const r = HB.distribute(ex, 0);
  assert.equal(row(r, '1-1').split.trust, 300000);
  assert.equal(row(r, '2-1').split.pay, 200000);
});
t('機構の一部代位：同列按分にすると割合どおり', () => {
  const ex = clone(HB.EXAMPLES.find((x) => x.id === 'ex14').input);
  ex.settings = { subrogationPriority: 'prorata' };
  const r = HB.estatePay(ex);
  eq(r.rows.filter((x) => /^j2$|^w1$/.test(x.id)).map((x) => x.pay), [157500, 11250]);
});
t('確定した部分は支払、異議等のある部分（係属の証明あり）は供託に分ける', () => {
  const input = { creditors: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    filings: [{ no: 1, creditorId: 'a', branches: [{ branch: 1, filed: 1000000, review: { admitted: 600000 }, determination: { status: 'assessmentPending' } }] }, { no: 2, creditorId: 'b', branches: [{ branch: 1, filed: 1000000 }] }],
    rounds: [{ kind: 'final', fund: 400000, decisions: { '1-1': { provenPending: true } } }] };
  const r = HB.distribute(input);
  eq(row(r, '1-1').split, { pay: 120000, deposit: 80000, trust: 0 });
  assert.equal(row(r, '1-1').treat, 'mixed');
});

t('すべての設例が論点ごとの分類のいずれかに入っていること', () => {
  const inGroup = new Set(HB.EXAMPLE_GROUPS.flatMap(([, ids]) => ids));
  for (const e of HB.EXAMPLES) assert.ok(inGroup.has(e.id), `${e.id} が分類に入っていない`);
  for (const id of inGroup) assert.ok(HB.EXAMPLES.some((e) => e.id === id), `分類に存在しない設例 ${id}`);
});

t('包括的禁止命令の期間：1年の期間中の禁止の日数だけ満了日を延ばし、延びた期間の分も繰り返し除く（法148条1項3号括弧書）', () => {
  const ban = [{ from: '2026-03-02', to: '2026-06-14' }];
  const a = HB.classifyTax({ dueDate: '2025-04-30', startAt: '2026-06-15T17:00', banPeriods: ban });
  assert.equal(a.result, 'estate'); assert.equal(a.limit, '2026-08-13');
  assert.equal(HB.classifyTax({ dueDate: '2025-04-30', startAt: '2026-06-15T17:00' }).result, 'priority');
  const b = HB.classifyTax({ dueDate: '2024-12-31', startAt: '2026-06-15T17:00', banPeriods: ban });
  assert.equal(b.result, 'priority'); assert.equal(b.limit, '2025-12-31'); // 1年の満了後の禁止期間は除かない
});
t('租税等として届け出られた枝番が財団債権に当たるときは警告する', () => {
  const input = { meta: { startAt: '2026-06-15T17:00', banPeriods: [{ from: '2026-03-02', to: '2026-06-14' }] }, creditors: [{ id: 'c', name: '○○市' }],
    filings: [{ no: 1, creditorId: 'c', branches: [{ branch: 1, type: '固定資産税', filed: 100000, nature: 'A:tax', publicClaim: { dueDate: '2025-04-30' } }, { branch: 2, type: '法人税', filed: 100000, nature: 'A:tax', publicClaim: { dueDate: '2024-12-31' } }] }] };
  const w = HB.ledger(input).warnings;
  assert.ok(w.some((x) => /^1-1（固定資産税）は財団債権に当たります/.test(x)), w.join('／'));
  assert.ok(!w.some((x) => /^1-2/.test(x)));
});
t('設例22：予納金相当額を第2順位にしない設定では、法148条1項1号・2号の中で按分する', () => {
  const e = HB.EXAMPLES.find((x) => x.id === 'ex22');
  const r = HB.estatePay(Object.assign({}, e.input, { settings: { estateDepositTier: false } }));
  eq(r.rows.map((x) => [x.id, x.pay]), [['fee', 800000], ['dep', 192307], ['cost', 7692], ['tax', 0], ['wage', 0]]);
});

t('補助計算の欄の入力を持つ設例：補助計算の結果が、設例の財団債権・届出の額と一致する', () => {
  const ex = (id) => HB.EXAMPLES.find((x) => x.id === id);
  const res = (id) => { const e = ex(id); return HB.helperResults(e.helper, e.input.meta, e.input.settings); };
  const est = (id, eid) => ex(id).input.estateClaims.find((x) => x.id === eid).amount;
  const br = (id, key) => { const [no, b] = key.split('-'); return ex(id).input.filings.find((f) => String(f.no) === no).branches.find((x) => String(x.branch) === b); };
  // 設例1：届け出られた固定資産税（納期限令和7年4月30日）は優先的破産債権
  assert.equal(res('ex1').tax.result, 'priority'); assert.equal(br('ex1', '1-1').nature, 'A:tax');
  // 設例14：機構の代位分（退職手当の財団部分・4月分の一部）と元従業員の残り
  const j = res('ex14').jlhs;
  eq(j.agency.filter((x) => x.class === 'estate').map((x) => x.amount), [est('ex14', 'j1'), est('ex14', 'j2')]);
  eq(j.worker.map((x) => x.amount), [est('ex14', 'w1'), est('ex14', 'w2')]);
  // 設例18：子の監護の費用の優先部分と一般部分
  const sp = res('ex18').support;
  assert.equal(sp.priority, br('ex18', '2-1').filed); assert.equal(sp.general, br('ex18', '2-2').filed);
  // 設例23：包括的禁止命令の期間を除くと固定資産税は財団債権
  assert.equal(res('ex23').tax.result, 'estate'); assert.equal(ex('ex23').input.estateClaims.find((x) => x.id === 'tax').tier, 'general');
  // 設例24：退職手当の財団債権部分と優先的破産債権部分
  const rt = res('ex24').retire;
  assert.equal(rt.estate, est('ex24', 'ret')); assert.equal(rt.priority, br('ex24', '1-1').filed);
  // 設例25：期限付無利息債権の一般部分と劣後部分
  const ni = res('ex25').noInterest;
  assert.equal(ni.general, br('ex25', '1-1').filed); assert.equal(ni.subordinated, br('ex25', '1-2').filed);
  // 補助計算の入力を持つ設例は、すべて上で確かめている
  eq(HB.EXAMPLES.filter((e) => e.helper).map((e) => e.id), ['ex1', 'ex14', 'ex18', 'ex23', 'ex24', 'ex25']);
});
t('補助計算の欄の入力の読み取り（全角数字・空行・省略した子の数と月数）', () => {
  eq(HB.parseSupportLines('2026-04-30 100000\n\n2026-05-31，１２００００，2，1'), [{ due: '2026-04-30', amount: 100000, children: 1, months: 1 }, { due: '2026-05-31', amount: 120000, children: 2, months: 1 }]);
  eq(HB.parseJlhsWages('4月分,2026-04-25,300000,0\n'), [{ label: '4月分', due: '2026-04-25', estate: 300000, priority: 0 }]);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
