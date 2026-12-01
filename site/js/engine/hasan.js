// 破産配当 ― 計算エンジン
// ファイルを開くだけで動くように（file://）、モジュールにせず名前空間 HB に載せる。
// 画面からも Node のテストからも同じものを使う。DOM には触れない。
//
// 処理の流れ（docs/エンジン仕様.md）
//   1 区分の補助計算（HB.classifyTax ほか）：租税の納期限・給料の3か月・退職手当・子の監護の費用・中間利息
//   2 債権調査の状態（HB.ledger）：届出・出来事・認否・異議・確定 → 枝番ごとの確定債権額と性質
//   3 配当可能額（HB.fund）
//   4 参加資格（HB.eligibility）：回の種類ごとに除斥・供託・寄託・参加額
//   5 配分（HB.allocate）：層の順に累積配当率で按分。1000円未満の除外を繰り返す。一部代位の配り分け
//   6 出力：破産債権者表兼配当表の行・層ごとの配当率・区分別小計・供託と寄託・警告・計算明細
//   別に、財団債権の按分弁済（HB.estatePay）、機構の立替払の充当（HB.jlhs）、期間の計算（HB.schedule）
(function (g) {
  'use strict';
  const HB = (g.HB = g.HB || {});

  // ---------------------------------------------------------------
  // 定数
  // ---------------------------------------------------------------
  // 破産債権の層（配当の順位。法194条1項・98条2項・99条）
  HB.BASE_LAYERS = ['A:tax', 'A:pub', 'A:gpp1', 'A:gpp2', 'A:gpp3', 'A:gpp4', 'A:gpp5', 'B', 'C', 'D'];
  HB.LAYER_LABEL = {
    'A:tax': '優先的破産債権（租税）', 'A:pub': '優先的破産債権（公課）',
    'A:gpp1': '優先的破産債権（共益の費用）', 'A:gpp2': '優先的破産債権（雇用関係）', 'A:gpp3': '優先的破産債権（子の監護の費用）',
    'A:gpp4': '優先的破産債権（葬式の費用）', 'A:gpp5': '優先的破産債権（日用品の供給）',
    B: '一般破産債権', C: '劣後的破産債権', D: '約定劣後破産債権',
  };
  HB.ROUND_LABEL = { final: '最後配当', simple: '簡易配当', consent: '同意配当', interim: '中間配当', additional: '追加配当', settlement: '簡易分配' };
  HB.SETTLEMENT_BASIS_LABEL = { art78: '和解契約方式（法78条2項11号の和解許可）', art101: '労働債権の弁済許可（法101条1項）' };
  HB.SIMPLE_TYPE_LABEL = { small: '少額型（法204条1項1号）', openingNotice: '開始時異議確認型（同項2号）', roundNotice: '配当時異議確認型（同項3号）' };
  HB.ESTATE_TIER_LABEL = { fee: '破産管財人の報酬', deposit: '予納金相当額', admin: '法148条1項1号・2号の財団債権', general: 'その他の財団債権' };
  HB.DEFAULT_SETTINGS = {
    layout: 'list', rateDigits: 4, remainder: 'truncate', acceptSmallDefault: true, smallThreshold: 1000,
    childSupportInstallmentsAfterStart: false, jlhsRetireSplit: 'prorata', subrogationPriority: 'original',
    deemReceivedOnForfeit: true, estateDepositTier: true, estateFeeDeduct: 0, customRanks: [],
  };
  // 法定利率（民法404条。令和7年法務省告示第73号まで）。[開始日, 終了日, 年利(%)]
  HB.LEGAL_RATES = [['0000-01-01', '2020-03-31', 5], ['2020-04-01', '2029-03-31', 3]];
  HB.SUPPORT_MONTHLY_CAP = 80000; // 民法第308条の2の規定による子の監護費用の先取特権に係る額の算定等に関する省令1条

  // ---------------------------------------------------------------
  // 日付（ISO 文字列 YYYY-MM-DD。UTC で計算する）
  // ---------------------------------------------------------------
  const d0 = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const iso = (dt) => dt.toISOString().slice(0, 10);
  const addDays = (s, n) => { const t = d0(s); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
  const lastDay = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // m は 0 始まり
  // 応当日（応当日がないときは月の末日。民法143条2項）
  const addMonths = (s, n) => {
    const t = d0(s); const y = t.getUTCFullYear(), m = t.getUTCMonth() + n, d = t.getUTCDate();
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    return iso(new Date(Date.UTC(yy, mm, Math.min(d, lastDay(yy, mm)))));
  };
  const daysBetween = (a, b) => Math.round((d0(b) - d0(a)) / 86400000); // b − a（日）
  HB.dateUtil = { addDays, addMonths, daysBetween };

  HB.wareki = function (s) {
    if (!s) return '令和　　年　　月　　日';
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    if (s >= '2019-05-01') return `令和${y - 2018 === 1 ? '元' : y - 2018}年${m}月${d}日`;
    if (s >= '1989-01-08') return `平成${y - 1988 === 1 ? '元' : y - 1988}年${m}月${d}日`;
    return `${y}年${m}月${d}日`;
  };

  // 祝日（国民の祝日に関する法律。2020年以降の規定で計算する）
  const nthMonday = (y, m, n) => { const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((8 - first) % 7) + 7 * (n - 1); };
  const equinox = (y, base) => Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  const holidayCache = {};
  function holidaysOf(y) {
    if (holidayCache[y]) return holidayCache[y];
    const p = (m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const set = new Set([p(1, 1), p(1, nthMonday(y, 0, 2)), p(2, 11), p(2, 23), p(3, equinox(y, 20.8431)), p(4, 29), p(5, 3), p(5, 4), p(5, 5),
      p(7, nthMonday(y, 6, 3)), p(8, 11), p(9, nthMonday(y, 8, 3)), p(9, equinox(y, 23.2488)), p(10, nthMonday(y, 9, 2)), p(11, 3), p(11, 23)]);
    // 振替休日（日曜日の祝日の後の最初の平日）
    for (const h of [...set].sort()) if (d0(h).getUTCDay() === 0) { let x = addDays(h, 1); while (set.has(x)) x = addDays(x, 1); set.add(x); }
    // 国民の休日（前後が祝日の平日）
    for (const h of [...set].sort()) { const x = addDays(h, 2); if (set.has(x) && !set.has(addDays(h, 1)) && d0(addDays(h, 1)).getUTCDay() !== 0) set.add(addDays(h, 1)); }
    return (holidayCache[y] = set);
  }
  // 期間の末日に当たらない日か（民事訴訟法95条3項）
  HB.isClosedDay = function (s) {
    const t = d0(s), wd = t.getUTCDay(), md = s.slice(5, 10);
    return wd === 0 || wd === 6 || holidaysOf(t.getUTCFullYear()).has(s) || md === '01-02' || md === '01-03' || md >= '12-29';
  };
  const extendEnd = (s) => { let x = s; while (HB.isClosedDay(x)) x = addDays(x, 1); return x; };

  // ---------------------------------------------------------------
  // 期間の計算（法10条2項・198条1項・205条・206条・200条1項）
  // ---------------------------------------------------------------
  HB.schedule = function (o) {
    // o: { kind, publishedOn（官報掲載日）| arrivalReportedOn（到達の届出日）}
    const simple = o.kind === 'simple';
    let start;
    if (o.publishedOn && !simple) start = addDays(o.publishedOn, 1); // 公告は掲載日の翌日に効力を生ずる
    else if (o.arrivalReportedOn) start = o.arrivalReportedOn;
    else return null;
    const weeks = simple ? 1 : 2;
    const exclusionEnd = extendEnd(addDays(start, 7 * weeks - 1)); // 「起算して」：初日を算入
    const objectionEnd = extendEnd(addDays(exclusionEnd, 7)); // 除斥期間の経過後1週間：初日不算入
    const r = { start, exclusionEnd, objectionEnd };
    if (simple && o.simpleType === 'roundNotice') r.simpleObjectionEnd = extendEnd(addDays(start, 6)); // 法206条
    return r;
  };

  // ---------------------------------------------------------------
  // 区分の補助計算（論点整理 第2・第3）
  // ---------------------------------------------------------------
  // 開始前の原因に基づく租税等：財団債権か優先的破産債権か（法148条1項3号）
  HB.classifyTax = function ({ dueDate, startAt, banPeriods }) {
    const start = String(startAt).slice(0, 10);
    if (dueDate > start) return { result: 'estate', reason: '破産手続開始当時、納期限が到来していない（法148条1項3号）' };
    // 「納期限から1年」のうちに包括的禁止命令で滞納処分ができなかった期間があれば、その日数だけ満了日を延ばす。
    // 延ばした期間にさらに禁止の期間が入ることがあるので、満了日が動かなくなるまで繰り返す
    const base = addMonths(dueDate, 12);
    let banDays = 0, limit = base;
    for (let k = 0; k < 20; k++) {
      let n = 0;
      for (const b of banPeriods || []) {
        if (!b || !b.from || !b.to) continue;
        const from = b.from > dueDate ? b.from : addDays(dueDate, 1);
        const to = b.to < limit ? b.to : limit;
        if (to >= from) n += daysBetween(from, to) + 1;
      }
      const next = addDays(base, n);
      banDays = n;
      if (next === limit) break;
      limit = next;
    }
    if (start <= limit) return { result: 'estate', reason: `納期限から1年を経過していない（1年の満了日 ${limit}${banDays ? `、包括的禁止命令の期間${banDays}日を除く` : ''}。法148条1項3号）`, limit };
    return { result: 'priority', reason: `納期限から1年を経過している（1年の満了日 ${limit}）。優先的破産債権（法98条1項）`, limit };
  };
  // 開始前3か月間の給料の境目（この日以後の労働の対価が財団債権。法149条1項）
  HB.wageBoundary = (startAt) => addMonths(String(startAt).slice(0, 10), -3);
  // 退職手当（法149条2項）
  HB.retireSplit = function ({ amount, last3mBeforeRetire, last3mBeforeStart }) {
    const cap = Math.max(last3mBeforeRetire || 0, last3mBeforeStart || 0);
    const estate = Math.min(amount, cap);
    return { estate, priority: amount - estate, cap };
  };
  // 子の監護の費用（民法306条3号・308条の2、省令1条）
  HB.supportSplit = function ({ installments, startAt, includeAfter }) {
    const start = String(startAt).slice(0, 10);
    let priority = 0, general = 0, afterStart = 0;
    const rows = [];
    for (const it of installments || []) {
      if (it.due >= start && !includeAfter) { afterStart += it.amount; rows.push({ ...it, priority: 0, general: 0, excluded: true }); continue; }
      const cap = HB.SUPPORT_MONTHLY_CAP * (it.children || 1) * (it.months || 1);
      const p = Math.min(it.amount, cap);
      priority += p; general += it.amount - p;
      rows.push({ ...it, priority: p, general: it.amount - p, cap });
    }
    return { priority, general, afterStart, rows };
  };
  HB.legalRate = function (startAt) {
    const s = String(startAt).slice(0, 10);
    const hit = HB.LEGAL_RATES.find(([a, b]) => s >= a && s <= b);
    return hit ? hit[2] : null;
  };
  // 開始後に期限が到来する確定期限付無利息債権（法99条1項2号）
  HB.noInterestSplit = function ({ amount, due, startAt }) {
    const start = String(startAt).slice(0, 10);
    let years = 0;
    while (addMonths(start, 12 * (years + 1)) <= due) years++;
    const rate = HB.legalRate(start);
    if (rate === null) return { error: '開始日の法定利率が未登録です（HB.LEGAL_RATES を更新してください）' };
    const sub = Math.min(amount, Math.floor((amount * rate * years) / 100));
    return { general: amount - sub, subordinated: sub, years, rate };
  };

  // ---------------------------------------------------------------
  // 性質の記号（破産管財実践マニュアル書式集の「破産債権者表」「配当表」の注記による。A-c は民法306条の号で細分）
  // ---------------------------------------------------------------
  HB.natureCode = function (layer, b) {
    if (!layer) return '';
    let c;
    if (layer === 'A:tax') c = 'A-a';
    else if (layer === 'A:pub') c = 'A-b';
    else if (/^A:gpp(\d)$/.test(layer)) c = `A-c(${layer.slice(5)})`;
    else if (layer.startsWith('A:custom:')) c = `A(${layer.slice(9)})`;
    else c = layer;
    if (b && b.secured) c = (b.secured.rootMortgage ? '別根' : '別') + c;
    if (b && (b.condition === 'suspensive' || b.condition === 'future')) c = '停' + c;
    return c;
  };
  HB.layerOrder = function (settings) {
    const custom = (settings.customRanks || []).map((x) => 'A:custom:' + (x.name || x));
    const i = HB.BASE_LAYERS.indexOf('B');
    return [...HB.BASE_LAYERS.slice(0, i), ...custom, ...HB.BASE_LAYERS.slice(i)];
  };
  HB.layerLabel = (k) => HB.LAYER_LABEL[k] || (k.startsWith('A:custom:') ? `優先的破産債権（${k.slice(9)}）` : k);

  // ---------------------------------------------------------------
  // 債権調査の状態（論点整理 第4）
  // ---------------------------------------------------------------
  // asOf（日付）までの出来事・確定を反映した枝番の一覧を返す
  HB.ledger = function (input, asOf) {
    const settings = Object.assign({}, HB.DEFAULT_SETTINGS, input.settings || {});
    const cred = {};
    for (const c of input.creditors || []) cred[c.id] = Object.assign({ acceptSmall: settings.acceptSmallDefault }, c);
    const warnings = [];
    const rows = [];
    const until = asOf || '9999-12-31';
    for (const f of input.filings || []) {
      const brs = {};
      for (const b of f.branches || []) {
        const key = `${f.no}-${b.branch}`;
        brs[String(b.branch)] = {
          key, no: f.no, branch: String(b.branch), creditorId: f.creditorId, type: b.type, filed: b.filed, filedNow: b.filed,
          nature: b.nature || 'B', secured: b.secured || null, condition: b.condition || 'none', titled: !!b.titled,
          publicClaim: b.publicClaim || null, review: b.review || null, objections: b.objections || [], debtorObjection: b.debtorObjection || null,
          determination: b.determination || null, subrogation: b.subrogation || null, remaining: b.remaining, history: [], note: b.note ? [b.note] : [],
          reviewOrig: b.review || null,
        };
      }
      const order = Object.keys(brs);
      for (const e of (f.events || []).slice().sort((a, b) => (a.on || '').localeCompare(b.on || ''))) {
        if (e.on && e.on > until) continue;
        const b = brs[String(e.branch)] || brs[String(e.branch) + '-a']; // 一部の名義変更で枝番を分けた後は元の枝番（-a）
        if (!b) { warnings.push(`届出番号${f.no}：出来事の枝番 ${e.branch} がありません`); continue; }
        const on = HB.wareki(e.on).replace(/^令和/, 'R').replace(/年|月/g, '.').replace(/日$/, '');
        if (e.type === 'withdraw') {
          const amt = e.amount == null ? b.filedNow : Math.min(e.amount, b.filedNow);
          b.filedNow -= amt; b.withdrawn = (b.withdrawn || 0) + amt;
          b.history.push(`${on} ${b.filedNow === 0 ? '届出全部取下' : `${amt.toLocaleString('ja-JP')}円取下`}`);
        } else if (e.type === 'setoff') {
          // 相殺による消滅（破産債権者の相殺 法67条1項／破産管財人の相殺 法102条）。どの枝番に充てるかは利用者が選ぶ（民法512条）
          const amt = Math.min(e.amount == null ? b.filedNow : e.amount, b.filedNow);
          b.filedNow -= amt; b.withdrawn = (b.withdrawn || 0) + amt;
          b.history.push(`${on} ${e.by === 'trustee' ? '破産管財人の相殺（法102条）' : '相殺（法67条1項）'}により${amt.toLocaleString('ja-JP')}円消滅`);
        } else if (e.type === 'transfer') {
          if (e.partialPayment) { warnings.push(`${b.key}：一部弁済による一部の名義変更は受け付けません（開始時現存額主義。法104条2項・4項）`); continue; }
          if (e.to && !cred[e.to]) { warnings.push(`${b.key}：名義変更先の債権者 ${e.to} がありません`); continue; }
          if (e.to && e.acceptSmall != null) cred[e.to].acceptSmall = e.acceptSmall;
          if (e.amount == null || e.amount >= b.filedNow) {
            b.history.push(`${on} ${(cred[b.creditorId] || {}).name || b.creditorId}から${(cred[e.to] || {}).name || e.to}へ全額名義変更`);
            b.creditorId = e.to;
          } else {
            // 一部の承継：枝番を分ける（元 -a、承継分 -b）
            const cur = b.branch; // 現在の枝番の名前（2回目以降の一部承継では既に -a が付いている）
            const nb = JSON.parse(JSON.stringify(b));
            const ratio = e.amount / b.filedNow;
            const base = cur.replace(/-a$/, '');
            let suffix = 'b'; while (brs[`${base}-${suffix}`]) suffix = String.fromCharCode(suffix.charCodeAt(0) + 1);
            nb.branch = `${base}-${suffix}`; nb.key = `${f.no}-${nb.branch}`; nb.creditorId = e.to;
            nb.filed = e.amount; nb.filedNow = e.amount;
            if (b.review && b.review.admitted != null) { nb.review = Object.assign({}, b.review, { admitted: Math.round(b.review.admitted * ratio) }); b.review = Object.assign({}, b.review, { admitted: b.review.admitted - nb.review.admitted }); }
            if (b.reviewOrig && b.reviewOrig.admitted != null) { nb.reviewOrig = Object.assign({}, b.reviewOrig, { admitted: Math.round(b.reviewOrig.admitted * ratio) }); b.reviewOrig = Object.assign({}, b.reviewOrig, { admitted: b.reviewOrig.admitted - nb.reviewOrig.admitted }); }
            nb.history = [`${on} ${(cred[b.creditorId] || {}).name || b.creditorId}から${e.amount.toLocaleString('ja-JP')}円の名義変更`];
            b.filed -= e.amount; b.filedNow -= e.amount;
            if (!/-a$/.test(b.branch)) { b.branch = b.branch + '-a'; b.key = `${f.no}-${b.branch}`; }
            b.history.push(`${on} ${e.amount.toLocaleString('ja-JP')}円を${(cred[e.to] || {}).name || e.to}へ名義変更`);
            if (b.branch !== cur) { delete brs[cur]; brs[b.branch] = b; order[order.indexOf(cur)] = b.branch; }
            brs[nb.branch] = nb;
            let at = order.indexOf(b.branch) + 1; while (at < order.length && order[at].startsWith(base + '-')) at++;
            order.splice(at, 0, nb.branch);
          }
        } else if (e.type === 'reviewChange') {
          // 管財人の認めない旨の認否の変更（同書式集の「配当表」の記載例では「異議撤回」と記載する。規則38条）
          const prev = (b.review || {}).admitted;
          b.review = Object.assign({}, b.review || {}, e.review || {});
          const now = b.review.admitted;
          b.history.push(`${on} ${now == null || now >= b.filedNow ? '異議全部撤回' : prev == null || now > prev ? '異議一部撤回' : '認否変更'}`);
        } else if (e.type === 'objectionWithdraw') {
          for (const o of b.objections) if (!e.by || o.by === e.by) o.withdrawnOn = e.on;
          b.history.push(`${on} 異議${e.by ? '' : '全部'}撤回`);
        } else if (e.type === 'typeChange') {
          b.history.push(`${on} 債権の種類を${e.to}に変更`); b.type = e.to;
        } else warnings.push(`${b.key}：未対応の出来事 ${e.type}`);
      }
      for (const k of order) {
        const b = brs[k]; if (!b) continue;
        const c = cred[b.creditorId] || { name: b.creditorId };
        b.creditorName = c.name; b.zip = c.zip || ''; b.address = c.address || ''; b.acceptSmall = c.acceptSmall !== false;
        // 確定（法124条1項）。租税等は調査・確定の対象外（法134条1項）
        const review = b.review || {};
        if (b.publicClaim) {
          b.confirmed = b.filedNow; b.disputed = 0; b.natureConfirmed = b.nature;
        } else {
          const admitted = Math.min(review.admitted == null ? b.filedNow : review.admitted, b.filedNow);
          const objAmt = Math.min(admitted, b.objections.filter((o) => !o.withdrawnOn || o.withdrawnOn > until).reduce((s, o) => s + (o.amount == null ? admitted : o.amount), 0));
          b.confirmed = admitted - objAmt; b.disputed = b.filedNow - b.confirmed;
          b.natureConfirmed = review.natureAdmitted || b.nature;
          const det = b.determination;
          if (b.disputed > 0 && det && det.amount != null && (!det.decidedOn || det.decidedOn <= until) && ['assessed', 'judged'].includes(det.status)) {
            b.confirmed += Math.min(det.amount, b.disputed);
            b.disputed = 0; b.determined = true;
          }
        }
        // 債権調査の結果（同書式集の「確定債権額」欄）は調査の時点の額とし、その後の変更は備考に記載する
        if (b.publicClaim) b.investigated = b.filed;
        else {
          const r0 = b.reviewOrig || {};
          const adm0 = Math.min(r0.admitted == null ? b.filed : r0.admitted, b.filed);
          const obj0 = Math.min(adm0, b.objections.reduce((s, o) => s + (o.amount == null ? adm0 : o.amount), 0));
          b.investigated = adm0 - obj0;
        }
        if (!b.publicClaim && b.confirmed !== Math.max(0, b.investigated - (b.withdrawn || 0)) && b.confirmed > 0) {
          b.history.push(`確定額（${HB.natureCode(b.natureConfirmed, b).replace(/^停/, '').replace(/[A-Da-c]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0)).replace(/-/g, '－')}）${b.confirmed.toLocaleString('ja-JP')}円`);
        }
        b.shortfallPlanned = b.secured ? (review.shortfallAdmitted != null ? review.shortfallAdmitted : b.secured.plannedShortfall) : null;
        b.layer = b.natureConfirmed;
        b.code = HB.natureCode(b.nature, b);
        b.codeConfirmed = HB.natureCode(b.natureConfirmed, b);
        if (b.titled) b.note.push('有名義');
        if (b.debtorObjection) b.note.push('破産者異議');
        // 租税等として届け出られたものが、納期限と開始の日時から財団債権に当たる場合（法148条1項3号）
        const meta = input.meta || {};
        if (b.publicClaim && b.publicClaim.dueDate && meta.startAt && /^A:(tax|pub)$/.test(b.nature)) {
          const ct = HB.classifyTax({ dueDate: b.publicClaim.dueDate, startAt: meta.startAt, banPeriods: meta.banPeriods });
          if (ct.result === 'estate') warnings.push(`${b.key}（${b.type || "租税等"}）は財団債権に当たります：${ct.reason}。財団債権の欄で扱ってください`);
        }
        rows.push(b);
      }
    }
    return { rows, creditors: cred, warnings };
  };

  // 破産債権者表の行（同書式集の「破産債権者表」の列）
  HB.creditorTable = function (input, asOf) {
    const L = HB.ledger(input, asOf);
    return { rows: L.rows.map((b) => ({ key: b.key, no: b.no, branch: b.branch, creditor: b.creditorName, zip: b.zip, address: b.address, type: b.type, filed: b.filed, code: b.code, confirmed: b.investigated, confirmedNow: b.confirmed, shortfall: b.shortfallPlanned, codeConfirmed: b.investigated > 0 ? b.codeConfirmed : '', note: [...b.note, ...b.history].filter(Boolean).join('\n') })), totals: { filed: L.rows.reduce((s, b) => s + b.filed, 0), confirmed: L.rows.reduce((s, b) => s + b.investigated, 0) }, warnings: L.warnings };
  };

  // ---------------------------------------------------------------
  // 配当可能額（論点整理 5-1・5-12）
  // ---------------------------------------------------------------
  HB.fund = function (input, round) {
    const warnings = [];
    const lf = input.ledgerFund || {};
    const sum = (a) => (a || []).reduce((s, x) => s + (x.amount || 0), 0);
    const basis = HB.estateCutoffLabel(round.kind);
    let unpaid = 0;
    for (const e of input.estateClaims || []) {
      const rest = Math.max(0, (e.amount || 0) - (e.paid || 0));
      if (!rest) continue;
      if (round.date && e.knownOn && e.knownOn > round.date) { warnings.push(`財団債権（${e.payee}）は${basis}の後に知れたものとして控除していません（法203条）`); continue; }
      unpaid += rest;
    }
    if (round.fund != null) return { total: round.fund, given: true, unpaid, warnings };
    const receipts = sum(lf.receipts), expenses = sum(lf.expenses);
    const r = lf.reserve || {};
    const nCred = (input.creditors || []).length;
    const reserve = (r.fixed || 0) + (r.perCreditor || 0) * nCred;
    const total = receipts - expenses - unpaid - reserve;
    if (total < 0) warnings.push('配当可能額がマイナスです。財団債権の按分弁済（法152条）を検討してください');
    return { total: Math.max(0, total), receipts, expenses, unpaid, reserve, warnings };
  };
  HB.estateCutoffLabel = (kind) => ({ final: '配当額の通知を発した時', simple: '配当表に対する異議申立期間の経過時', consent: '同意配当の許可時', interim: '配当率の通知を発した時', additional: '追加配当の配当額の通知を発した時', settlement: '簡易分配の許可の時' }[kind] || '基準時');

  // ---------------------------------------------------------------
  // 参加資格（論点整理 第5・第6。エンジン仕様 第6）
  // ---------------------------------------------------------------
  // b: 枝番、round: 回、dec: その回の decisions[key]
  // 戻り値 { participating, treat, reason, segments: [{ amount, treat, reason }] }
  //   segments は参加額の内訳。確定した部分（支払）と異議等のある部分（供託・寄託）のように扱いが分かれるときに複数になる。
  //   配分は枝番単位（累積配当率）で行い、その回の配当額を内訳の額の比で分ける
  HB.eligibility = function (b, round, dec) {
    dec = dec || {};
    const interim = round.kind === 'interim';
    const out = { participating: 0, treat: 'excluded', reason: [], segments: [] };
    if (b.confirmed + b.disputed <= 0) { out.reason.push(b.filedNow === 0 ? '届出全部取下' : '確定債権額0'); return out; }
    const segs = [];
    if (b.confirmed > 0) segs.push({ amount: b.confirmed, treat: 'pay', reason: '' });
    // 異議等のある部分（法198条1項・202条1号・214条1項1号）。有名義債権は証明を要しない（法198条1項括弧書・129条）
    if (b.disputed > 0) {
      const st = (b.determination || {}).status;
      if (b.titled) {
        if (st === 'titledSuitPending' || st === 'resumedPending' || dec.provenPending) {
          segs.push({ amount: b.disputed, treat: interim ? 'trust' : 'deposit', reason: interim ? '有名義債権：異議の主張の訴訟係属（寄託・法214条1項1号）' : '有名義債権：異議の主張の訴訟係属（供託・法202条1号）' });
        } else {
          segs.push({ amount: b.disputed, treat: 'pay', reason: '' });
          out.reason.push('有名義債権：異議の主張の訴訟がないため、異議はなかったもの・認めたものとみなす（法129条4項）');
        }
      } else if (dec.provenPending) {
        segs.push({ amount: b.disputed, treat: interim ? 'trust' : 'deposit', reason: interim ? '確定手続係属（寄託・法214条1項1号）' : '確定手続係属（供託・法202条1号）' });
      } else out.reason.push(`異議等のある${b.disputed.toLocaleString('ja-JP')}円は除斥（法198条1項）`);
    }
    let amt = segs.reduce((s, x) => s + x.amount, 0);
    if (amt <= 0) return out;
    // 参加額を上限 cap に減らす（異議等のある部分から先に減らす）
    const capTo = (cap) => {
      let over = amt - cap;
      for (const sg of segs.slice().reverse()) { const d = Math.min(over, sg.amount); sg.amount -= d; over -= d; }
      amt = Math.min(amt, cap);
    };
    // 枝番全体の扱いを変える（既に供託・寄託の部分はそのまま）
    const whole = (treat, reason) => { for (const sg of segs) if (sg.treat === 'pay') { sg.treat = treat; sg.reason = reason; } out.reason.push(reason); };
    // 租税等で不服申立て係属（法202条2号・214条1項2号）
    if (b.publicClaim && b.publicClaim.appeal && !(b.publicClaim.appealEndedOn && round.date && b.publicClaim.appealEndedOn <= round.date)) whole(interim ? 'trust' : 'deposit', interim ? '不服申立て係属（寄託・法214条1項2号）' : '不服申立て係属（供託・法202条2号）');
    // 別除権（法108条・196条3項・198条3項〜5項・210条）
    if (b.secured) {
      const unsecured = dec.unsecuredProven || 0;
      if (interim) {
        if (dec.disposalStarted && dec.shortfallShown != null) {
          capTo(dec.shortfallShown + unsecured);
          // 疎明があった額に係る部分は寄託、担保されないこととなった額は支払（法214条1項3号）
          if (unsecured > 0 && segs.length === 1 && segs[0].treat === 'pay') {
            const tr = Math.max(0, amt - unsecured);
            segs.splice(0, 1, { amount: amt - tr, treat: 'pay', reason: '' }, { amount: tr, treat: 'trust', reason: '処分着手の証明・不足額の疎明（寄託・法210条1項・214条1項3号）' });
            out.reason.push('処分着手の証明・不足額の疎明（寄託・法210条1項・214条1項3号）');
          } else whole('trust', '処分着手の証明・不足額の疎明（寄託・法210条1項・214条1項3号）');
        } else if (unsecured) { capTo(unsecured); out.reason.push('担保されないこととなった額で参加（法108条1項ただし書）'); }
        else { out.reason.push('別除権：処分着手の証明・不足額の疎明なし（法210条1項）'); return out; }
      } else if (dec.shortfallProven != null || unsecured) {
        capTo((dec.shortfallProven || 0) + unsecured); out.reason.push('不足額等の証明あり（法198条3項）');
      } else if (b.secured.rootMortgage && b.secured.maxAmount != null) {
        capTo(Math.max(0, amt - b.secured.maxAmount)); out.reason.push('根抵当権：極度額を超える部分（法196条3項・198条4項）');
      } else { out.reason.push('別除権：不足額の証明なし（法198条3項）'); return out; }
    }
    // 停止条件付・将来の請求権（法198条2項・214条1項4号）
    if (b.condition === 'suspensive' || b.condition === 'future') {
      if (interim && !dec.conditionMet) whole('trust', '停止条件付・将来の請求権（寄託・法214条1項4号）');
      else if (!interim && !dec.conditionMet) { out.reason.push('除斥期間内に行使できるに至っていない（法198条2項）'); return out; }
    }
    // 解除条件付（法201条3項・212条・214条1項5号）
    if (b.condition === 'resolutory') {
      if (dec.resolutoryMet) { out.reason.push('解除条件成就'); return out; }
      if (interim && !dec.security) whole('trust', '解除条件付・担保なし（寄託・法214条1項5号）');
    }
    if (dec.refuse) whole('deposit', '受け取らない（供託・法202条3号）');
    if (interim && !b.acceptSmall) whole('trust', '1000円未満受領意思の届出なし（寄託・法214条1項6号）');
    const kept = segs.filter((x) => x.amount > 0);
    for (const sg of kept) if (sg.reason && !out.reason.includes(sg.reason)) out.reason.push(sg.reason);
    out.segments = kept;
    out.participating = amt;
    const ts = [...new Set(kept.map((x) => x.treat))];
    out.treat = amt <= 0 ? 'excluded' : ts.length === 1 ? ts[0] : 'mixed';
    return out;
  };

  // 運用上の工夫による簡易分配（論点 6-8）。債権調査を経ない「事実上の債権調査」の額（認否を入れていれば確定した額）で、
  // round.upTo の層までを対象に按分する。異議等のある部分・不足額の決まらない別除権付債権・行使できない停止条件付債権は対象外
  HB.settlementEligibility = function (b, round, dec, settings) {
    dec = dec || {};
    const out = { participating: 0, treat: 'excluded', reason: [], segments: [] };
    const order = HB.layerOrder(settings);
    if (round.upTo && order.indexOf(b.layer) > order.indexOf(round.upTo)) { out.reason.push('この簡易分配の対象外の順位'); return out; }
    if (round.basis === 'art101' && b.layer !== 'A:gpp2') { out.reason.push('法101条の弁済許可の対象は優先的破産債権である給料・退職手当'); return out; }
    if (dec.decline) { out.reason.push('和解に応じない'); return out; }
    let amt = b.confirmed;
    if (amt <= 0) { out.reason.push(b.filedNow === 0 ? '届出全部取下' : '対象とする額0'); return out; }
    if (b.disputed > 0) out.reason.push(`争いのある${b.disputed.toLocaleString('ja-JP')}円は対象外`);
    if (b.secured) {
      const agreed = (dec.shortfallProven || 0) + (dec.unsecuredProven || 0);
      if (!agreed) { out.reason.push('別除権付：不足額が決まらないため簡易分配に加わらない'); return out; }
      amt = Math.min(amt, agreed);
    }
    if ((b.condition === 'suspensive' || b.condition === 'future') && !dec.conditionMet) { out.reason.push('停止条件付・将来の請求権で行使できない'); return out; }
    out.participating = amt; out.treat = 'pay'; out.segments = [{ amount: amt, treat: 'pay', reason: '' }];
    return out;
  };

  // ---------------------------------------------------------------
  // 配分の核：累積配当率（エンジン仕様 第7 手順3）
  // ---------------------------------------------------------------
  // items: [{ c: 参加額, p: 既に受けた額 }]、F: 回った額。戻り値 { full, rNum, scale, pays, rExact }
  HB.layerAllocate = function (items, F, digits, remainder) {
    const SCALE = 10n ** BigInt(digits + 2);
    const Fb = BigInt(F);
    const its = items.map((x) => ({ c: BigInt(x.c), p: BigInt(Math.min(x.p, x.c)) }));
    const needFull = its.reduce((s, x) => s + (x.c - x.p), 0n);
    if (needFull <= Fb) return { full: true, rNum: SCALE, scale: SCALE, pays: its.map((x) => Number(x.c - x.p)), used: Number(needFull) };
    // 実数の r*：p/c の小さい順に参加者を加え、r =（F＋Σp）/Σc が次のしきい値を超えないところ
    const idx = its.map((x, i) => i).filter((i) => its[i].c > 0n).sort((a, b) => { const l = its[a].p * its[b].c, r = its[b].p * its[a].c; return l < r ? -1 : l > r ? 1 : a - b; });
    let C = 0n, P = 0n, num = 0n, den = 1n;
    for (let k = 0; k < idx.length; k++) {
      const x = its[idx[k]]; C += x.c; P += x.p;
      const nx = idx[k + 1] != null ? its[idx[k + 1]] : null;
      if (!nx || (Fb + P) * nx.c <= nx.p * C) { num = Fb + P; den = C; break; }
    }
    const rNum = (num * SCALE) / den; // 切捨て
    let pays = its.map((x) => { const t = (x.c * rNum) / SCALE - x.p; return t > 0n ? t : 0n; });
    if (remainder === 'exhaust') {
      // r* での額の1円未満を、端数の大きい順に1円ずつ
      const ex = its.map((x) => { const t = x.c * num - x.p * den; return t > 0n ? t : 0n; }); // ×den
      pays = ex.map((t) => t / den);
      let left = Fb - pays.reduce((s, x) => s + x, 0n);
      const ord = ex.map((t, i) => [t % den, i]).filter(([, i]) => ex[i] > 0n).sort((a, b) => (a[0] > b[0] ? -1 : a[0] < b[0] ? 1 : a[1] - b[1]));
      for (const [, i] of ord) { if (left <= 0n) break; pays[i] += 1n; left -= 1n; }
    }
    const P2 = pays.map(Number);
    return { full: false, rNum, scale: SCALE, pays: P2, used: P2.reduce((s, x) => s + x, 0), rExact: [num, den] };
  };
  HB.rateText = function (rNum, scale, digits) {
    if (rNum == null) return '';
    const pct = (BigInt(rNum) * 10n ** BigInt(digits) * 100n) / BigInt(scale); // 百分率 × 10^digits
    const str = pct.toString().padStart(digits + 1, '0');
    return `${str.slice(0, str.length - digits)}.${str.slice(str.length - digits)}%`;
  };

  // ---------------------------------------------------------------
  // 配分（エンジン仕様 第7）
  // ---------------------------------------------------------------
  // parts: [{ key, creditorId, layer, c, p, treat, acceptSmall, trust, group }]
  HB.allocate = function (parts, F, settings, opt) {
    opt = opt || {};
    const layers = opt.layers || HB.layerOrder(settings);
    const out = {};
    const trace = [];
    const excludedCred = new Set();
    const forfeited = {};
    const smallTh = settings.smallThreshold;
    let forfeitedTrust = 0;
    for (let iter = 0; iter < 100; iter++) {
      for (const x of parts) out[x.key] = 0;
      let rem = F + forfeitedTrust; // 1000円未満で除いた債権者の寄託額も他の債権者に配る（法214条5項）
      const layerRes = [];
      let stopped = false;
      for (const L of layers) {
        const its = parts.filter((x) => x.layer === L && x.c > 0 && !excludedCred.has(x.creditorId));
        const lr = { key: L, label: HB.layerLabel(L), c: its.reduce((s, x) => s + x.c, 0), p: its.reduce((s, x) => s + Math.min(x.p, x.c), 0), F: 0, paid: 0, full: false, rate: null };
        if (!its.length) { if (parts.some((x) => x.layer === L)) layerRes.push(lr); continue; }
        if (stopped) { layerRes.push(lr); continue; }
        lr.F = rem;
        const a = HB.layerAllocate(its.map((x) => ({ c: x.c, p: x.p })), rem, settings.rateDigits, settings.remainder);
        its.forEach((x, i) => (out[x.key] = a.pays[i]));
        lr.paid = a.used; lr.full = a.full; lr.rNum = a.rNum; lr.scale = a.scale;
        lr.rate = HB.rateText(a.rNum, a.scale, settings.rateDigits);
        rem -= a.used;
        if (!a.full) { stopped = true; lr.residual = rem; }
        layerRes.push(lr);
        // 一部代位の配り分け（論点 7-7）
        if (settings.subrogationPriority === 'original') {
          const groups = {};
          for (const x of its) if (x.group) (groups[x.group.group] = groups[x.group.group] || []).push(x);
          for (const [gid, mem] of Object.entries(groups)) {
            const orig = mem.filter((x) => x.group.role === 'original'), subs = mem.filter((x) => x.group.role !== 'original');
            if (!orig.length || !subs.length) continue;
            let pool = mem.reduce((s, x) => s + out[x.key], 0);
            for (const o of orig) { const need = Math.max(0, o.c - o.p); const give = Math.min(need, pool); out[o.key] = give; pool -= give; }
            const sc = subs.reduce((s, x) => s + out[x.key], 0) || subs.length;
            let left = pool;
            subs.forEach((x, i) => { const v = i === subs.length - 1 ? left : Math.floor((pool * (out[x.key] || 1)) / sc); out[x.key] = v; left -= v; });
            trace.push(`一部代位（${gid}）：原債権者に先に充て、残り${pool}円を代位者へ`);
          }
        }
      }
      // 1000円未満（法201条5項・214条5項）
      if (opt.noSmallCheck) { return { amounts: out, layers: layerRes, residual: rem, excludedCreditors: [...excludedCred], forfeited, forfeitedTrust, trace }; }
      const byCred = {};
      for (const x of parts) if (!excludedCred.has(x.creditorId)) byCred[x.creditorId] = (byCred[x.creditorId] || 0) + out[x.key] + (x.trust || 0);
      const newly = Object.entries(byCred).filter(([cid, v]) => v > 0 && v < smallTh && parts.some((x) => x.creditorId === cid && !x.acceptSmall));
      if (!newly.length) return { amounts: out, layers: layerRes, residual: rem, excludedCreditors: [...excludedCred], forfeited, forfeitedTrust, trace };
      for (const [cid, v] of newly) {
        excludedCred.add(cid);
        for (const x of parts) if (x.creditorId === cid) { forfeited[x.key] = out[x.key]; forfeitedTrust += x.trust || 0; }
        trace.push(`債権者 ${cid} の配当額の合計 ${v}円が${smallTh}円未満で受領意思の届出がないため除いて計算し直す（法201条5項）`);
      }
    }
    throw new Error('1000円未満の再計算が収束しません');
  };

  // ---------------------------------------------------------------
  // 配当（エンジン仕様 第5〜第7・第13）
  // ---------------------------------------------------------------
  HB.distribute = function (input, roundIndex) {
    const settings = Object.assign({}, HB.DEFAULT_SETTINGS, input.settings || {});
    const rounds = input.rounds || [];
    if (roundIndex == null) roundIndex = rounds.length - 1;
    const state = {}; // key -> { received, trust, deposit, forfeitDeemed, art }
    let result = null;
    let baseRound = null; // 追加配当の基礎（最後・簡易・同意配当の結果）
    for (let i = 0; i <= roundIndex; i++) {
      result = distributeRound(input, i, settings, state, baseRound);
      if (['final', 'simple', 'consent'].includes(result.kind)) baseRound = result;
    }
    return result;
  };

  function distributeRound(input, ri, settings, state, baseRound) {
    const round = input.rounds[ri];
    const kind = round.kind;
    const interim = kind === 'interim';
    const warnings = [];
    const L = HB.ledger(input, round.date);
    warnings.push(...L.warnings);
    const hist = input.rounds.slice(0, ri);
    // 要件の点検（論点 5-13）
    if (kind === 'simple' && hist.some((r) => r.kind === 'interim')) warnings.push('中間配当をした事件では簡易配当の許可をすることができません（法207条）');
    if (kind === 'simple' && round.simpleType === 'roundNotice') warnings.push('配当時異議確認型の簡易配当です。配当の通知に、簡易配当をすることにつき異議のある破産債権者は届出の日から1週間以内に異議を述べるべき旨を記載してください。異議があれば許可は取り消されます（法206条）');
    if (kind === 'additional' && !baseRound) warnings.push('追加配当の基礎となる最後配当・簡易配当・同意配当がありません（法215条3項）');
    if (kind === 'settlement') {
      if (round.basis === 'art101' && hist.some((r) => ['final', 'simple', 'consent', 'interim'].includes(r.kind))) warnings.push('法101条の弁済許可は、最初の配当の許可があるまでの間に限られます（法101条1項）');
      if (round.basis !== 'art101' && !round.upTo) warnings.push('一般の破産債権まで和解契約方式で分配するのは、債権者が少なく債権額に争いがなく、全員と和解契約ができる事案に限られます。分配後は異時廃止で終了するのが通常です（運用上の工夫）');
      if ((round.decisions && Object.values(round.decisions).some((d) => d && d.decline))) warnings.push('和解に応じない債権者がいます。和解契約方式は対象の債権者全員との和解が前提です');
    }
    const fund = HB.fund(input, round);
    warnings.push(...fund.warnings);
    if (kind === 'simple' && round.simpleType === 'small' && fund.total >= 10000000) warnings.push('配当可能額が1000万円以上です（少額型の簡易配当は法204条1項1号）');
    const st = (k) => (state[k] = state[k] || { received: 0, trustP: 0, trustO: 0, deposit: 0, deemed: 0, art: 0 });
    // 101条・109条の弁済（論点 5-10）
    for (const pp of round.priorPayments || []) st(pp.branchRef).art += pp.amount;
    let F = fund.total;
    const rows = [];
    const parts = [];
    for (const b of L.rows) {
      const s = st(b.key);
      let el;
      if (kind === 'additional' && baseRound) {
        const br = baseRound.rows.find((x) => x.key === b.key);
        if (br && br.participating > 0 && br.treat !== 'excluded') {
          if (b.determined && br.segments.some((x) => x.treat === 'deposit')) {
            const amt = Math.min(br.participating, b.confirmed);
            el = { participating: amt, treat: amt > 0 ? 'pay' : 'excluded', reason: amt < br.participating ? ['確定した額に減額'] : [], segments: amt > 0 ? [{ amount: amt, treat: 'pay', reason: '' }] : [] };
          } else el = { participating: br.participating, treat: br.treat, reason: br.reason.filter((x) => /供託|寄託/.test(x)), segments: br.segments.map((x) => Object.assign({}, x)) };
        } else el = { participating: 0, treat: 'excluded', reason: ['基礎の配当表に参加していない'], segments: [] };
      } else if (kind === 'settlement') el = HB.settlementEligibility(b, round, (round.decisions || {})[b.key], settings);
      else el = HB.eligibility(b, round, (round.decisions || {})[b.key]);
      // 寄託の後始末（論点 6-4。法201条2項・3項、214条2項〜5項）
      // 最後配当等では、寄託額をいったん配当原資に戻し、累積配当率で配り直す。寄託された債権者には、その回に配られた額のうち寄託額までを寄託から払い、
      // 寄託額のほうが多ければ（疎明額より不足額が少なかった場合など）、残りは他の債権者に配られたことになる
      let trustReturned = 0;
      const trustAll = s.trustP + s.trustO;
      let stillPending = false;
      if (!interim && trustAll > 0) {
        F += trustAll;
        if (el.treat === 'excluded' || el.participating === 0) { trustReturned = trustAll; el.reason.push(`寄託額${trustAll.toLocaleString('ja-JP')}円を配当に充てる（法201条2項・214条3項）`); }
        else stillPending = el.segments.some((x) => x.treat === 'deposit' && /202条1号|202条2号/.test(x.reason));
      }
      const deemed = kind === 'additional' && settings.deemReceivedOnForfeit ? s.deemed : 0;
      const prior = el.treat === 'excluded' ? 0 : s.received + s.deposit + s.art + deemed + (interim ? trustAll : 0);
      const row = {
        key: b.key, no: b.no, branch: b.branch, creditorId: b.creditorId, creditor: b.creditorName, zip: b.zip, address: b.address, type: b.type,
        filed: b.filed, code: b.code, confirmed: b.investigated, confirmedNow: b.confirmed, shortfall: b.shortfallPlanned, codeConfirmed: b.investigated > 0 ? b.codeConfirmed : '',
        layer: b.layer, participating: el.participating, treat: el.participating > 0 ? el.treat : 'excluded', reason: el.reason, segments: el.segments,
        prior, trustHeld: interim ? 0 : trustAll - trustReturned, trustP: s.trustP, stillPending, trustReturned, note: [...b.note, ...b.history].filter(Boolean), remaining: b.remaining, acceptSmall: b.acceptSmall,
      };
      rows.push(row);
      if (row.treat !== 'excluded') parts.push({ key: b.key, creditorId: b.creditorId, layer: b.layer, c: el.participating, p: prior, treat: row.treat, acceptSmall: b.acceptSmall, trust: 0, group: b.subrogation });
    }
    // 配分
    const A = HB.allocate(parts, F, settings, { noSmallCheck: interim || kind === 'consent' || kind === 'settlement' });
    F += A.forfeitedTrust || 0;
    const fmt = (n) => n.toLocaleString('ja-JP');
    for (const r of rows) {
      r.alloc = A.amounts[r.key] || 0; // その回に配った額（寄託から払う額を含む）
      r.trustReleased = Math.min(r.trustHeld || 0, r.alloc);
      r.trustExcess = (r.trustHeld || 0) - r.trustReleased;
      r.amount = r.alloc - r.trustReleased; // 配当表の「配当することができる金額」（寄託から払う額を除く）
      r.trustToDeposit = r.stillPending ? Math.min(r.trustP, r.trustReleased) : 0;
      r.trustToPay = r.trustReleased - r.trustToDeposit;
      if (A.forfeited[r.key] != null) {
        r.forfeited = A.forfeited[r.key]; r.amount = 0; r.alloc = 0; r.trustReleased = 0; r.trustToDeposit = 0; r.trustToPay = 0;
        r.note.push(`配当額${r.trustHeld ? '（寄託額を含む）' : ''}が1000円未満で受領意思の届出がないため配当しない（法201条5項${r.trustHeld ? '・214条5項' : ''}）`);
      }
      // 同意配当の手修正（論点 6-7）
      if (kind === 'consent' && round.overrides && round.overrides[r.key] != null) { r.amount = round.overrides[r.key]; r.alloc = r.amount + r.trustReleased; r.overridden = true; r.note.push('同意配当の配当額（手修正）'); }
      r.cumulative = r.prior + r.alloc;
      // その回の配当額を内訳（支払・供託・寄託）の額の比で分ける
      r.split = { pay: 0, deposit: 0, trust: 0 };
      const segs = r.segments || [];
      if (r.amount > 0 && segs.length) {
        let left = r.amount;
        const shares = segs.map((sg) => Math.floor((r.amount * sg.amount) / r.participating));
        left -= shares.reduce((x, y) => x + y, 0);
        const first = Math.max(0, segs.findIndex((sg) => sg.treat === 'pay'));
        shares[first] += left;
        segs.forEach((sg, i) => { r.split[sg.treat] += shares[i]; sg.paid = shares[i]; });
      } else if (r.amount > 0) r.split.pay = r.amount;
      if (!r.forfeited) { r.split.deposit += r.trustToDeposit; r.split.pay += r.trustToPay; }
      for (const sg of segs) if (sg.treat !== 'pay' && (sg.paid || 0) > 0) r.note.push(`${segs.length > 1 ? `うち${fmt(sg.paid)}円を` : '配当額を'}${sg.treat === 'deposit' ? '供託' : '寄託'}（${sg.reason}）`);
      if (r.trustReleased > 0 && !r.forfeited) r.note.push(`中間配当の寄託額${fmt(r.trustReleased)}円を${r.trustToDeposit ? `供託に移す（法214条2項）${r.trustToPay ? `、${fmt(r.trustToPay)}円は支払う` : ''}` : '併せて支払う'}`);
      if (r.trustExcess > 0 && !r.forfeited && r.treat !== 'excluded') r.note.push(`寄託額のうち${fmt(r.trustExcess)}円は他の債権者に配当（法214条3項の趣旨）`);
      if (r.treat === 'excluded') { const rs = r.reason.filter((x) => !/^届出全部取下$|^確定債権額0$/.test(x)); if (rs.length) r.note.push(rs.join('、')); }
      else { const rs = r.reason.filter((x) => /129条4項|不足額等の証明|極度額|担保されないこと/.test(x)); if (rs.length) r.note.push(rs.join('、')); }
      if (r.remaining != null && r.cumulative > r.remaining) r.note.push(`実体法上の残債権額${fmt(r.remaining)}円を超える配当（最決平成29年9月12日。超過部分の清算は当事者間）`);
    }
    if (kind === 'consent') {
      const tot = rows.reduce((x, r) => x + r.amount, 0);
      if (tot > F) warnings.push(`同意配当の配当額の合計${tot}円が配当可能額${F}円を超えています`);
    }
    // 状態の更新
    for (const r of rows) {
      const s = st(r.key);
      if (interim) {
        s.received += r.split.pay;
        for (const sg of r.segments || []) if (sg.treat === 'trust') { if (/214条1項1号|214条1項2号/.test(sg.reason)) s.trustP += sg.paid || 0; else s.trustO += sg.paid || 0; }
        continue;
      }
      if (r.forfeited) { s.deemed += A.forfeited[r.key] || 0; s.trustP = 0; s.trustO = 0; continue; }
      s.deposit += r.split.deposit; s.received += r.split.pay;
      s.trustP = 0; s.trustO = 0; // 寄託は精算済み（払った額は split に入り、残りは他の債権者に配った）
    }
    // 小計・集計
    const sumBy = (f) => rows.reduce((x, r) => x + f(r), 0);
    const subtotals = A.layers.map((l) => ({ key: l.key, label: l.label, participating: sumBy((r) => (r.layer === l.key ? r.participating : 0)), amount: sumBy((r) => (r.layer === l.key ? r.amount : 0)), rate: l.rate, full: l.full }));
    const reasonOf = (r, re) => [...new Set([...(r.segments || []).filter((x) => re.test(x.reason)).map((x) => x.reason), ...(r.trustToDeposit ? ['寄託額を供託に移す（法214条2項）'] : [])])].join('、');
    const deposits = rows.filter((r) => r.split.deposit > 0).map((r) => ({ key: r.key, creditor: r.creditor, amount: r.split.deposit, reason: reasonOf(r, /供託/) }));
    const trusts = rows.filter((r) => r.split.trust > 0).map((r) => ({ key: r.key, creditor: r.creditor, amount: r.split.trust, reason: reasonOf(r, /寄託/) }));
    const excluded = rows.filter((r) => r.treat === 'excluded').map((r) => ({ key: r.key, creditor: r.creditor, reason: r.reason.join('、') }));
    const totalAmount = sumBy((r) => r.amount);
    const totalAlloc = sumBy((r) => r.alloc);
    // 全部の層に満額を配っても残る額（論点 5-8）
    const allFull = A.layers.every((l) => l.full || l.c === 0);
    if (allFull && F - totalAlloc > 0) warnings.push(`すべての破産債権に満額を配当しても${fmt(F - totalAlloc)}円が残ります（残余は破産者（法人では清算の手続）に帰属します。開始後の利息等の劣後的破産債権の届出・認否を確かめてください）`);
    return {
      kind, label: kind === 'settlement' ? `${HB.SETTLEMENT_BASIS_LABEL[round.basis || 'art78']}による簡易分配${round.upTo ? `（${HB.layerLabel(round.upTo)}まで）` : ''}` : HB.ROUND_LABEL[kind] + (kind === 'simple' && round.simpleType ? `（${HB.SIMPLE_TYPE_LABEL[round.simpleType]}）` : ''),
      round, fund: Object.assign({}, fund, { distributable: F }), layers: A.layers, rows, subtotals, deposits, trusts, excluded,
      totals: { filed: sumBy((r) => r.filed), confirmed: sumBy((r) => r.confirmed), participating: sumBy((r) => r.participating), amount: totalAmount, trustReleased: sumBy((r) => r.trustReleased || 0) },
      residual: F - totalAlloc, surplus: allFull ? F - totalAlloc : 0, warnings, trace: A.trace,
      schedule: round.publishedOn || round.arrivalReportedOn ? HB.schedule(Object.assign({ kind }, round)) : null,
    };
  }

  // ---------------------------------------------------------------
  // 財団債権の按分弁済（法152条。エンジン仕様 第8）
  // ---------------------------------------------------------------
  HB.estatePay = function (input, opt) {
    opt = opt || {};
    const settings = Object.assign({}, HB.DEFAULT_SETTINGS, input.settings || {});
    const warnings = [];
    const available = (opt.available != null ? opt.available : (input.estatePay || {}).available || 0) - (settings.estateFeeDeduct || 0);
    const tiers = settings.estateDepositTier ? ['fee', 'deposit', 'admin', 'general'] : ['fee', 'admin', 'general'];
    const parts = [];
    const rows = [];
    for (const e of input.estateClaims || []) {
      const rest = Math.max(0, (e.amount || 0) - (e.paid || 0));
      let tier = e.tier || 'general';
      if (!settings.estateDepositTier && tier === 'deposit') tier = 'admin';
      const row = { id: e.id, payee: e.payee, label: e.label || '', tier, tierLabel: HB.ESTATE_TIER_LABEL[tier], amount: rest, pay: 0, note: [] };
      if (e.secured) { row.note.push('財団債権を被担保債権とする担保権があるため対象外（法152条1項ただし書）'); warnings.push(`${e.payee}：担保権の効力は妨げられないため、按分弁済の計算から除いています`); rows.push(row); continue; }
      rows.push(row);
      if (rest > 0) parts.push({ key: e.id, creditorId: e.id, layer: tier, c: rest, p: 0, acceptSmall: true, group: e.subrogation || null });
    }
    const A = HB.allocate(parts, Math.max(0, available), settings, { noSmallCheck: true, layers: tiers });
    for (const r of rows) r.pay = A.amounts[r.id] || 0;
    for (const l of A.layers) l.label = HB.ESTATE_TIER_LABEL[l.key];
    return { available, tiers: A.layers, rows, totalPay: rows.reduce((s, r) => s + r.pay, 0), residual: A.residual, warnings, trace: A.trace };
  };

  // ---------------------------------------------------------------
  // 労働者健康安全機構の立替払の充当（エンジン仕様 第9。論点 7-6）
  // ---------------------------------------------------------------
  // w: { name, retire: { estate, priority }, wages: [{ label, due, estate, priority }], advance }
  // 補助計算の欄の入力（1行に1件、カンマ・空白区切り）の読み取り。画面とテストで同じものを使う
  const toInt = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[,，\s円]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))); return isFinite(n) ? Math.floor(n) : null; };
  const rows = (text) => String(text || '').split(/\n/).map((l) => l.trim().split(/[,，\s]+/)).filter((a) => a[0]);
  // 子の監護の費用：「支払期,額,子の数,月数」
  HB.parseSupportLines = (text) => rows(text).map(([due, amt, ch, mo]) => ({ due, amount: toInt(amt) || 0, children: toInt(ch) || 1, months: toInt(mo) || 1 }));
  // 機構の立替払の給料：「月,弁済期,財団部分,優先部分」
  HB.parseJlhsWages = (text) => rows(text).map(([label, due, est, pri]) => ({ label, due, estate: toInt(est) || 0, priority: toInt(pri) || 0 }));
  // 補助計算の欄の入力（設例の helper と同じ形）から、各計算の結果をまとめて出す
  HB.helperResults = function (H, meta, settings) {
    H = H || {}; meta = meta || {};
    const start = meta.startAt || '';
    const out = {};
    if (start && H.taxDue) out.tax = HB.classifyTax({ dueDate: H.taxDue, startAt: start, banPeriods: meta.banPeriods });
    if (toInt(H.retAmt) != null) out.retire = HB.retireSplit({ amount: toInt(H.retAmt), last3mBeforeRetire: toInt(H.ret3r) || 0, last3mBeforeStart: toInt(H.ret3s) || 0 });
    if (start && H.supLines) out.support = HB.supportSplit({ installments: HB.parseSupportLines(H.supLines), startAt: start, includeAfter: (settings || {}).childSupportInstallmentsAfterStart });
    if (start && toInt(H.niAmt) != null && H.niDue) out.noInterest = HB.noInterestSplit({ amount: toInt(H.niAmt), due: H.niDue, startAt: start });
    if (toInt(H.jAdv) != null) out.jlhs = HB.jlhs({ name: H.jName || '元従業員', retire: { estate: toInt(H.jRetE) || 0, priority: toInt(H.jRetP) || 0 }, wages: HB.parseJlhsWages(H.jWages), advance: toInt(H.jAdv) }, settings);
    return out;
  };
  HB.jlhs = function (w, settings) {
    settings = Object.assign({}, HB.DEFAULT_SETTINGS, settings || {});
    let left = w.advance || 0;
    const agency = [], worker = [];
    let gseq = 0;
    const split = (label, estate, priority) => {
      const tot = estate + priority;
      const use = Math.min(left, tot);
      left -= use;
      let ae, ap;
      if (settings.jlhsRetireSplit === 'priorityFirst') { ap = Math.min(use, priority); ae = use - ap; }
      else { ae = tot ? Math.floor((use * estate) / tot) : 0; ap = use - ae; }
      for (const [cls, a, all] of [['estate', ae, estate], ['priority', ap, priority]]) {
        if (!all) continue;
        const partial = a > 0 && a < all;
        const group = partial ? { group: `${w.name}-${label}-${cls}-${++gseq}` } : null;
        if (a > 0) agency.push({ label, class: cls, amount: a, subrogation: group ? Object.assign({ role: 'subrogee' }, group) : null });
        if (all - a > 0) worker.push({ label, class: cls, amount: all - a, subrogation: group ? Object.assign({ role: 'original' }, group) : null });
      }
    };
    if (w.retire) split('退職手当', w.retire.estate || 0, w.retire.priority || 0);
    for (const m of (w.wages || []).slice().sort((a, b) => (a.due || '').localeCompare(b.due || ''))) split(m.label || m.due, m.estate || 0, m.priority || 0);
    if (left > 0) agency.push({ label: '充当先のない立替額', class: 'none', amount: left });
    return { agency, worker };
  };

})(typeof window !== 'undefined' ? window : globalThis);
