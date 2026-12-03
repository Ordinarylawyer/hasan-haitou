// 破産債権者表兼配当表（野村剛司ほか「破産管財実践マニュアル」書式集の「破産債権者表」「配当表」の一覧形式）の表示用モデルと HTML
// 画面・印刷・Excel はこのモデル（HB.tableModel）から作る
(function (g) {
  'use strict';
  const HB = (g.HB = g.HB || {});
  const esc = (HB.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const yen = (HB.yen = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('ja-JP')));
  // 性質の記号を書式の表記（全角。括弧付き数字は半角の (1)）にする
  HB.codeText = (c) => String(c || '').replace(/[A-Da-c]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0)).replace(/-/g, '－');
  // 配当率の表示（小数部の末尾の0を落とす。50.0000% → 50％、12.3400% → 12.34％。整数部の0は落とさない）
  HB.rateShort = (r) => {
    if (!r) return '';
    const m = /^(\d+)(?:\.(\d*))?%$/.exec(String(r));
    if (!m) return String(r).replace(/%/g, '％');
    const frac = (m[2] || '').replace(/0+$/, '');
    return `${m[1]}${frac ? `.${frac}` : ''}％`;
  };

  HB.FORM_CITE = '様式：野村剛司ほか「破産管財実践マニュアル」書式集（https://www.kanzaimanual.com/format/）の「破産債権者表」「配当表」による（性質欄の私債権 Ａ－ｃ の細分、配当率の順位別の記載、区分別の小計はこのアプリで加えたもの）。';
  HB.LEGEND = [
    '※債権の性質欄は，次のような記号を用いて記載する。',
    '・優先的破産債権→Ａ（国税・地方税→Ａ－ａ，公課→Ａ－ｂ，私債権→Ａ－ｃ）',
    '　私債権は民法306条の号により，(1)共益の費用，(2)雇用関係，(3)子の監護の費用，(4)葬式の費用，(5)日用品の供給と付す。',
    '・一般破産債権→Ｂ，劣後的破産債権→Ｃ，約定劣後破産債権→Ｄ',
    '・別除権付一般破産債権→別Ｂ（別Ｂが根抵当権の場合は別根Ｂと記載する。）',
    '・上記各債権が停止条件付債権・将来の請求権であるときは停Ｂなどと記号の冒頭に「停」を付す。',
  ];

  // mode: 'creditor'（破産債権者表）／'round'（配当表）
  HB.tableModel = function (input, mode, res) {
    const meta = input.meta || {};
    const src = mode === 'round' ? res.rows : res.rows;
    const groups = [];
    for (const r of src) {
      const last = groups[groups.length - 1];
      if (last && last.no === r.no && last.creditor === r.creditor) last.rows.push(r);
      else groups.push({ no: r.no, creditor: r.creditor, zip: r.zip, address: r.address, rows: [r] });
    }
    const round = mode === 'round' ? res.round : null;
    const date = (round && round.date) || meta.docDate || '';
    const totals = {
      filed: src.reduce((s, r) => s + (r.filed || 0), 0), confirmed: src.reduce((s, r) => s + (r.confirmed || 0), 0),
      participating: mode === 'round' ? src.reduce((s, r) => s + (r.participating || 0), 0) : null,
      amount: mode === 'round' ? src.reduce((s, r) => s + (r.amount || 0), 0) : null,
    };
    let rateLine = '配当率→優先的破産債権　　％，一般破産債権　　％';
    if (mode === 'round') {
      const parts = res.layers.filter((l) => l.c > 0).map((l) => `${l.label.replace('優先的破産債権（', '優先（')}${HB.rateShort(l.rate) || '0％'}`);
      rateLine = `${res.kind === 'settlement' ? '分配率' : '配当率'}→${parts.join('，')}`;
      if (res.kind === 'interim' || res.kind === 'additional') rateLine += '（累積の配当率）';
    }
    return {
      settlement: mode === 'round' && res.kind === 'settlement',
      mode, title: mode === 'round' && res.kind === 'settlement' ? res.label : mode === 'round' ? `${HB.ROUND_LABEL[res.kind]}${res.kind === 'simple' && res.round.simpleType ? `・${{ small: '少額型', openingNotice: '開始時異議確認型', roundNotice: '配当時異議確認型' }[res.round.simpleType]}` : ''}` : '破産債権者表', date: HB.wareki(date),
      caseNo: meta.caseNo || '', debtor: meta.debtor || '', trustee: meta.trustee || '', groups, totals, rateLine,
      res,
    };
  };

  HB.renderSheet = function (m) {
    const isRound = m.mode === 'round';
    const box = (on) => (on ? '■' : '□');
    const h = [];
    h.push('<div class="hb-sheetwrap">');
    const L = m.settlement ? { table: '簡易分配表', rel: '分配関係', c: '簡易分配の対象とする債権の額', a: '分配額' } : { table: '配　当　表', rel: '配当関係', c: '配当の手続に参加することができる債権の額', a: '配当することができる金額' };
    h.push(`<div class="hb-head"><div class="hb-kind"><span>${box(!isRound)}　破産債権者表</span><span>${box(isRound)}　${L.table}</span>${isRound ? `<span class="hb-round">（${esc(m.title)}）</span>` : ''}</div>`);
    h.push(`<div class="hb-meta"><div>${esc(m.caseNo || '令和　年（フ）第　　号')}</div><div>破産者　${esc(m.debtor)}</div><div>破産管財人　${esc(m.trustee)}</div><div>（単位：円）</div></div></div>`);
    h.push(`<div class="hb-date">${esc(m.date)}</div>`);
    h.push('<table class="hb-sheet"><colgroup><col class="w-no"><col class="w-br"><col class="w-name"><col class="w-zip"><col class="w-addr"><col class="w-type"><col class="w-amt"><col class="w-code"><col class="w-amt"><col class="w-amt"><col class="w-code"><col class="w-amt"><col class="w-amt"><col class="w-note"></colgroup>');
    h.push('<thead><tr><th rowspan="2">届出<br>番号</th><th rowspan="2">枝<br>番</th><th colspan="6">届　出　破　産　債　権</th><th colspan="3">債権調査の結果</th>');
    h.push(`<th colspan="2">${box(isRound)}　${L.rel}</th><th rowspan="2">備　　考</th></tr>`);
    h.push(`<tr><th>債　権　者　名</th><th>〒</th><th>住　　所</th><th>種　類</th><th>届　出　額</th><th>性質</th><th>確定債権額</th><th>予定不足額</th><th>性質</th><th>${L.c}</th><th>${L.a}</th></tr></thead><tbody>`);
    for (const gr of m.groups) {
      gr.rows.forEach((r, i) => {
        const cls = isRound ? ` class="t-${r.treat}"` : '';
        h.push(`<tr${cls}>`);
        if (i === 0) {
          const rs = gr.rows.length > 1 ? ` rowspan="${gr.rows.length}"` : '';
          h.push(`<td class="c"${rs}>${esc(gr.no)}</td>`);
        }
        h.push(`<td class="c">${gr.rows.length > 1 || String(r.branch) !== '1' ? esc(r.branch) : ''}</td>`);
        if (i === 0) {
          const rs = gr.rows.length > 1 ? ` rowspan="${gr.rows.length}"` : '';
          h.push(`<td${rs}>${esc(gr.creditor)}</td><td class="c"${rs}>${esc(gr.zip)}</td><td${rs}>${esc(gr.address)}</td>`);
        }
        h.push(`<td>${esc(r.type)}</td><td class="n">${yen(r.filed)}</td><td class="c">${esc(HB.codeText(r.code))}</td>`);
        h.push(`<td class="n">${yen(r.confirmed)}</td><td class="n">${r.shortfall != null ? yen(r.shortfall) : ''}</td><td class="c">${esc(HB.codeText(r.codeConfirmed))}</td>`);
        if (isRound) {
          const show = r.participating > 0;
          h.push(`<td class="n">${show ? yen(r.participating) : ''}</td><td class="n">${show || r.amount ? yen(r.amount) : ''}</td>`);
        } else h.push('<td></td><td></td>');
        const notes = Array.isArray(r.note) ? r.note : String(r.note || '').split('\n');
        h.push(`<td class="note">${notes.filter(Boolean).map(esc).join('<br>')}</td></tr>`);
      });
    }
    const t = m.totals;
    h.push(`<tr class="tot"><td colspan="5"></td><td class="c">合計</td><td class="n">${yen(t.filed)}</td><td></td><td class="n">${yen(t.confirmed)}</td><td></td><td></td><td class="n">${isRound ? yen(t.participating) : ''}</td><td class="n">${isRound ? yen(t.amount) : ''}</td><td></td></tr>`);
    h.push('</tbody></table>');
    h.push(`<div class="hb-foot"><div class="hb-legend">${HB.LEGEND.map((x) => `<div>${esc(x)}</div>`).join('')}</div><div class="hb-rate"><div>${esc(m.rateLine)}</div><div>※　有名義債権は，備考欄に「有名義」と記載する。</div></div></div>`);
    if (isRound) h.push(HB.renderSubtotals(m.res));
    h.push('</div>');
    // 表の外に、画面の注記として出す（印刷・Excel には出さない）
    h.push(`<aside class="hb-cite noprint"><span class="hb-cite-tag">画面だけの注記（印刷・Excel には出ません）</span>${esc(HB.FORM_CITE)}</aside>`);
    return h.join('');
  };

  // 区分別（順位別）の小計（論点 1-3）
  HB.renderSubtotals = function (res) {
    const rows = res.subtotals.filter((s) => s.participating > 0);
    if (!rows.length) return '';
    return `<table class="hb-sub"><caption>区分別の小計（法196条2項）</caption><thead><tr><th>区分（配当の順位）</th><th>配当の手続に参加することができる債権の額</th><th>配当することができる金額</th><th>配当率</th></tr></thead><tbody>${
      rows.map((s) => `<tr><td>${esc(s.label)}</td><td class="n">${yen(s.participating)}</td><td class="n">${yen(s.amount)}</td><td class="n">${esc(HB.rateShort(s.rate) || '0％')}</td></tr>`).join('')
    }<tr class="tot"><td>合計</td><td class="n">${yen(rows.reduce((a, s) => a + s.participating, 0))}</td><td class="n">${yen(rows.reduce((a, s) => a + s.amount, 0))}</td><td></td></tr></tbody></table>`;
  };

  // 配当の回の付属の情報（画面のみ）
  HB.renderRoundExtras = function (res) {
    const h = [];
    const f = res.fund;
    h.push('<div class="hb-extra">');
    h.push(`<h3>配当をすることができる金額</h3><table class="mini">${f.given ? `<tr><td>入力した額</td><td class="n">${yen(f.total)}</td></tr>` : `<tr><td>収入の合計</td><td class="n">${yen(f.receipts)}</td></tr><tr><td>支出の合計</td><td class="n">−${yen(f.expenses)}</td></tr><tr><td>未払の財団債権</td><td class="n">−${yen(f.unpaid)}</td></tr><tr><td>配当・終結の費用</td><td class="n">−${yen(f.reserve)}</td></tr>`}${f.distributable !== f.total ? `<tr><td>中間配当の寄託額（精算のため戻す分）</td><td class="n">＋${yen(f.distributable - f.total)}</td></tr>` : ''}<tr class="tot"><td>配り分ける額</td><td class="n">${yen(f.distributable)}</td></tr><tr><td>配当額の合計</td><td class="n">${yen(res.totals.amount)}</td></tr>${res.totals.trustReleased ? `<tr><td>寄託から払う額（供託に移す額を含む）</td><td class="n">${yen(res.totals.trustReleased)}</td></tr>` : ''}<tr><td>切捨てで残る額</td><td class="n">${yen(res.residual)}</td></tr></table>`);
    if (res.deposits.length) h.push(`<h3>供託する配当額（法202条）</h3><table class="mini">${res.deposits.map((d) => `<tr><td>${esc(d.key)}</td><td>${esc(d.creditor)}</td><td class="n">${yen(d.amount)}</td><td>${esc(d.reason)}</td></tr>`).join('')}</table>`);
    if (res.trusts.length) h.push(`<h3>寄託する配当額（法214条）</h3><table class="mini">${res.trusts.map((d) => `<tr><td>${esc(d.key)}</td><td>${esc(d.creditor)}</td><td class="n">${yen(d.amount)}</td><td>${esc(d.reason)}</td></tr>`).join('')}</table>`);
    if (res.excluded.length) h.push(`<h3>配当表に参加額を載せない枝番</h3><table class="mini">${res.excluded.map((d) => `<tr><td>${esc(d.key)}</td><td>${esc(d.creditor)}</td><td>${esc(d.reason)}</td></tr>`).join('')}</table>`);
    if (res.schedule) {
      const s = res.schedule;
      h.push(`<h3>期間</h3><table class="mini"><tr><td>起算日</td><td>${esc(HB.wareki(s.start))}</td></tr><tr><td>除斥期間の満了日</td><td>${esc(HB.wareki(s.exclusionEnd))}</td></tr>${s.simpleObjectionEnd ? `<tr><td>簡易配当に対する異議申述期間の満了日（法206条）</td><td>${esc(HB.wareki(s.simpleObjectionEnd))}</td></tr>` : ''}<tr><td>配当表に対する異議申立期間の満了日</td><td>${esc(HB.wareki(s.objectionEnd))}</td></tr></table>`);
    }
    if (res.trace.length) h.push(`<details><summary>計算明細</summary><ul class="trace">${res.layers.filter((l) => l.c > 0).map((l) => `<li>${esc(l.label)}：参加額${yen(l.c)}円、既に受けた額${yen(l.p)}円、回った額${yen(l.F)}円 → ${l.full ? '満額' : `累積配当率 ${esc(l.rate)}`}、配当額${yen(l.paid)}円</li>`).join('')}${res.trace.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>`);
    else h.push(`<details><summary>計算明細</summary><ul class="trace">${res.layers.filter((l) => l.c > 0).map((l) => `<li>${esc(l.label)}：参加額${yen(l.c)}円、既に受けた額${yen(l.p)}円、回った額${yen(l.F)}円 → ${l.full ? '満額' : `累積配当率 ${esc(l.rate)}`}、配当額${yen(l.paid)}円</li>`).join('')}</ul></details>`);
    h.push('</div>');
    return h.join('');
  };

  // 財団債権の按分弁済表
  HB.renderEstate = function (input, r) {
    const meta = input.meta || {};
    const h = [];
    h.push('<div class="hb-sheetwrap">');
    h.push(`<div class="hb-head"><div class="hb-kind"><span class="hb-title2">財団債権の按分弁済表</span></div><div class="hb-meta"><div>${esc(meta.caseNo || '')}</div><div>破産者　${esc(meta.debtor || '')}</div><div>破産管財人　${esc(meta.trustee || '')}</div><div>（単位：円）</div></div></div>`);
    h.push(`<table class="hb-sheet est"><thead><tr><th>順位（法152条）</th><th>財団債権者</th><th>内容</th><th>債権額（未払額）</th><th>弁済額</th><th>弁済率</th><th>備考</th></tr></thead><tbody>`);
    for (const t of r.tiers) {
      const rows = r.rows.filter((x) => x.tier === t.key);
      rows.forEach((x, i) => {
        h.push('<tr>');
        if (i === 0) h.push(`<td rowspan="${rows.length}">${esc(t.label)}</td>`);
        h.push(`<td>${esc(x.payee)}</td><td>${esc(x.label)}</td><td class="n">${yen(x.amount)}</td><td class="n">${yen(x.pay)}</td>`);
        if (i === 0) h.push(`<td class="n" rowspan="${rows.length}">${esc(HB.rateShort(t.rate) || (t.c ? '0％' : ''))}</td>`);
        h.push(`<td class="note">${x.note.map(esc).join('<br>')}</td></tr>`);
      });
    }
    h.push(`<tr class="tot"><td colspan="3">合計</td><td class="n">${yen(r.rows.reduce((s, x) => s + x.amount, 0))}</td><td class="n">${yen(r.totalPay)}</td><td colspan="2"></td></tr></tbody></table>`);
    h.push(`<p class="hb-small">弁済に充てる額 ${yen(r.available)}円（振込手数料等の事務費を控除した後）、弁済額の合計 ${yen(r.totalPay)}円、切捨てで残る額 ${yen(r.residual)}円。満額に足りない順位では、未払額の割合で按分し、弁済率を切り捨てて各額の1円未満を切り捨てた（法152条1項）。</p>`);
    h.push('</div>');
    return h.join('');
  };

  // 区分形式の配当表（講義案120頁【参考書式13】の型。法196条2項の区分ごと・優先順位順）
  HB.sectionedModel = function (input, res) {
    const meta = input.meta || {};
    const rows = res.rows.filter((r) => r.participating > 0);
    const groups = [
      { title: '優先的破産債権', keys: res.layers.filter((l) => l.key.startsWith('A:')).map((l) => l.key), ranked: true },
      { title: '一般破産債権', keys: ['B'] }, { title: '劣後的破産債権', keys: ['C'] }, { title: '約定劣後破産債権', keys: ['D'] },
    ];
    const sections = [];
    for (const gr of groups) {
      const rs = rows.filter((r) => gr.keys.includes(r.layer));
      if (!rs.length) continue;
      const ranks = gr.ranked ? gr.keys.filter((k) => rs.some((r) => r.layer === k)) : [];
      const sorted = gr.ranked ? ranks.flatMap((k) => rs.filter((r) => r.layer === k)) : rs;
      sections.push({
        title: gr.title, ranked: !!gr.ranked,
        rows: sorted.map((r) => ({ key: r.key, rank: gr.ranked ? ranks.indexOf(r.layer) + 1 : null, rankLabel: gr.ranked ? HB.layerLabel(r.layer).replace(/^優先的破産債権（|）$/g, '') : '', creditor: r.creditor, zip: r.zip, address: r.address, type: r.type, participating: r.participating, amount: r.amount, note: r.note })),
        subtotal: { participating: rs.reduce((a, r) => a + r.participating, 0), amount: rs.reduce((a, r) => a + r.amount, 0) },
        rates: (gr.ranked ? ranks : gr.keys).map((k) => { const l = res.layers.find((x) => x.key === k); return { label: HB.layerLabel(k), rate: l ? HB.rateShort(l.rate) || '0％' : '' }; }),
      });
    }
    const round = res.round || {};
    return {
      mode: 'sectioned', title: HB.ROUND_LABEL[res.kind], date: HB.wareki(round.date || meta.docDate || ''), caseNo: meta.caseNo || '', debtor: meta.debtor || '', trustee: meta.trustee || '',
      sections, total: { participating: rows.reduce((a, r) => a + r.participating, 0), amount: rows.reduce((a, r) => a + r.amount, 0) }, fund: res.fund.distributable, res,
    };
  };
  HB.renderSectioned = function (m) {
    const h = ['<div class="hb-sheetwrap">'];
    h.push(`<div class="hb-head"><div class="hb-kind"><span class="hb-title2">配　当　表</span><span class="hb-round">（${esc(m.title)}）</span></div><div class="hb-meta"><div>${esc(m.caseNo)}</div><div>破産者　${esc(m.debtor)}</div><div>破産管財人　${esc(m.trustee)}</div><div>（単位：円）</div></div></div>`);
    h.push(`<div class="hb-date">${esc(m.date)}</div><p class="hb-small">${esc(HB.ROUND_LABEL[m.res.kind])}をすることができる金額　${yen(m.fund)}円</p>`);
    for (const sec of m.sections) {
      h.push(`<p class="hb-sec">【${esc(sec.title)}】</p><table class="hb-sheet sec"><thead><tr><th class="s-key">届出番号</th>${sec.ranked ? '<th class="s-rank">順位</th>' : ''}<th>届出債権者</th><th class="s-zip">〒</th><th>住　所</th><th>種　類</th><th class="s-amt">配当に加えるべき債権の額</th><th class="s-amt">配当額</th><th>備　考</th></tr></thead><tbody>`);
      for (const r of sec.rows) h.push(`<tr><td class="c">${esc(r.key)}</td>${sec.ranked ? `<td class="c" title="${esc(r.rankLabel)}">${r.rank}<div class="hb-small">${esc(r.rankLabel)}</div></td>` : ''}<td>${esc(r.creditor)}</td><td class="c">${esc(r.zip)}</td><td>${esc(r.address)}</td><td>${esc(r.type)}</td><td class="n">${yen(r.participating)}</td><td class="n">${yen(r.amount)}</td><td class="note">${(r.note || []).filter(Boolean).map(esc).join('<br>')}</td></tr>`);
      h.push(`<tr class="tot"><td colspan="${sec.ranked ? 6 : 5}" class="c">小　計</td><td class="n">${yen(sec.subtotal.participating)}</td><td class="n">${yen(sec.subtotal.amount)}</td><td class="note">配当率 ${sec.rates.map((x) => `${esc(x.label.replace(/^優先的破産債権（|）$/g, ''))}${esc(x.rate)}`).join('，')}</td></tr></tbody></table>`);
    }
    h.push(`<p class="hb-sec">合計　配当に加えるべき債権の額 ${yen(m.total.participating)}円　配当額 ${yen(m.total.amount)}円</p>`);
    h.push('</div>');
    return h.join('');
  };
})(typeof window !== 'undefined' ? window : globalThis);
