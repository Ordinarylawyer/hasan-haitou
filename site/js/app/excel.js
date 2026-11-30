// 破産債権者表兼配当表・按分弁済表を Excel（.xlsx）にする。JSZip で OOXML を直接組み立てる（ひな形ファイルは使わない）
// 列は野村剛司ほか「破産管財実践マニュアル」書式集（https://www.kanzaimanual.com/format/）の「破産債権者表」「配当表」と同じ（A 届出番号〜N 備考）。A4 横・1ページ幅。配当額は値で入れる（エンジン仕様 第13）
(function (g) {
  'use strict';
  const HB = (g.HB = g.HB || {});
  const x = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COL = (c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[c];
  const ref = (c, r) => `${COL(c)}${r}`;

  // スタイル番号（cellXfs の並び）
  const S = { plain: 0, box: 1, boxC: 2, num: 3, head: 4, title: 5, small: 6, note: 7, right: 8, numPlain: 9 };
  const XF = [
    ['0', 0, 0, ''],
    ['0', 0, 1, '<alignment vertical="center" wrapText="1"/>'],
    ['0', 0, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'],
    ['164', 0, 1, '<alignment vertical="center"/>'],
    ['0', 0, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'],
    ['0', 1, 0, '<alignment vertical="center"/>'],
    ['0', 2, 0, '<alignment vertical="top" wrapText="1"/>'],
    ['0', 2, 1, '<alignment vertical="top" wrapText="1"/>'],
    ['0', 0, 0, '<alignment horizontal="right" vertical="center"/>'],
    ['164', 0, 0, '<alignment vertical="center"/>'],
  ];
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="3">
<font><sz val="10"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
<font><sz val="12"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
<font><sz val="8.5"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
</fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${XF.length}">
${XF.map(([nf, font, border, al]) => `<xf numFmtId="${nf}" fontId="${font}" fillId="0" borderId="${border}" xfId="0"${nf !== '0' ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${border ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1"' : ''}>${al}</xf>`).join('\n')}
</cellXfs>
<cellStyles count="1"><cellStyle name="標準" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function Sheet() {
    const cells = new Map();
    const merges = [];
    const heights = {};
    const put = (r, c, v, s, n) => cells.set(`${r}:${c}`, { r, c, v, s, n });
    const box = (r1, c1, r2, c2, v, s, n) => {
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) put(r, c, r === r1 && c === c1 ? v : null, s, n);
      if (r1 !== r2 || c1 !== c2) merges.push(`${ref(c1, r1)}:${ref(c2, r2)}`);
    };
    const xml = (widths, opt = {}) => {
      const byRow = {};
      for (const cell of cells.values()) (byRow[cell.r] = byRow[cell.r] || []).push(cell);
      const rowsXml = Object.keys(byRow).map(Number).sort((a, b) => a - b).map((r) => {
        const cs = byRow[r].sort((a, b) => a.c - b.c).map((cell) => {
          const a = ref(cell.c, r);
          if (cell.v == null || cell.v === '') return `<c r="${a}" s="${cell.s}"/>`;
          if (cell.n) return `<c r="${a}" s="${cell.s}"><v>${Number(cell.v)}</v></c>`;
          return `<c r="${a}" s="${cell.s}" t="inlineStr"><is><t xml:space="preserve">${x(cell.v)}</t></is></c>`;
        }).join('');
        const h = heights[r];
        return `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs}</row>`;
      }).join('');
      const lastRow = Math.max(1, ...[...cells.values()].map((c) => c.r));
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${COL(widths.length - 1)}${lastRow}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml}</sheetData>
${merges.length ? `<mergeCells count="${merges.length}">${merges.map((mm) => `<mergeCell ref="${mm}"/>`).join('')}</mergeCells>` : ''}
<printOptions horizontalCentered="1"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="${opt.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
    };
    return { put, box, heights, xml };
  }

  // 破産債権者表兼配当表（同書式集の「破産債権者表」「配当表」の列）
  HB.sheetMain = function (m) {
    const sh = Sheet();
    const { put, box, heights } = sh;
    const isRound = m.mode === 'round';
    put(3, 5, `${isRound ? '□' : '■'}　破産債権者表`, S.title);
    const L = m.settlement ? { table: '簡易分配表', rel: '分配関係', c: '簡易分配の対象とする債権の額', a: '分配額' } : { table: '配　当　表', rel: '配当関係', c: '配当の手続に参加することができる債権の額', a: '配当することができる金額' };
    put(3, 9, `${isRound ? '■' : '□'}　${L.table}${isRound ? `（${m.title}）` : ''}`, S.title);
    put(4, 13, m.caseNo, S.right); put(5, 13, `破産者　${m.debtor}`, S.right);
    put(6, 0, m.date, S.plain); put(6, 13, `破産管財人　${m.trustee}`, S.right); put(7, 13, '（単位：円）', S.right);
    box(8, 0, 9, 0, '届出番号', S.head); box(8, 1, 9, 1, '枝　番', S.head); box(8, 2, 8, 7, '届　出　破　産　債　権', S.head);
    box(8, 8, 8, 10, '債権調査の結果', S.head); box(8, 11, 8, 12, `${isRound ? '■' : '□'}　${L.rel}`, S.head); box(8, 13, 9, 13, '備　　考', S.head);
    ['債　権　者　名', '〒', '住　　　　所', '種　類', '届　出　額', '性質', '確定債権額', '予定不足額', '性質', L.c, L.a]
      .forEach((t, i) => put(9, 2 + i, t, S.head));
    heights[9] = 42;
    let r = 10;
    for (const gr of m.groups) {
      const n = gr.rows.length;
      box(r, 0, r + n - 1, 0, Number(gr.no), S.boxC, true);
      box(r, 2, r + n - 1, 2, gr.creditor, S.box); box(r, 3, r + n - 1, 3, gr.zip, S.boxC); box(r, 4, r + n - 1, 4, gr.address, S.box);
      gr.rows.forEach((row, i) => {
        const rr = r + i;
        put(rr, 1, n > 1 || String(row.branch) !== '1' ? row.branch : '', S.boxC);
        put(rr, 5, row.type, S.box); put(rr, 6, row.filed, S.num, true); put(rr, 7, HB.codeText(row.code), S.boxC);
        put(rr, 8, row.confirmed, S.num, true); put(rr, 9, row.shortfall, S.num, row.shortfall != null); put(rr, 10, HB.codeText(row.codeConfirmed), S.boxC);
        if (isRound) { const show = row.participating > 0; put(rr, 11, show ? row.participating : null, S.num, show); put(rr, 12, show || row.amount ? row.amount : null, S.num, show || !!row.amount); }
        else { put(rr, 11, null, S.num); put(rr, 12, null, S.num); }
        const notes = (Array.isArray(row.note) ? row.note : String(row.note || '').split('\n')).filter(Boolean);
        put(rr, 13, notes.join('\n'), S.note);
        if (notes.length > 1) heights[rr] = 13 * notes.length;
      });
      r += n;
    }
    const t = m.totals;
    for (let c = 0; c <= 13; c++) put(r, c, null, S.box);
    put(r, 5, '合計', S.boxC); put(r, 6, t.filed, S.num, true); put(r, 8, t.confirmed, S.num, true);
    if (isRound) { put(r, 11, t.participating, S.num, true); put(r, 12, t.amount, S.num, true); }
    r += 1;
    HB.LEGEND.forEach((line, i) => put(r + i, 2, line, S.plain));
    put(r, 11, m.rateLine, S.plain);
    put(r + 1, 11, '※　有名義債権は，備考欄に「有名義」と記載する。', S.plain);
    r += HB.LEGEND.length + 1;
    if (isRound) {
      const subs = m.res.subtotals.filter((s) => s.participating > 0);
      if (subs.length) {
        put(r, 2, '区分別の小計（法196条2項）', S.plain); r++;
        box(r, 2, r, 5, '区分（配当の順位）', S.head); box(r, 6, r, 8, '参加することができる債権の額', S.head); box(r, 9, r, 10, '配当することができる金額', S.head); put(r, 11, '配当率', S.head); r++;
        for (const s of subs) { box(r, 2, r, 5, s.label, S.box); box(r, 6, r, 8, s.participating, S.num, true); box(r, 9, r, 10, s.amount, S.num, true); put(r, 11, HB.rateShort(s.rate) || '0％', S.boxC); r++; }
      }
    }
    return sh.xml([5, 4, 18, 9, 20, 13, 12, 6, 12, 11, 6, 14, 13, 24]);
  };

  // 計算明細
  HB.sheetTrace = function (res) {
    const sh = Sheet();
    const { put } = sh;
    let r = 1;
    put(r++, 0, `計算明細（${res.label}）`, S.title); r++;
    const f = res.fund;
    put(r++, 0, '配当をすることができる金額', S.plain);
    const rows = f.given ? [['入力した額', f.total]] : [['収入の合計', f.receipts], ['支出の合計', -f.expenses], ['未払の財団債権', -f.unpaid], ['配当・終結の費用', -f.reserve]];
    if (f.distributable !== f.total) rows.push(['中間配当の寄託額（精算のため戻す分）', f.distributable - f.total]);
    rows.push(['配り分ける額', f.distributable], ['配当額の合計', res.totals.amount]);
    if (res.totals.trustReleased) rows.push(['寄託から払う額', res.totals.trustReleased]);
    rows.push(['切捨てで残る額', res.residual]);
    for (const [l, v] of rows) { put(r, 0, l, S.box); put(r, 1, v, S.num, true); r++; }
    r++;
    put(r++, 0, '層ごとの配分', S.plain);
    ['区分', '参加額', '既に受けた額', '回った額', '配当額', '累積配当率'].forEach((t, i) => put(r, i, t, S.head)); r++;
    for (const l of res.layers.filter((y) => y.c > 0)) { [l.label, l.c, l.p, l.F, l.paid, l.full ? '満額' : l.rate].forEach((v, i) => put(r, i, v, i && i < 5 ? S.num : S.box, i && i < 5)); r++; }
    r++;
    put(r++, 0, '枝番ごと', S.plain);
    ['枝番', '債権者', '扱い', '参加額', '既に受けた額', 'この回の配当額', '累計（寄託から払う額を含む）', '理由'].forEach((t, i) => put(r, i, t, S.head)); r++;
    const TREAT = { pay: '支払', deposit: '供託', trust: '寄託', mixed: '支払・供託等', excluded: '除斥等' };
    for (const row of res.rows) { [row.key, row.creditor, row.forfeited != null ? '1000円未満' : TREAT[row.treat], row.participating, row.prior, row.amount, row.cumulative, row.reason.join('、')].forEach((v, i) => put(r, i, v, i >= 3 && i <= 6 ? S.num : S.box, i >= 3 && i <= 6)); r++; }
    if (res.trace.length || res.warnings.length) { r++; for (const t of [...res.trace, ...res.warnings.map((w) => `警告：${w}`)]) put(r++, 0, t, S.plain); }
    return sh.xml([30, 22, 12, 14, 14, 14, 14, 50], { portrait: false });
  };

  HB.sheetEstate = function (input, er) {
    const sh = Sheet();
    const { put } = sh;
    let r = 1;
    put(r++, 0, '財団債権の按分弁済表', S.title);
    put(r++, 0, `${(input.meta || {}).caseNo || ''}　破産者　${(input.meta || {}).debtor || ''}`, S.plain); r++;
    ['順位（法152条）', '財団債権者', '内容', '債権額（未払額）', '弁済額', '弁済率', '備考'].forEach((t, i) => put(r, i, t, S.head)); r++;
    for (const t of er.tiers) for (const row of er.rows.filter((y) => y.tier === t.key)) { [t.label, row.payee, row.label, row.amount, row.pay, HB.rateShort(t.rate) || '0％', row.note.join('、')].forEach((v, i) => put(r, i, v, i === 3 || i === 4 ? S.num : S.box, i === 3 || i === 4)); r++; }
    put(r, 0, '合計', S.box); put(r, 3, er.rows.reduce((s, y) => s + y.amount, 0), S.num, true); put(r, 4, er.totalPay, S.num, true); r += 2;
    put(r++, 0, `弁済に充てる額 ${er.available}円、切捨てで残る額 ${er.residual}円`, S.plain);
    return sh.xml([26, 24, 30, 15, 14, 10, 30]);
  };


  // 区分形式の配当表
  HB.sheetSectioned = function (m) {
    const sh = Sheet();
    const { put, box } = sh;
    put(1, 3, `配　当　表（${m.title}）`, S.title);
    put(2, 8, m.caseNo, S.right); put(3, 8, `破産者　${m.debtor}`, S.right); put(4, 8, `破産管財人　${m.trustee}`, S.right);
    put(4, 0, m.date, S.plain); put(5, 0, `${HB.ROUND_LABEL[m.res.kind]}をすることができる金額　${m.fund.toLocaleString('ja-JP')}円`, S.plain); put(5, 8, '（単位：円）', S.right);
    let r = 7;
    for (const sec of m.sections) {
      put(r++, 0, `【${sec.title}】`, S.plain);
      ['届出番号', '順位', '届出債権者', '〒', '住　所', '種　類', '配当に加えるべき債権の額', '配当額', '備　考'].forEach((t, i) => put(r, i, t, S.head)); r++;
      for (const row of sec.rows) {
        [row.key, sec.ranked ? `${row.rank}（${row.rankLabel}）` : '', row.creditor, row.zip, row.address, row.type].forEach((v, i) => put(r, i, v, i === 0 || i === 1 || i === 3 ? S.boxC : S.box));
        put(r, 6, row.participating, S.num, true); put(r, 7, row.amount, S.num, true); put(r, 8, (row.note || []).filter(Boolean).join('\n'), S.note); r++;
      }
      box(r, 0, r, 5, '小　計', S.boxC); put(r, 6, sec.subtotal.participating, S.num, true); put(r, 7, sec.subtotal.amount, S.num, true);
      put(r, 8, `配当率 ${sec.rates.map((x) => `${x.label.replace(/^優先的破産債権（|）$/g, '')}${x.rate}`).join('，')}`, S.note); r += 2;
    }
    box(r, 0, r, 5, '合　計', S.boxC); put(r, 6, m.total.participating, S.num, true); put(r, 7, m.total.amount, S.num, true); put(r, 8, null, S.box);
    return sh.xml([9, 14, 22, 9, 22, 16, 15, 13, 30]);
  };
  HB.buildXlsx = function (sheets) {
    if (typeof JSZip === 'undefined' && !g.JSZip) throw new Error('JSZip がありません');
    const Z = g.JSZip || JSZip; // eslint-disable-line no-undef
    const zip = new Z();
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);
    zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);
    zip.file('xl/styles.xml', STYLES);
    sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, s.xml));
    return zip;
  };

})(typeof window !== 'undefined' ? window : globalThis);
