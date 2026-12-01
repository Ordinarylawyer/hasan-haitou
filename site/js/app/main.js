// 破産配当 ― 画面
// 状態（state）は入力欄の文字列をそのまま持ち、計算のときに toInput() でエンジンの入力（数値）に直す
(function () {
  'use strict';
  const HB = window.HB;
  const esc = HB.esc;
  const yen = HB.yen;
  const $ = (s, el = document) => el.querySelector(s);

  // ---------------------------------------------------------------
  // 状態
  // ---------------------------------------------------------------
  let seq = 0;
  const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
  const blankCreditor = () => ({ id: newId('c'), name: '', zip: '', address: '', acceptSmall: true, bank: '' });
  const blankBranch = (n) => ({
    branch: String(n || 1), type: '', filed: '', nature: 'B', admitted: '', natureAdmitted: '', objection: '', objectionBy: '', objectionWithdrawnOn: '',
    secured: false, asset: '', plannedShortfall: '', shortfallAdmitted: '', rootMortgage: false, maxAmount: '', condition: 'none', titled: false,
    publicClaim: false, dueDate: '', appeal: false, appealEndedOn: '', detStatus: '', detAmount: '', detDate: '', remaining: '', subGroup: '', subRole: '', debtorObjection: false, note: '',
  });
  const blankFiling = (no, creditorId) => ({ no: String(no), creditorId: creditorId || '', filedOn: '', branches: [blankBranch(1)], events: [] });
  const blankEvent = () => ({ type: 'withdraw', branch: '1', on: '', amount: '', to: '', newType: '', partialPayment: false, by: 'creditor' });
  const blankEstate = () => ({ id: newId('e'), payee: '', label: '', tier: 'general', amount: '', paid: '', knownOn: '', secured: false, subGroup: '', subRole: '' });
  const blankRound = (kind) => ({ kind: kind || 'simple', simpleType: 'small', basis: 'art78', upTo: '', date: '', permittedOn: '', publishedOn: '', arrivalReportedOn: '', fund: '', decisions: {}, priorPayments: [], overrides: {} });
  const blankState = () => ({
    version: 1,
    meta: { caseNo: '', court: '', debtor: '', debtorType: 'corp', trustee: '', startDate: '', startTime: '', petitioner: 'self', docDate: '', banPeriods: [] },
    creditors: [],
    filings: [],
    estateClaims: [],
    ledgerFund: { receipts: [], expenses: [], reserveFixed: '', reservePer: '' },
    rounds: [blankRound('simple')],
    estatePay: { available: '' },
    settings: Object.assign({}, HB.DEFAULT_SETTINGS),
    ui: { view: 'creditor', round: 0, helper: {} },
  });
  let state = blankState();
  let example = null;

  const int = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[,，\s円]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))); return isFinite(n) ? Math.floor(n) : null; };
  const int0 = (v) => int(v) || 0;

  // 状態 → エンジンの入力
  function toInput(s) {
    const meta = Object.assign({}, s.meta, { startAt: s.meta.startDate ? `${s.meta.startDate}${s.meta.startTime ? 'T' + s.meta.startTime : ''}` : '' });
    meta.banPeriods = (s.meta.banPeriods || []).filter((b) => b.from && b.to).map((b) => ({ from: b.from, to: b.to }));
    if (!meta.banPeriods.length) delete meta.banPeriods;
    const creditors = s.creditors.map((c) => ({ id: c.id, name: c.name, zip: c.zip, address: c.address, acceptSmall: !!c.acceptSmall }));
    const filings = s.filings.map((f) => ({
      no: int(f.no) == null ? f.no : int(f.no), creditorId: f.creditorId, filedOn: f.filedOn,
      branches: f.branches.map((b) => {
        const o = { branch: b.branch, type: b.type, filed: int0(b.filed), nature: b.nature || 'B', condition: b.condition || 'none', titled: !!b.titled, note: b.note };
        const rv = {};
        if (int(b.admitted) != null) rv.admitted = int(b.admitted);
        if (b.natureAdmitted) rv.natureAdmitted = b.natureAdmitted;
        if (b.secured && int(b.shortfallAdmitted) != null) rv.shortfallAdmitted = int(b.shortfallAdmitted);
        if (Object.keys(rv).length) o.review = rv;
        if (int(b.objection) != null && int(b.objection) > 0) o.objections = [{ by: b.objectionBy || '届出破産債権者', amount: int(b.objection), withdrawnOn: b.objectionWithdrawnOn || undefined }];
        if (b.secured) o.secured = { asset: b.asset, plannedShortfall: int(b.plannedShortfall), rootMortgage: !!b.rootMortgage, maxAmount: int(b.maxAmount) };
        if (b.publicClaim) o.publicClaim = { dueDate: b.dueDate, appeal: !!b.appeal, appealEndedOn: b.appealEndedOn || undefined };
        if (b.detStatus) o.determination = { status: b.detStatus, amount: int(b.detAmount), decidedOn: b.detDate || undefined };
        if (int(b.remaining) != null) o.remaining = int(b.remaining);
        if (b.subGroup) o.subrogation = { group: b.subGroup, role: b.subRole || 'original' };
        if (b.debtorObjection) o.debtorObjection = true;
        return o;
      }),
      events: f.events.filter((e) => e.type).map((e) => {
        const o = { type: e.type, branch: e.branch, on: e.on };
        if (int(e.amount) != null) o.amount = int(e.amount);
        if (e.type === 'transfer') { o.to = e.to; if (e.partialPayment) o.partialPayment = true; }
        if (e.type === 'typeChange') o.to = e.newType;
        if (e.type === 'setoff') o.by = e.by || 'creditor';
        if (e.type === 'reviewChange') o.review = { admitted: int(e.amount) };
        return o;
      }),
    }));
    const estateClaims = s.estateClaims.map((e) => ({ id: e.id, payee: e.payee, label: e.label, tier: e.tier, amount: int0(e.amount), paid: int0(e.paid), knownOn: e.knownOn || undefined, secured: !!e.secured, subrogation: e.subGroup ? { group: e.subGroup, role: e.subRole || 'original' } : null }));
    const lf = s.ledgerFund;
    const ledgerFund = { receipts: lf.receipts.map((x) => ({ label: x.label, amount: int0(x.amount) })), expenses: lf.expenses.map((x) => ({ label: x.label, amount: int0(x.amount) })), reserve: { fixed: int0(lf.reserveFixed), perCreditor: int0(lf.reservePer) } };
    const rounds = s.rounds.map((r) => {
      const o = { kind: r.kind, simpleType: r.kind === 'simple' ? r.simpleType : undefined, basis: r.kind === 'settlement' ? r.basis || 'art78' : undefined, upTo: r.kind === 'settlement' && r.upTo ? r.upTo : undefined, date: r.date || undefined, permittedOn: r.permittedOn || undefined, publishedOn: r.publishedOn || undefined, arrivalReportedOn: r.arrivalReportedOn || undefined };
      if (int(r.fund) != null) o.fund = int(r.fund);
      const dec = {};
      for (const [k, d] of Object.entries(r.decisions || {})) {
        const x = {};
        for (const f of ['provenPending', 'conditionMet', 'resolutoryMet', 'security', 'disposalStarted', 'refuse', 'decline']) if (d[f]) x[f] = true;
        for (const f of ['shortfallProven', 'unsecuredProven', 'shortfallShown']) if (int(d[f]) != null) x[f] = int(d[f]);
        if (Object.keys(x).length) dec[k] = x;
      }
      o.decisions = dec;
      o.priorPayments = (r.priorPayments || []).filter((p) => p.branchRef && int(p.amount)).map((p) => ({ branchRef: p.branchRef, kind: p.kind || 'art101', amount: int(p.amount) }));
      if (r.kind === 'consent') { o.overrides = {}; for (const [k, v] of Object.entries(r.overrides || {})) if (int(v) != null) o.overrides[k] = int(v); }
      return o;
    });
    const settings = Object.assign({}, s.settings, { rateDigits: int(s.settings.rateDigits) == null ? 4 : int(s.settings.rateDigits), smallThreshold: int(s.settings.smallThreshold) || 1000, estateFeeDeduct: int0(s.settings.estateFeeDeduct) });
    return { meta, creditors, filings, estateClaims, ledgerFund, rounds, settings, estatePay: { available: int0(s.estatePay.available) } };
  }

  // 設例・保存ファイル（エンジンの入力の形）→ 状態
  function fromInput(inp) {
    const s = blankState();
    const m = inp.meta || {};
    s.meta = Object.assign(s.meta, m);
    s.meta.banPeriods = (m.banPeriods || []).map((b) => ({ from: b.from || '', to: b.to || '' }));
    if (m.startAt) { s.meta.startDate = m.startAt.slice(0, 10); s.meta.startTime = m.startAt.slice(11, 16); }
    s.creditors = (inp.creditors || []).map((c) => Object.assign(blankCreditor(), c, { acceptSmall: c.acceptSmall !== false }));
    const str = (v) => (v == null ? '' : String(v));
    s.filings = (inp.filings || []).map((f) => ({
      no: str(f.no), creditorId: f.creditorId, filedOn: f.filedOn || '',
      branches: (f.branches || []).map((b) => Object.assign(blankBranch(b.branch), {
        branch: str(b.branch), type: b.type || '', filed: str(b.filed), nature: b.nature || 'B', condition: b.condition || 'none', titled: !!b.titled, note: b.note || '',
        admitted: str((b.review || {}).admitted), natureAdmitted: (b.review || {}).natureAdmitted || '', shortfallAdmitted: str((b.review || {}).shortfallAdmitted),
        objection: str(((b.objections || [])[0] || {}).amount), objectionBy: ((b.objections || [])[0] || {}).by || '', objectionWithdrawnOn: ((b.objections || [])[0] || {}).withdrawnOn || '',
        secured: !!b.secured, asset: (b.secured || {}).asset || '', plannedShortfall: str((b.secured || {}).plannedShortfall), rootMortgage: !!(b.secured || {}).rootMortgage, maxAmount: str((b.secured || {}).maxAmount),
        publicClaim: !!b.publicClaim, dueDate: (b.publicClaim || {}).dueDate || '', appeal: !!(b.publicClaim || {}).appeal, appealEndedOn: (b.publicClaim || {}).appealEndedOn || '',
        detStatus: (b.determination || {}).status || '', detAmount: str((b.determination || {}).amount), detDate: (b.determination || {}).decidedOn || '',
        remaining: str(b.remaining), subGroup: (b.subrogation || {}).group || '', subRole: (b.subrogation || {}).role || '', debtorObjection: !!b.debtorObjection,
      })),
      events: (f.events || []).map((e) => Object.assign(blankEvent(), { type: e.type, branch: str(e.branch), on: e.on || '', amount: str(e.type === 'reviewChange' ? (e.review || {}).admitted : e.amount), to: e.type === 'transfer' ? e.to || '' : '', newType: e.type === 'typeChange' ? e.to || '' : '', partialPayment: !!e.partialPayment, by: e.by || 'creditor' })),
    }));
    s.estateClaims = (inp.estateClaims || []).map((e) => Object.assign(blankEstate(), { id: e.id || newId('e'), payee: e.payee || '', label: e.label || '', tier: e.tier || 'general', amount: str(e.amount), paid: str(e.paid), knownOn: e.knownOn || '', secured: !!e.secured, subGroup: (e.subrogation || {}).group || '', subRole: (e.subrogation || {}).role || '' }));
    const lf = inp.ledgerFund || {};
    s.ledgerFund = { receipts: (lf.receipts || []).map((x) => ({ label: x.label, amount: str(x.amount) })), expenses: (lf.expenses || []).map((x) => ({ label: x.label, amount: str(x.amount) })), reserveFixed: str((lf.reserve || {}).fixed), reservePer: str((lf.reserve || {}).perCreditor) };
    s.rounds = (inp.rounds && inp.rounds.length ? inp.rounds : [{ kind: 'simple', simpleType: 'small' }]).map((r) => Object.assign(blankRound(r.kind), {
      kind: r.kind, simpleType: r.simpleType || 'small', basis: r.basis || 'art78', upTo: r.upTo || '', date: r.date || '', permittedOn: r.permittedOn || '', publishedOn: r.publishedOn || '', arrivalReportedOn: r.arrivalReportedOn || '', fund: str(r.fund),
      decisions: JSON.parse(JSON.stringify(r.decisions || {}), (k, v) => (typeof v === 'number' ? String(v) : v)),
      priorPayments: (r.priorPayments || []).map((p) => ({ branchRef: p.branchRef, kind: p.kind, amount: str(p.amount) })),
      overrides: Object.fromEntries(Object.entries(r.overrides || {}).map(([k, v]) => [k, str(v)])),
    }));
    s.estatePay = { available: str((inp.estatePay || {}).available) };
    s.settings = Object.assign({}, HB.DEFAULT_SETTINGS, inp.settings || {});
    s.ui = Object.assign(s.ui, inp.ui || {});
    if (inp.ui == null) s.ui.view = s.rounds.length && (inp.rounds || []).length ? 'round' : inp.estatePay ? 'estate' : 'creditor';
    s.ui.round = Math.max(0, s.rounds.length - 1);
    return s;
  }

  function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state); }
  function setPath(path, v) {
    const ks = path.split('.');
    const last = ks.pop();
    let o = state;
    for (const k of ks) { if (o[k] == null) o[k] = {}; o = o[k]; }
    o[last] = v;
  }

  // ---------------------------------------------------------------
  // 入力欄の部品
  // ---------------------------------------------------------------
  const val = (p) => { const v = getPath(p); return v == null ? '' : v; };
  const inp = (p, label, cls = '', type = 'text', extra = '') =>
    `<label class="field ${cls}"><span class="label">${label}</span><input class="in${type === 'num' ? ' num' : ''}" ${type === 'num' ? 'inputmode="numeric"' : `type="${type}"`} data-bind="${p}" value="${esc(val(p))}" ${extra}></label>`;
  const date = (p, label, cls = '') => inp(p, label, cls, 'date');
  const num = (p, label, cls = '') => inp(p, label, cls, 'num');
  const chk = (p, label, rerender = false) => `<label class="chk"><input type="checkbox" data-bind="${p}" ${getPath(p) ? 'checked' : ''} ${rerender ? 'data-rerender="1"' : ''}> ${label}</label>`;
  const sel = (p, label, opts, rerender = false, cls = '') =>
    `<label class="field ${cls}"><span class="label">${label}</span><select class="in" data-bind="${p}" ${rerender ? 'data-rerender="1"' : ''}>${
      opts.map(([v, t]) => `<option value="${esc(v)}" ${String(val(p)) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const hint = (t) => `<p class="hint span-all">${t}</p>`;
  const btn = (act, label, data = '', cls = 'small') => `<button class="btn ${cls}" data-act="${act}" ${data}>${label}</button>`;

  const NATURE_OPTS = [['A:tax', 'Ａ－ａ 優先（租税）'], ['A:pub', 'Ａ－ｂ 優先（公課）'], ['A:gpp1', 'Ａ－ｃ(1) 優先（共益の費用）'], ['A:gpp2', 'Ａ－ｃ(2) 優先（雇用関係）'], ['A:gpp3', 'Ａ－ｃ(3) 優先（子の監護の費用）'], ['A:gpp4', 'Ａ－ｃ(4) 優先（葬式の費用）'], ['A:gpp5', 'Ａ－ｃ(5) 優先（日用品の供給）'], ['B', 'Ｂ 一般'], ['C', 'Ｃ 劣後的'], ['D', 'Ｄ 約定劣後']];
  const COND_OPTS = [['none', 'なし'], ['suspensive', '停止条件付'], ['future', '将来の請求権'], ['resolutory', '解除条件付']];
  const DET_OPTS = [['', '（異議等なし・未定）'], ['assessmentPending', '査定申立て係属'], ['assessed', '査定決定確定'], ['suitPending', '査定異議訴訟係属'], ['judged', '判決確定'], ['resumedPending', '受継訴訟係属'], ['titledSuitPending', '有名義債権の異議主張訴訟係属']];
  const EVENT_OPTS = [['withdraw', '取下げ'], ['setoff', '相殺による消滅'], ['transfer', '名義変更'], ['reviewChange', '認否の変更（認める額）'], ['objectionWithdraw', '異議の撤回'], ['typeChange', '債権の種類の変更']];
  const TIER_OPTS = [['fee', '破産管財人の報酬'], ['deposit', '予納金相当額（債権者申立て・第三者予納）'], ['admin', '法148条1項1号・2号（その他）'], ['general', 'その他の財団債権（租税・労働債権等）']];
  const KIND_OPTS = [['simple', '簡易配当'], ['final', '最後配当'], ['consent', '同意配当'], ['interim', '中間配当'], ['additional', '追加配当'], ['settlement', '簡易分配（和解契約方式・101条）']];
  const creditorOpts = () => [['', '（選ぶ）'], ...state.creditors.map((c, i) => [c.id, c.name || `債権者${i + 1}`])];

  // ---------------------------------------------------------------
  // フォーム
  // ---------------------------------------------------------------
  function renderForm() {
    const h = [];
    if (tplOpen) h.push(renderTemplates());
    if (example) h.push(`<div class="card ex-banner">設例「<b>${esc(example.title)}</b>」を読み込んでいます。<p>${esc(example.note || '')}</p><p class="sub">論点整理：${rontenLinks(example)}　${procLink(example, 'この設例の計算の過程を見る')}</p></div>`);
    h.push(card('事件', renderMeta(), 'meta'));
    h.push(card(`債権者（${state.creditors.length}）`, renderCreditors(), 'creditors'));
    h.push(card(`届出と債権調査（${state.filings.length}件）`, renderFilings(), 'filings'));
    h.push(card(`財団債権（${state.estateClaims.length}）`, renderEstate(), 'estate'));
    h.push(card('収支（配当をすることができる金額）', renderFund(), 'fund'));
    h.push(card(`配当の回（${state.rounds.length}）`, renderRounds(), 'rounds'));
    h.push(card('区分の補助計算・機構の立替払', renderHelpers(), 'helpers', false));
    h.push(card('設定', renderSettings(), 'settings', false));
    $('#form').innerHTML = h.join('');
  }
  const openCards = new Set(['meta', 'creditors', 'filings', 'estate', 'fund', 'rounds']);
  const card = (title, body, id, defOpen = true) => {
    void defOpen;
    return `<details class="card" data-card="${id}" ${openCards.has(id) ? 'open' : ''}><summary><h2>${esc(title)}</h2></summary>${body}</details>`;
  };

  // テンプレート・設例の欄（最初は開いておく。JSON には保存しない）
  let tplOpen = true;
  let exListOpen = false; // 「設例から選ぶ」を開いているか
  const exGroupsOpen = new Set(); // 開いている分類
  function renderTemplates() {
    const groups = HB.EXAMPLE_GROUPS.map(([g, ids], gi) => {
      const list = ids.map((id) => HB.EXAMPLES.find((x) => x.id === id)).filter(Boolean);
      const open = exGroupsOpen.has(gi);
      return `<details class="ex-group" data-exgroup="${gi}" ${open ? 'open' : ''}><summary>${esc(g)}（${list.length}件）</summary><ul class="ex-list">${list.map((e) => `<li><button class="link" data-act="loadExample" data-id="${e.id}">${esc(e.title)}</button>　${procLink(e)}<div class="sub">${esc(e.note || '')}</div><div class="sub">論点整理：${rontenLinks(e)}</div></li>`).join('')}</ul></details>`;
    }).join('');
    return `<section class="card tpl"><div class="row between"><h2>テンプレート・設例</h2>${btn('closeTpl', '閉じる', '', 'small')}</div>
      <p class="hint">空の事件の入力欄を用意します（今の入力は消えます。続きをするときは先に JSON に保存してください）。</p>
      <div class="tpl-list">${btn('tplBlank', '空の事件（簡易配当）', '', 'small')}${btn('tplInterim', '空の事件（中間配当→最後配当）', '', 'small')}${btn('tplEstate', '空の事件（財団不足・按分弁済）', '', 'small')}</div>
      <details class="ex-pick" ${exListOpen ? 'open' : ''}><summary>設例から選ぶ（${HB.EXAMPLES.length}件。テストで結果を確かめている架空の事件。複数の論点にわたる設例は、関係する分類のそれぞれに重ねて載せている）</summary>
      <p class="hint">各設例の計算の順序・考え方と結果は「<a href="${DOC_BASE}${encodeURIComponent('設例の計算過程.md')}" target="_blank" rel="noopener noreferrer">設例の計算過程</a>」にまとめています。各設例の「計算の過程」から、その設例の説明に飛べます。期待値は手計算で、1円単位まで照合しています。</p>
      ${groups}</details></section>`;
  }
  const DOC_BASE = 'https://github.com/Ordinarylawyer/hasan-haitou/blob/main/docs/';
  const RONTEN_ANCHOR = { 1: '第1-アプリの対象と書面', 2: '第2-財団債権か破産債権か', 3: '第3-破産債権の順位', 4: '第4-債権調査と確定債権管理', 5: '第5-配当の計算最後配当簡易配当', 6: '第6-中間配当追加配当同意配当簡易分配', 7: '第7-財団債権の弁済と按分弁済' };
  const procLink = (e, text) => `<a class="ex-proc" href="${DOC_BASE}${encodeURIComponent('設例の計算過程.md')}#${e.id}" target="_blank" rel="noopener noreferrer">${esc(text || '計算の過程')}</a>`;
  const rontenLinks = (e) => (e.ronten || []).map((r) => `<a href="${DOC_BASE}${encodeURIComponent('論点整理.md')}#${encodeURIComponent(RONTEN_ANCHOR[r.split('-')[0]] || '')}" target="_blank" rel="noopener noreferrer">${esc(r)}</a>`).join('、');

  function renderMeta() {
    const m = 'meta';
    return `<div class="grid">${inp(`${m}.caseNo`, '事件番号（例：令和8年（フ）第100号）', 'wide2')}${inp(`${m}.court`, '裁判所')}${inp(`${m}.debtor`, '破産者')}
      ${sel(`${m}.debtorType`, '破産者の種類', [['corp', '法人'], ['individual', '個人']])}${inp(`${m}.trustee`, '破産管財人')}
      ${date(`${m}.startDate`, '破産手続開始の日')}${inp(`${m}.startTime`, '開始の時刻', '', 'time')}
      ${sel(`${m}.petitioner`, '申立て', [['self', '自己申立て'], ['creditor', '債権者申立て'], ['other', 'その他']])}${date(`${m}.docDate`, '破産債権者表の作成日')}</div>
      ${state.meta.startDate ? `<p class="hint">開始前3か月間の給料の境目：${esc(HB.wareki(HB.wageBoundary(state.meta.startDate)))}以後の労働の対価が財団債権（法149条1項）</p>` : ''}
      <div class="sub-card"><b>包括的禁止命令（法25条1項）</b><p class="hint">申立て後、開始決定までの間に包括的禁止命令が発せられ、国税滞納処分ができなかった期間を入れます。租税等が財団債権となる「納期限から1年」の計算では、この期間を除きます（法148条1項3号括弧書）。</p>
        ${(state.meta.banPeriods || []).map((b, i) => `<div class="row">${date(`${m}.banPeriods.${i}.from`, '発令の日')}${date(`${m}.banPeriods.${i}.to`, '禁止の最後の日（開始決定があればその前日）')}${btn('delBan', '削除', `data-i="${i}"`, 'small danger')}</div>`).join('')}
        <div class="row">${btn('addBan', '期間を追加', '', 'small')}</div></div>`;
  }
  const banPeriods = () => (state.meta.banPeriods || []).filter((b) => b.from && b.to);

  function renderCreditors() {
    const rows = state.creditors.map((c, i) => `<tr><td class="c">${i + 1}</td><td><input class="in" data-bind="creditors.${i}.name" value="${esc(c.name)}"></td><td><input class="in" data-bind="creditors.${i}.zip" value="${esc(c.zip)}"></td><td><input class="in" data-bind="creditors.${i}.address" value="${esc(c.address)}"></td><td class="c"><input type="checkbox" data-bind="creditors.${i}.acceptSmall" ${c.acceptSmall ? 'checked' : ''}></td><td><input class="in" data-bind="creditors.${i}.bank" value="${esc(c.bank)}" placeholder="JSON にだけ保存"></td><td>${btn('delCreditor', '削除', `data-i="${i}"`, 'small danger')}</td></tr>`).join('');
    return `<table class="mini form"><thead><tr><th></th><th>名称</th><th>〒</th><th>住所</th><th title="1000円未満でも配当金を受領する意思（法111条1項4号）">1000円未満受領</th><th>振込先</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row">${btn('addCreditor', '債権者を追加')}</div>`;
  }

  function renderFilings() {
    const h = [];
    state.filings.forEach((f, fi) => {
      const p = `filings.${fi}`;
      h.push(`<div class="sub-card claim"><div class="row between"><b>届出番号 ${esc(f.no)}　${esc((state.creditors.find((c) => c.id === f.creditorId) || {}).name || '')}</b>${btn('delFiling', '届出を削除', `data-i="${fi}"`, 'small danger')}</div>
        <div class="grid">${inp(`${p}.no`, '届出番号', 'narrow', 'text', 'data-rerender="1"')}${sel(`${p}.creditorId`, '届出債権者', creditorOpts(), true)}${date(`${p}.filedOn`, '届出日')}</div>`);
      f.branches.forEach((b, bi) => h.push(renderBranch(`${p}.branches.${bi}`, b, fi, bi)));
      h.push(`<div class="row">${btn('addBranch', '枝番を追加', `data-i="${fi}"`)}</div>`);
      h.push(`<details ${f.events.length ? 'open' : ''}><summary>届出後の出来事（取下げ・相殺・名義変更・認否の変更・異議の撤回）${f.events.length ? `（${f.events.length}）` : ''}</summary>
        <table class="mini form"><thead><tr><th>種類</th><th>枝番</th><th>日付</th><th>額（全部なら空欄）</th><th>名義変更先・変更後の種類・相殺した者</th><th></th></tr></thead><tbody>${f.events.map((e, ei) => {
          const q = `${p}.events.${ei}`;
          const target = e.type === 'transfer'
            ? `<select class="in" data-bind="${q}.to">${creditorOpts().map(([v, t]) => `<option value="${esc(v)}" ${e.to === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><label class="chk"><input type="checkbox" data-bind="${q}.partialPayment" ${e.partialPayment ? 'checked' : ''}> 一部弁済による</label>`
            : e.type === 'typeChange' ? `<input class="in" data-bind="${q}.newType" value="${esc(e.newType)}">`
            : e.type === 'setoff' ? `<select class="in" data-bind="${q}.by"><option value="creditor" ${e.by !== 'trustee' ? 'selected' : ''}>破産債権者の相殺（法67条1項）</option><option value="trustee" ${e.by === 'trustee' ? 'selected' : ''}>破産管財人の相殺（法102条）</option></select>` : '';
          return `<tr><td><select class="in" data-bind="${q}.type" data-rerender="1">${EVENT_OPTS.map(([v, t]) => `<option value="${v}" ${e.type === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
            <td><input class="in" data-bind="${q}.branch" value="${esc(e.branch)}" size="3"></td><td><input class="in" type="date" data-bind="${q}.on" value="${esc(e.on)}"></td>
            <td>${e.type === 'objectionWithdraw' ? '' : `<input class="in num" inputmode="numeric" data-bind="${q}.amount" value="${esc(e.amount)}">`}</td><td>${target}</td><td>${btn('delEvent', '削除', `data-i="${fi}" data-j="${ei}"`, 'small danger')}</td></tr>`;
        }).join('')}</tbody></table><div class="row">${btn('addEvent', '出来事を追加', `data-i="${fi}"`)}</div></details></div>`);
    });
    h.push(`<div class="row">${btn('addFiling', '届出を追加', '', 'small primary')}</div>`);
    h.push(hint('認める額を空欄にすると届出額を認めたものとして扱います（法117条4項）。届出破産債権者の異議の額は確定を妨げます。異議等のある債権の行方（査定・訴訟）を入れると、確定した額が破産債権者表・配当表に反映されます。'));
    return h.join('');
  }

  function renderBranch(p, b, fi, bi) {
    const more = b.secured || b.publicClaim || b.condition !== 'none' || b.detStatus || b.remaining || b.subGroup || b.titled || b.debtorObjection || b.note || b.objectionBy;
    return `<div class="branch"><div class="branch-main">
      ${inp(`${p}.branch`, '枝番', 'narrow')}${inp(`${p}.type`, '種類', 'wide')}${num(`${p}.filed`, '届出額')}${sel(`${p}.nature`, '届出の性質', NATURE_OPTS)}
      ${num(`${p}.admitted`, '認める額（空欄＝全額）')}${sel(`${p}.natureAdmitted`, '性質の認否', [['', '（届出のとおり）'], ...NATURE_OPTS])}${num(`${p}.objection`, '他の債権者の異議の額')}
      <span class="branch-del">${btn('delBranch', '×', `data-i="${fi}" data-j="${bi}" title="枝番を削除"`, 'small danger')}</span></div>
      <details ${more ? 'open' : ''}><summary>別除権・条件・租税等・確定手続・一部代位など</summary><div class="grid">
        ${chk(`${p}.secured`, '別除権・準別除権付', true)}${chk(`${p}.publicClaim`, '租税等・罰金等（調査・確定の対象外）', true)}${chk(`${p}.titled`, '有名義')}${chk(`${p}.debtorObjection`, '破産者の異議')}
        ${b.secured ? `${inp(`${p}.asset`, '別除権の目的財産')}${num(`${p}.plannedShortfall`, '予定不足額')}${num(`${p}.shortfallAdmitted`, '予定不足額の認否（認める額）')}${chk(`${p}.rootMortgage`, '根抵当権', true)}${b.rootMortgage ? num(`${p}.maxAmount`, '極度額') : ''}` : ''}
        ${b.publicClaim ? `${date(`${p}.dueDate`, '納期限')}${chk(`${p}.appeal`, '審査請求・訴訟等による不服申立て', true)}${b.appeal ? date(`${p}.appealEndedOn`, '不服申立ての手続の終了日') : ''}${b.dueDate && state.meta.startDate ? `<p class="hint span-all">${esc(HB.classifyTax({ dueDate: b.dueDate, startAt: state.meta.startDate, banPeriods: banPeriods() }).reason)}</p>` : ''}` : ''}
        ${sel(`${p}.condition`, '条件', COND_OPTS)}${inp(`${p}.objectionBy`, '異議を述べた債権者')}${date(`${p}.objectionWithdrawnOn`, '異議の撤回日')}
        ${sel(`${p}.detStatus`, '異議等のある債権の確定手続', DET_OPTS, true)}${b.detStatus === 'assessed' || b.detStatus === 'judged' ? `${num(`${p}.detAmount`, '確定した額（異議等のあった部分のうち）')}${date(`${p}.detDate`, '確定日')}` : ''}
        ${num(`${p}.remaining`, '実体法上の残債権額（注記用）')}${inp(`${p}.subGroup`, '一部代位のまとまり（同じ名前を付ける）')}${sel(`${p}.subRole`, '一部代位の立場', [['', '（なし）'], ['original', '原債権者'], ['subrogee', '代位者']])}
        ${inp(`${p}.note`, '備考', 'wide2')}</div></details></div>`;
  }

  function renderEstate() {
    const rows = state.estateClaims.map((e, i) => `<tr><td><input class="in" data-bind="estateClaims.${i}.payee" value="${esc(e.payee)}"></td><td><input class="in" data-bind="estateClaims.${i}.label" value="${esc(e.label)}"></td>
      <td><select class="in" data-bind="estateClaims.${i}.tier">${TIER_OPTS.map(([v, t]) => `<option value="${v}" ${e.tier === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><input class="in num" inputmode="numeric" data-bind="estateClaims.${i}.amount" value="${esc(e.amount)}"></td><td><input class="in num" inputmode="numeric" data-bind="estateClaims.${i}.paid" value="${esc(e.paid)}"></td>
      <td><input class="in" type="date" data-bind="estateClaims.${i}.knownOn" value="${esc(e.knownOn)}"></td><td class="c"><input type="checkbox" data-bind="estateClaims.${i}.secured" ${e.secured ? 'checked' : ''}></td>
      <td><input class="in" data-bind="estateClaims.${i}.subGroup" value="${esc(e.subGroup)}" size="6"><select class="in" data-bind="estateClaims.${i}.subRole"><option value="">－</option><option value="original" ${e.subRole === 'original' ? 'selected' : ''}>原債権者</option><option value="subrogee" ${e.subRole === 'subrogee' ? 'selected' : ''}>代位者</option></select></td>
      <td>${btn('delEstate', '削除', `data-i="${i}"`, 'small danger')}</td></tr>`).join('');
    return `<table class="mini form"><thead><tr><th>財団債権者</th><th>内容</th><th>順位（法152条）</th><th>額</th><th>弁済済み</th><th>知れた日</th><th title="財団債権を被担保債権とする担保権（法152条1項ただし書）">担保権</th><th>一部代位</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row">${btn('addEstate', '財団債権を追加')}</div>${hint('未払額（額−弁済済み）は配当可能額の計算で控除します。知れた日が配当の基準時（法203条）より後のものは控除せず警告します。順位は財団不足の按分弁済で使います。')}${state.meta.petitioner === 'creditor' && !state.estateClaims.some((e) => e.tier === 'deposit') ? `<p class="hint warn">債権者申立ての事件です。申立債権者が納めた予納金の償還請求権は財団債権（法148条1項1号）です。未償還なら、順位を「予納金相当額」として入れてください（申立手数料・郵券等の申立ての費用も同号の財団債権です）。</p>` : ''}`;
  }

  function renderFund() {
    const lf = state.ledgerFund;
    const list = (k, title) => `<table class="mini form"><thead><tr><th>${title}</th><th>額</th><th></th></tr></thead><tbody>${lf[k].map((x, i) => `<tr><td><input class="in" data-bind="ledgerFund.${k}.${i}.label" value="${esc(x.label)}"></td><td><input class="in num" inputmode="numeric" data-bind="ledgerFund.${k}.${i}.amount" value="${esc(x.amount)}"></td><td>${btn('delFundRow', '削除', `data-k="${k}" data-i="${i}"`, 'small danger')}</td></tr>`).join('')}</tbody></table><div class="row">${btn('addFundRow', '行を追加', `data-k="${k}"`)}</div>`;
    return `${list('receipts', '収入')}${list('expenses', '支出（弁済済みの財団債権を含む）')}
      <div class="grid">${num('ledgerFund.reserveFixed', '配当・終結の費用（定額）')}${num('ledgerFund.reservePer', '債権者1人当たりの費用（振込手数料等）')}</div>
      ${hint('配当可能額＝収入−支出−未払の財団債権−配当・終結の費用。配当の回で「配当をすることができる金額」を直接入れたときは、そちらを使います。')}`;
  }

  function renderRounds() {
    const h = [];
    state.rounds.forEach((r, ri) => {
      const p = `rounds.${ri}`;
      h.push(`<div class="sub-card"><div class="row between"><b>第${ri + 1}回　${esc(HB.ROUND_LABEL[r.kind])}</b><span>${btn('viewRound', '配当表を見る', `data-i="${ri}"`)} ${btn('delRound', '削除', `data-i="${ri}"`, 'small danger')}</span></div>
        <div class="grid">${sel(`${p}.kind`, '種類', KIND_OPTS, true)}${r.kind === 'simple' ? sel(`${p}.simpleType`, '簡易配当の類型', Object.entries(HB.SIMPLE_TYPE_LABEL)) : ''}
        ${r.kind === 'settlement' ? `${sel(`${p}.basis`, '根拠', Object.entries(HB.SETTLEMENT_BASIS_LABEL))}${sel(`${p}.upTo`, '対象とする順位', [['', '一般の破産債権まで（すべて）'], ...HB.layerOrder(state.settings).filter((k) => k.startsWith('A:')).map((k) => [k, `${HB.layerLabel(k)}まで`])])}` : ''}
        ${date(`${p}.date`, '配当表の作成日')}${date(`${p}.permittedOn`, '許可の日')}${r.kind === 'final' || r.kind === 'interim' ? date(`${p}.publishedOn`, '官報掲載日（公告の場合）') : ''}
        ${!['consent', 'additional', 'settlement'].includes(r.kind) ? date(`${p}.arrivalReportedOn`, '通知の到達に係る届出日') : ''}${num(`${p}.fund`, '配当をすることができる金額（空欄＝収支から計算）')}</div>
        ${renderDecisions(r, ri)}${renderPriorPayments(r, ri)}${r.kind === 'consent' ? renderOverrides(r, ri) : ''}</div>`);
    });
    h.push(`<div class="row">${KIND_OPTS.map(([k, t]) => btn('addRound', `${t}を追加`, `data-k="${k}"`)).join(' ')}</div>`);
    h.push(hint('回は上から順に計算します（前の回の配当額・寄託額・1000円未満の扱いを次の回に引き継ぎます）。中間配当の後に簡易配当はできません（法207条）。'));
    return h.join('');
  }

  // 除斥期間内の事実（論点 5-3〜5-6・6-3）
  function renderDecisions(r, ri) {
    let L;
    try { L = HB.ledger(toInput(state), r.date || undefined); } catch (e) { return `<p class="err">${esc(e.message)}</p>`; }
    const interim = r.kind === 'interim';
    const settle = r.kind === 'settlement';
    const rows = L.rows.filter((b) => settle || b.disputed > 0 || b.secured || b.condition !== 'none');
    if (!rows.length || r.kind === 'additional') return '';
    const p = `rounds.${ri}.decisions`;
    const c = (k, f, label) => `<label class="chk"><input type="checkbox" data-bind="${p}.${k}.${f}" ${((r.decisions || {})[k] || {})[f] ? 'checked' : ''}> ${label}</label>`;
    const n = (k, f, label) => `<label class="field narrow2"><span class="label">${label}</span><input class="in num" inputmode="numeric" data-bind="${p}.${k}.${f}" value="${esc(((r.decisions || {})[k] || {})[f] || '')}"></label>`;
    return `<details open><summary>${settle ? '簡易分配の対象（和解の諾否・別除権の不足額）' : '除斥期間内の証明等'}（${rows.length}）</summary><table class="mini form"><thead><tr><th>枝番</th><th>債権者</th><th>状態</th><th>証明等</th></tr></thead><tbody>${rows.map((b) => {
      const k = b.key;
      const cells = [];
      if (settle) {
        cells.push(c(k, 'decline', '和解に応じない'));
        if (b.secured) cells.push(n(k, 'shortfallProven', '合意した不足額'));
        if (b.condition === 'suspensive' || b.condition === 'future') cells.push(c(k, 'conditionMet', '行使できるに至った'));
        return `<tr><td>${esc(k)}</td><td>${esc(b.creditorName)}</td><td>${esc(HB.layerLabel(b.layer))}</td><td>${cells.join(' ')}</td></tr>`;
      }
      if (b.disputed > 0) cells.push(c(k, 'provenPending', `確定手続の係属を証明（異議等${yen(b.disputed)}円）`));
      if (b.secured) cells.push(interim ? `${c(k, 'disposalStarted', '処分着手を証明')}${n(k, 'shortfallShown', '疎明した不足額')}` : n(k, 'shortfallProven', '証明した不足額'), n(k, 'unsecuredProven', '担保されなくなった額'));
      if (b.condition === 'suspensive' || b.condition === 'future') cells.push(interim ? '<span class="sub">中間配当では寄託</span>' : c(k, 'conditionMet', '行使できるに至った'));
      if (b.condition === 'resolutory') cells.push(c(k, 'resolutoryMet', '解除条件が成就'), interim ? c(k, 'security', '担保を供した') : '');
      return `<tr><td>${esc(k)}</td><td>${esc(b.creditorName)}</td><td>${esc([b.disputed > 0 ? '異議等あり' : '', b.secured ? (b.secured.rootMortgage ? '根抵当権' : '別除権') : '', { suspensive: '停止条件付', future: '将来の請求権', resolutory: '解除条件付' }[b.condition] || ''].filter(Boolean).join('・'))}</td><td>${cells.join(' ')}</td></tr>`;
    }).join('')}</tbody></table></details>`;
  }

  function renderPriorPayments(r, ri) {
    const p = `rounds.${ri}.priorPayments`;
    return `<details ${r.priorPayments.length ? 'open' : ''}><summary>101条の弁済・109条の弁済（${r.priorPayments.length}）</summary><table class="mini form"><thead><tr><th>枝番（例 4-1）</th><th>種類</th><th>弁済額</th><th></th></tr></thead><tbody>${r.priorPayments.map((x, i) => `<tr><td><input class="in" data-bind="${p}.${i}.branchRef" value="${esc(x.branchRef)}"></td><td><select class="in" data-bind="${p}.${i}.kind"><option value="art101" ${x.kind !== 'art109' ? 'selected' : ''}>給料等の弁済許可（法101条）</option><option value="art109" ${x.kind === 'art109' ? 'selected' : ''}>外国の財産からの弁済（法109条）</option></select></td><td><input class="in num" inputmode="numeric" data-bind="${p}.${i}.amount" value="${esc(x.amount)}"></td><td>${btn('delPrior', '削除', `data-i="${ri}" data-j="${i}"`, 'small danger')}</td></tr>`).join('')}</tbody></table><div class="row">${btn('addPrior', '弁済を追加', `data-i="${ri}"`)}</div></details>`;
  }

  function renderOverrides(r, ri) {
    let res;
    try { res = HB.distribute(toInput(Object.assign({}, state, { rounds: state.rounds.map((x, i) => (i === ri ? Object.assign({}, x, { overrides: {} }) : x)) })), ri); } catch (e) { return ''; }
    return `<details open><summary>同意配当の配当額（空欄＝標準の計算）</summary><table class="mini form"><thead><tr><th>枝番</th><th>債権者</th><th>標準の計算</th><th>同意した配当額</th></tr></thead><tbody>${res.rows.filter((x) => x.participating > 0).map((x) => `<tr><td>${esc(x.key)}</td><td>${esc(x.creditor)}</td><td class="n">${yen(x.amount)}</td><td><input class="in num" inputmode="numeric" data-bind="rounds.${ri}.overrides.${x.key}" value="${esc((r.overrides || {})[x.key] || '')}"></td></tr>`).join('')}</tbody></table></details>`;
  }

  // 区分の補助計算・機構の立替払（エンジン仕様 第3・第9）
  function renderHelpers() {
    const hp = 'ui.helper';
    const H = state.ui.helper;
    const start = state.meta.startDate;
    const out = [];
    if (!start) out.push('<p class="hint warn">「事件」の破産手続開始の日を入れてください。</p>');
    // 租税
    let taxRes = '';
    if (start && H.taxDue) { const r = HB.classifyTax({ dueDate: H.taxDue, startAt: start, banPeriods: banPeriods() }); taxRes = `<p class="calc-out">${r.result === 'estate' ? '財団債権' : '優先的破産債権'}：${esc(r.reason)}</p>`; }
    out.push(`<h3>租税等の区分（法148条1項3号）</h3><div class="calc-line">${date(`${hp}.taxDue`, '納期限')}${taxRes}</div>`);
    // 退職手当
    let ret = '';
    if (int(H.retAmt) != null) { const r = HB.retireSplit({ amount: int(H.retAmt), last3mBeforeRetire: int0(H.ret3r), last3mBeforeStart: int0(H.ret3s) }); ret = `<p class="calc-out">財団債権 ${yen(r.estate)}円／優先的破産債権 ${yen(r.priority)}円</p>`; }
    out.push(`<h3>退職手当（法149条2項）</h3><div class="calc-line">${num(`${hp}.retAmt`, '退職手当の額')}${num(`${hp}.ret3r`, '退職前3か月の給料の総額')}${num(`${hp}.ret3s`, '開始前3か月の給料の総額')}${ret}</div>`);
    // 子の監護の費用
    let sup = '';
    if (start && H.supLines) {
      const inst = String(H.supLines).split(/\n/).map((l) => l.split(/[,，\s]+/)).filter((a) => a[0]).map(([due, amt, ch, mo]) => ({ due, amount: int0(amt), children: int(ch) || 1, months: int(mo) || 1 }));
      const r = HB.supportSplit({ installments: inst, startAt: start, includeAfter: state.settings.childSupportInstallmentsAfterStart });
      sup = `<p class="calc-out">優先的破産債権（Ａ－ｃ(3)）${yen(r.priority)}円／一般破産債権 ${yen(r.general)}円${r.afterStart ? `／開始後に支払期が来る分 ${yen(r.afterStart)}円（破産債権に含めない）` : ''}</p>`;
    }
    out.push(`<h3>子の監護の費用（民法306条3号・308条の2）</h3><label class="field"><span class="label">1行に「支払期,額,子の数,月数」（例：2026-04-30,100000,1,1）</span><textarea class="in" rows="3" data-bind="${hp}.supLines">${esc(H.supLines || '')}</textarea></label>${sup}`);
    // 中間利息
    let ni = '';
    if (start && int(H.niAmt) != null && H.niDue) { const r = HB.noInterestSplit({ amount: int(H.niAmt), due: H.niDue, startAt: start }); ni = r.error ? `<p class="err">${esc(r.error)}</p>` : `<p class="calc-out">一般 ${yen(r.general)}円／劣後的 ${yen(r.subordinated)}円（${r.years}年・年${r.rate}%）</p>`; }
    out.push(`<h3>期限付無利息債権（法99条1項2号）</h3><div class="calc-line">${num(`${hp}.niAmt`, '債権額')}${date(`${hp}.niDue`, '期限')}${ni}</div>`);
    // 機構
    let jl = '';
    if (int(H.jAdv) != null) {
      const wages = String(H.jWages || '').split(/\n/).map((l) => l.split(/[,，\s]+/)).filter((a) => a[0]).map(([label, due, est, pri]) => ({ label, due, estate: int0(est), priority: int0(pri) }));
      const r = HB.jlhs({ name: H.jName || '元従業員', retire: { estate: int0(H.jRetE), priority: int0(H.jRetP) }, wages, advance: int(H.jAdv) }, state.settings);
      const t = (arr) => arr.map((x) => `<tr><td>${esc(x.label)}</td><td>${x.class === 'estate' ? '財団債権' : x.class === 'priority' ? '優先的破産債権' : '－'}</td><td class="n">${yen(x.amount)}</td><td>${x.subrogation ? `一部代位（${x.subrogation.role === 'original' ? '原債権者' : '代位者'}・${esc(x.subrogation.group)}）` : ''}</td></tr>`).join('');
      jl = `<table class="mini"><thead><tr><th colspan="4">機構（代位者）</th></tr></thead><tbody>${t(r.agency)}</tbody><thead><tr><th colspan="4">元従業員</th></tr></thead><tbody>${t(r.worker)}</tbody></table><div class="row">${btn('jlhsApply', '財団債権・届出に書き込む')}</div>`;
    }
    out.push(`<h3>労働者健康安全機構の立替払の充当（論点 7-6）</h3><div class="calc-line">${inp(`${hp}.jName`, '元従業員の氏名')}${num(`${hp}.jRetE`, '退職手当（財団部分）')}${num(`${hp}.jRetP`, '退職手当（優先部分）')}${num(`${hp}.jAdv`, '立替額')}</div>
      <label class="field"><span class="label">給料：1行に「月,弁済期,財団部分,優先部分」（例：4月分,2026-04-25,300000,0）</span><textarea class="in" rows="3" data-bind="${hp}.jWages">${esc(H.jWages || '')}</textarea></label>${jl}`);
    return out.join('');
  }

  function renderSettings() {
    const s = 'settings';
    return `<div class="grid">${sel(`${s}.layout`, '配当表の様式', [['list', '一覧形式（破産管財実践マニュアル書式集の「破産債権者表」「配当表」の様式）'], ['sectioned', '区分形式（優先・一般・劣後・約定劣後ごとに順位順）']])}${num(`${s}.rateDigits`, '配当率の桁（百分率の小数点以下）')}
      ${sel(`${s}.remainder`, '端数', [['truncate', '切捨て（差額は配当しない）'], ['exhaust', '端数の大きい順に1円ずつ配って使い切る']])}
      ${chk(`${s}.acceptSmallDefault`, '新しい債権者の「1000円未満受領」の初期値をありにする')}
      ${sel(`${s}.jlhsRetireSplit`, '機構の立替払：退職手当の一部への充当', [['prorata', '財団部分と優先部分の比で按分'], ['priorityFirst', '優先的破産債権部分から']])}
      ${sel(`${s}.subrogationPriority`, '一部代位の配り分け', [['original', '原債権者優先（民法502条3項の考え方）'], ['prorata', '同列に按分']])}
      ${chk(`${s}.deemReceivedOnForfeit`, '追加配当で、前の回の1000円未満の額を受けたものとみなす')}
      ${chk(`${s}.childSupportInstallmentsAfterStart`, '開始後に支払期が来る子の監護の費用も破産債権に含める')}
      ${chk(`${s}.estateDepositTier`, '按分弁済で予納金相当額を第2順位にする')}${num(`${s}.estateFeeDeduct`, '按分弁済の事務費（振込手数料等）')}</div>
      ${hint('一覧形式の様式は、野村剛司ほか「破産管財実践マニュアル」書式集（<a href="https://www.kanzaimanual.com/format/" target="_blank" rel="noopener noreferrer">https://www.kanzaimanual.com/format/</a>）に掲げられている「破産債権者表」「配当表」によります。区分形式は配当表（配当の回）だけに使い、破産債権者表は一覧形式で出します。')}`;
  }

  // ---------------------------------------------------------------
  // 結果
  // ---------------------------------------------------------------
  let lastModel = null;
  let lastEstate = null;
  function renderResult() {
    const tabs = [['creditor', '破産債権者表'], ['round', '配当表'], ['estate', '財団債権の按分弁済']];
    $('#result-tabs').innerHTML = tabs.map(([k, t]) => `<button class="tab ${state.ui.view === k ? 'on' : ''}" data-act="view" data-v="${k}">${t}</button>`).join('');
    const out = $('#result');
    let input;
    try { input = toInput(state); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    if (!['creditor', 'round', 'estate'].includes(state.ui.view)) state.ui.view = 'creditor';
    const v = state.ui.view;
    const h = [];
    try {
      if (v === 'creditor') {
        const T = HB.creditorTable(input);
        lastModel = HB.tableModel(input, 'creditor', T);
        h.push(toolbar());
        if (T.warnings.length) h.push(warn(T.warnings));
        h.push(HB.renderSheet(lastModel));
      } else if (v === 'round') {
        if (!state.rounds.length) { out.innerHTML = '<p class="hint">「配当の回」を追加してください。</p>'; return; }
        const ri = Math.min(state.ui.round, state.rounds.length - 1);
        const res = HB.distribute(input, ri);
        lastModel = state.settings.layout === 'sectioned' ? HB.sectionedModel(input, res) : HB.tableModel(input, 'round', res);
        h.push(`<div class="row noprint"><label class="field"><span class="label">回</span><select class="in" data-bind="ui.round" data-rerender="1">${state.rounds.map((r, i) => `<option value="${i}" ${i === ri ? 'selected' : ''}>第${i + 1}回 ${HB.ROUND_LABEL[r.kind]}</option>`).join('')}</select></label></div>`);
        h.push(toolbar());
        if (example && example.expect || example && example.expectRounds) h.push(checkExample(res, ri));
        if (res.warnings.length) h.push(warn(res.warnings));
        h.push(lastModel.mode === 'sectioned' ? HB.renderSectioned(lastModel) : HB.renderSheet(lastModel));
        if (lastModel.mode === 'sectioned') h.push(`<div class="hb-sheetwrap">${HB.renderSubtotals(res)}</div>`);
        h.push(`<div class="noprint">${HB.renderRoundExtras(res)}</div>`);
      } else if (v === 'estate') {
        const er = HB.estatePay(input);
        lastEstate = er; lastModel = null;
        h.push(`<div class="grid noprint">${num('estatePay.available', '財団の現在額（弁済に充てる額）')}${num('settings.estateFeeDeduct', '事務費（振込手数料等）')}</div>`);
        h.push(`<div class="row noprint">${btn('print', '印刷')} ${btn('excelEstate', 'Excel に保存')}</div>`);
        if (er.warnings.length) h.push(warn(er.warnings));
        h.push(HB.renderEstate(input, er));
      }
    } catch (e) { h.push(`<p class="err">計算できませんでした：${esc(e.message)}</p>`); console.error(e); }
    h.push(`<p class="noprint report"><a href="${esc(reportUrl(v))}" target="_blank" rel="noopener noreferrer">この計算の誤りを報告</a>　／　<a href="${REPO}/issues/new?template=proposal.yml" target="_blank" rel="noopener noreferrer">改善を提案</a>（GitHub。事件を特定できる情報は書かないでください）</p>`);
    out.innerHTML = h.join('');
  }
  const REPO = 'https://github.com/Ordinarylawyer/hasan-haitou';
  // 報告の「対象」欄に入れるのは、書面・回の種類・件数・設定だけ（名前・事件番号・金額は入れない）
  function reportUrl(v) {
    const view = { creditor: '破産債権者表', round: '配当表', estate: '財団債権の按分弁済' }[v] || v;
    const r = state.rounds[Math.min(state.ui.round, state.rounds.length - 1)];
    const kind = v === 'round' && r ? `／回：第${Math.min(state.ui.round, state.rounds.length - 1) + 1}回 ${HB.ROUND_LABEL[r.kind] || ''}` : '';
    const target = `書面：${view}${kind}／債権者：${state.creditors.length}／届出：${state.filings.length}／財団債権：${state.estateClaims.length}／様式：${state.settings.layout === 'sectioned' ? '区分形式' : '一覧形式'}${example ? `／設例：${example.title}` : ''}`;
    return `${REPO}/issues/new?${new URLSearchParams({ template: 'report.yml', title: '[報告] ', target })}`;
  }
  const toolbar = () => `<div class="row noprint">${btn('print', '印刷')} ${btn('excel', 'Excel に保存')}</div>`;
  const warn = (ws) => `<div class="warnings"><b>確認してください</b><ul>${ws.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;

  function checkExample(res, ri) {
    const e = example.expectRounds ? example.expectRounds[ri] : example.expect;
    if (!e || !e.amount) return '';
    const bad = Object.entries(e.amount).filter(([k, v]) => ((res.rows.find((x) => x.key === k) || {}).amount || 0) !== v);
    return `<div class="card ex-banner ${bad.length ? '' : 'ok'}"><span class="${bad.length ? 'err' : 'ex-check'}">${bad.length ? `設例の期待値と一致しない枝番：${bad.map(([k]) => k).join('、')}` : '設例の期待値（手計算）と1円単位で一致しています。'}</span></div>`;
  }

  // ---------------------------------------------------------------
  // 保存・読み込み・出力
  // ---------------------------------------------------------------
  // ファイルの保存。Claude のアーティファクトの中では downloads の機能を使う（直接のダウンロードはできないため）
  const inFrame = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
  let downloadsNs = null;
  if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then((n) => { downloadsNs = n; }).catch(() => {});
  async function download(name, blob) {
    if (downloadsNs) {
      try { await downloadsNs.save({ filename: name, data: blob }); } catch (err) { if (err && err.code !== 'declined') notify(`保存できませんでした（${err.code || err.message}）`); }
      return;
    }
    if (inFrame) { notify('この表示ではファイルを保存できません。手元で index.html を開いてください。'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // 画面の中の確認・お知らせ（confirm・alert は Claude のアーティファクトの中では使えないため）
  function modal(msg, withCancel) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><p></p><div class="row">${withCancel ? '<button class="btn small" data-m="0">やめる</button>' : ''}<button class="btn small primary" data-m="1">OK</button></div></div>`;
      back.querySelector('p').textContent = msg;
      back.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; e.stopPropagation(); back.remove(); resolve(b.dataset.m === '1'); });
      document.body.appendChild(back);
      back.querySelector('[data-m="1"]').focus();
    });
  }
  const ask = (msg) => modal(msg, true);
  const notify = (msg) => modal(msg, false);
  const fileBase = () => (state.meta.caseNo || '破産配当').replace(/[\\/:*?"<>|]/g, '_');
  function anonymized() {
    const s = JSON.parse(JSON.stringify(state));
    const map = {};
    s.creditors.forEach((c, i) => { map[c.name] = `債権者${i + 1}`; c.name = `債権者${i + 1}`; c.zip = ''; c.address = ''; c.bank = ''; });
    s.meta.caseNo = ''; s.meta.court = ''; s.meta.debtor = '破産者'; s.meta.trustee = '破産管財人';
    s.filings.forEach((f) => f.branches.forEach((b) => { b.note = ''; b.asset = b.asset ? '（財産）' : ''; b.objectionBy = b.objectionBy ? '債権者' : ''; }));
    s.estateClaims.forEach((e, i) => { e.payee = map[e.payee] || `財団債権者${i + 1}`; e.label = ''; });
    s.ui.helper = {};
    return s;
  }

  async function onAct(el) {
    const a = el.dataset.act;
    const i = el.dataset.i != null ? Number(el.dataset.i) : null;
    const j = el.dataset.j != null ? Number(el.dataset.j) : null;
    switch (a) {
      case 'openTpl': tplOpen = true; break;
      case 'closeTpl': tplOpen = false; break;
      case 'tplBlank': case 'tplInterim': case 'tplEstate': {
        if (!(await ask('今の入力を消して、空の事件にしますか？'))) return;
        state = blankState(); example = null;
        if (a === 'tplInterim') state.rounds = [blankRound('interim'), blankRound('final')];
        if (a === 'tplEstate') { state.rounds = []; state.ui.view = 'estate'; state.estateClaims = [Object.assign(blankEstate(), { payee: '破産管財人', tier: 'fee', label: '報酬' })]; }
        state.creditors = [blankCreditor()]; state.filings = [blankFiling(1, state.creditors[0].id)];
        break;
      }
      case 'loadExample': {
        const ex = HB.EXAMPLES.find((e) => e.id === el.dataset.id);
        if (!ex || !(await ask(`「${ex.title}」を読み込みます。今の入力は置き換わります。`))) return;
        state = fromInput(JSON.parse(JSON.stringify(ex.input))); example = ex;
        exListOpen = true; HB.EXAMPLE_GROUPS.forEach(([, ids], gi) => { if (ids.includes(ex.id)) exGroupsOpen.add(gi); });
        if (ex.estatePay) state.ui.view = 'estate';
        break;
      }
      case 'load': $('#loadfile').click(); return;
      case 'save': download(`${fileBase()}.json`, new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })); return;
      case 'saveAnon': download('破産配当_名前等を消したもの.json', new Blob([JSON.stringify(anonymized(), null, 1)], { type: 'application/json' })); return;
      case 'clear': if (!(await ask('入力をすべて消しますか？（元に戻せません）'))) return; state = blankState(); example = null; break;
      case 'addBan': (state.meta.banPeriods = state.meta.banPeriods || []).push({ from: '', to: '' }); break;
      case 'delBan': state.meta.banPeriods.splice(i, 1); break;
      case 'addCreditor': { const c = blankCreditor(); c.acceptSmall = !!state.settings.acceptSmallDefault; state.creditors.push(c); break; }
      case 'delCreditor': if (!(await ask('この債権者を削除しますか？'))) return; state.creditors.splice(i, 1); break;
      case 'addFiling': { const no = Math.max(0, ...state.filings.map((f) => int(f.no) || 0)) + 1; state.filings.push(blankFiling(no, '')); break; }
      case 'delFiling': if (!(await ask('この届出を削除しますか？'))) return; state.filings.splice(i, 1); break;
      case 'addBranch': { const f = state.filings[i]; f.branches.push(blankBranch(f.branches.length + 1)); break; }
      case 'delBranch': state.filings[i].branches.splice(j, 1); break;
      case 'addEvent': state.filings[i].events.push(blankEvent()); break;
      case 'delEvent': state.filings[i].events.splice(j, 1); break;
      case 'addEstate': state.estateClaims.push(blankEstate()); break;
      case 'delEstate': state.estateClaims.splice(i, 1); break;
      case 'addFundRow': state.ledgerFund[el.dataset.k].push({ label: '', amount: '' }); break;
      case 'delFundRow': state.ledgerFund[el.dataset.k].splice(i, 1); break;
      case 'addRound': state.rounds.push(blankRound(el.dataset.k)); state.ui.round = state.rounds.length - 1; break;
      case 'delRound': if (!(await ask('この回を削除しますか？'))) return; state.rounds.splice(i, 1); state.ui.round = Math.max(0, state.rounds.length - 1); break;
      case 'viewRound': state.ui.view = 'round'; state.ui.round = i; break;
      case 'addPrior': state.rounds[i].priorPayments.push({ branchRef: '', kind: 'art101', amount: '' }); break;
      case 'delPrior': state.rounds[i].priorPayments.splice(j, 1); break;
      case 'view': state.ui.view = el.dataset.v; renderResult(); return;
      case 'print': if (inFrame) { notify('この表示では印刷できません。手元で index.html を開いて印刷するか、Excel に保存してから印刷してください。'); return; } window.print(); return;
      case 'excel': {
        if (!lastModel) return;
        const sheets = [{ name: lastModel.mode === 'creditor' ? '破産債権者表' : '配当表', xml: lastModel.mode === 'sectioned' ? HB.sheetSectioned(lastModel) : HB.sheetMain(lastModel) }];
        if (lastModel.mode !== 'creditor') sheets.push({ name: '計算明細', xml: HB.sheetTrace(lastModel.res) });
        const blob = await HB.buildXlsx(sheets).generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        download(`${fileBase()}_${sheets[0].name}.xlsx`, blob); return;
      }
      case 'excelEstate': {
        if (!lastEstate) return;
        const blob = await HB.buildXlsx([{ name: '按分弁済表', xml: HB.sheetEstate(toInput(state), lastEstate) }]).generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        download(`${fileBase()}_按分弁済表.xlsx`, blob); return;
      }
      case 'jlhsApply': applyJlhs(); break;
      default: return;
    }
    renderAll();
  }

  // 機構の立替払の結果を財団債権・届出に書き込む
  function applyJlhs() {
    const H = state.ui.helper;
    const wages = String(H.jWages || '').split(/\n/).map((l) => l.split(/[,，\s]+/)).filter((x) => x[0]).map(([label, due, est, pri]) => ({ label, due, estate: int0(est), priority: int0(pri) }));
    const name = H.jName || '元従業員';
    const r = HB.jlhs({ name, retire: { estate: int0(H.jRetE), priority: int0(H.jRetP) }, wages, advance: int(H.jAdv) }, state.settings);
    const ensure = (nm) => { let c = state.creditors.find((x) => x.name === nm); if (!c) { c = Object.assign(blankCreditor(), { name: nm }); state.creditors.push(c); } return c; };
    const agency = ensure('独立行政法人労働者健康安全機構');
    const worker = ensure(name);
    const addBranch = (cred, x) => {
      let f = state.filings.find((y) => y.creditorId === cred.id);
      if (!f) { f = blankFiling(Math.max(0, ...state.filings.map((y) => int(y.no) || 0)) + 1, cred.id); f.branches = []; state.filings.push(f); }
      f.branches.push(Object.assign(blankBranch(f.branches.length + 1), { type: `${x.label}（${name}）`, filed: String(x.amount), nature: 'A:gpp2', subGroup: x.subrogation ? x.subrogation.group : '', subRole: x.subrogation ? x.subrogation.role : '' }));
    };
    for (const [cred, arr] of [[agency, r.agency], [worker, r.worker]]) for (const x of arr) {
      if (x.class === 'estate') state.estateClaims.push(Object.assign(blankEstate(), { payee: cred.name, label: `${x.label}（${name}）`, tier: 'general', amount: String(x.amount), subGroup: x.subrogation ? x.subrogation.group : '', subRole: x.subrogation ? x.subrogation.role : '' }));
      else if (x.class === 'priority') addBranch(cred, x);
    }
    notify('財団債権と届出（雇用関係の優先的破産債権）に書き込みました。届出番号・枝番を確かめてください。');
  }

  // ---------------------------------------------------------------
  // イベント
  // ---------------------------------------------------------------
  let timer = null;
  function onField(e, committed) {
    const el = e.target;
    const p = el.dataset.bind;
    if (!p) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (p === 'ui.round') v = Number(v);
    setPath(p, v);
    if (committed) { setTimeout(renderAll, 0); return; } // 入力の確定（フォーカスが移った後に描き直し、フォーカスを戻す）
    clearTimeout(timer);
    timer = setTimeout(renderResult, 250);
  }
  // 描き直してもフォーカス・カーソル位置・スクロール位置を保つ
  function renderAll() {
    const y = window.scrollY;
    const a = document.activeElement;
    const bind = a && a.dataset ? a.dataset.bind : null;
    const sel = a && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null;
    renderForm(); renderResult();
    if (bind) {
      const n = document.querySelector(`[data-bind="${CSS.escape(bind)}"]`);
      if (n) { n.focus({ preventScroll: true }); if (sel && typeof n.setSelectionRange === 'function') try { n.setSelectionRange(sel[0], sel[1]); } catch (err) { void err; } }
    }
    window.scrollTo(0, y);
  }
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el) { e.preventDefault(); onAct(el); } });
  document.addEventListener('toggle', (e) => {
    const c = e.target;
    if (!c || !c.matches) return;
    if (c.matches('details[data-card]')) { if (c.open) openCards.add(c.dataset.card); else openCards.delete(c.dataset.card); }
    if (c.matches('details.ex-pick')) exListOpen = c.open;
    if (c.matches('details[data-exgroup]')) { const g = Number(c.dataset.exgroup); if (c.open) exGroupsOpen.add(g); else exGroupsOpen.delete(g); }
  }, true);
  document.addEventListener('input', (e) => { if (e.target.type !== 'checkbox' && e.target.tagName !== 'SELECT') onField(e, false); });
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.bind) onField(e, true); });
  $('#loadfile').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => {
      const j = JSON.parse(t);
      state = j.version && j.ui ? Object.assign(blankState(), j, { settings: Object.assign({}, HB.DEFAULT_SETTINGS, j.settings || {}) }) : fromInput(j);
      example = null; tplOpen = false; renderAll();
    }).catch((err) => notify(`読み込めませんでした：${err.message}`));
    e.target.value = '';
  });
  // 最初の表示：空の事件（簡易配当）。上にテンプレート・設例の欄を開いておく
  state = blankState(); example = null;
  state.creditors = [blankCreditor()]; state.filings = [blankFiling(1, state.creditors[0].id)];
  renderAll();
})();
