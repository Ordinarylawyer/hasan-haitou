// 設例（画面の「設例から選ぶ」とテストの両方が使う）
// expect.amount: 枝番（届出番号-枝番）ごとのその回の配当額（円）、expect.participating: 参加額、
// expect.rates: 層ごとの配当率、expect.treat: 扱い（pay・deposit・trust・excluded）、expect.residual: 切捨てで残る額
// 期待値はすべて手計算で求め、計算の過程を note に書いた。名前・事件番号・金額はすべて架空
(function (g) {
  'use strict';
  const HB = (g.HB = g.HB || {});
  const meta = (o) => Object.assign({ caseNo: '令和8年（フ）第100号', court: '○○地方裁判所第○民事部', debtor: '株式会社甲', debtorType: 'corp', trustee: '弁護士 乙野一郎', startAt: '2026-06-15T17:00', petitioner: 'self' }, o || {});
  const cr = (id, name, o) => Object.assign({ id, name, zip: '000-0000', address: '（省略）' }, o || {});

  HB.EXAMPLES = [
    {
      id: 'ex1', title: '設例1 簡易配当（少額型）の基本', ronten: ['2-1', '2-5', '5-1', '5-7', '5-8'],
      note: '収入600万円。未払の財団債権は管財人報酬120万円、開始前3か月の給料50万円、納期限から1年を経過していない都市計画税30万円。配当・終結の費用5万円。配当可能額 600万−120万−50万−30万−5万＝395万円。優先的破産債権（納期限から1年を経過した固定資産税40万円）に満額、残り355万円を一般破産債権710万円に配当率50%',
      helper: { taxDue: '2025-04-30' },
      input: {
        meta: meta(),
        creditors: [cr('c1', '○○市'), cr('c2', '丙商事株式会社'), cr('c3', '株式会社丁銀行'), cr('c4', '戊野次郎')],
        filings: [
          { no: 1, creditorId: 'c1', branches: [{ branch: 1, type: '固定資産税（令和7年度第1期）', filed: 400000, nature: 'A:tax', publicClaim: { dueDate: '2025-04-30' } }] },
          { no: 2, creditorId: 'c2', branches: [{ branch: 1, type: '売掛金', filed: 2000000, nature: 'B' }] },
          { no: 3, creditorId: 'c3', branches: [{ branch: 1, type: '貸付金', filed: 4800000, nature: 'B' }, { branch: 2, type: '遅延損害金', filed: 200000, nature: 'B' }] },
          { no: 4, creditorId: 'c4', branches: [{ branch: 1, type: '請負代金', filed: 150000, nature: 'B', review: { admitted: 100000, reason: '既払分を控除' } }] },
        ],
        estateClaims: [
          { id: 'e1', payee: '破産管財人', tier: 'fee', kind: 'fee', amount: 1200000 },
          { id: 'e2', payee: '元従業員A', tier: 'general', kind: 'wage', amount: 500000, label: '令和8年4月分・5月分給料' },
          { id: 'e3', payee: '○○市', tier: 'general', kind: 'tax', amount: 300000, label: '都市計画税（令和8年度第1期。納期限令和8年4月30日）' },
        ],
        ledgerFund: { receipts: [{ label: '売掛金回収', amount: 2500000 }, { label: '不動産売却', amount: 3500000 }], expenses: [], reserve: { fixed: 50000 } },
        rounds: [{ kind: 'simple', simpleType: 'small', date: '2026-11-20', arrivalReportedOn: '2026-12-25' }],
      },
      expect: {
        fund: 3950000,
        amount: { '1-1': 400000, '2-1': 1000000, '3-1': 2400000, '3-2': 100000, '4-1': 50000 },
        participating: { '4-1': 100000 },
        rates: { 'A:tax': '100.0000%', B: '50.0000%' },
        residual: 0,
        schedule: { exclusionEnd: '2027-01-04', objectionEnd: '2027-01-12' },
      },
    },
    {
      id: 'ex2', title: '設例2 優先的破産債権の順位（雇用関係・子の監護の費用）', ronten: ['3-1', '3-2', '5-7'],
      note: '配当可能額100万円。租税（国税30万円・市税20万円は同順位）50万円と公課30万円に満額、残り20万円を雇用関係（60万円）に按分。200,000÷600,000＝33.3333…% を切り捨てて33.3333%。40万円×33.3333%＝133,333円、20万円×33.3333%＝66,666円。差額1円は配当しない。子の監護の費用（民法306条3号）と一般破産債権は0',
      input: {
        meta: meta(),
        creditors: [cr('c1', '○○税務署'), cr('c2', '○○市'), cr('c3', '全国健康保険協会'), cr('c4', '元従業員B'), cr('c5', '元従業員C'), cr('c6', '己野花子'), cr('c7', '株式会社庚')],
        filings: [
          { no: 1, creditorId: 'c1', branches: [{ branch: 1, type: '法人税', filed: 300000, nature: 'A:tax', publicClaim: { dueDate: '2025-02-28' } }] },
          { no: 2, creditorId: 'c2', branches: [{ branch: 1, type: '法人市民税', filed: 200000, nature: 'A:tax', publicClaim: { dueDate: '2025-02-28' } }] },
          { no: 3, creditorId: 'c3', branches: [{ branch: 1, type: '健康保険料', filed: 300000, nature: 'A:pub', publicClaim: { dueDate: '2025-03-31' } }] },
          { no: 4, creditorId: 'c4', branches: [{ branch: 1, type: '給料（令和8年1月分・2月分）', filed: 400000, nature: 'A:gpp2' }] },
          { no: 5, creditorId: 'c5', branches: [{ branch: 1, type: '給料（令和8年2月分）', filed: 200000, nature: 'A:gpp2' }] },
          { no: 6, creditorId: 'c6', branches: [{ branch: 1, type: '養育費（令和8年4月分・5月分）', filed: 100000, nature: 'A:gpp3' }] },
          { no: 7, creditorId: 'c7', branches: [{ branch: 1, type: '売掛金', filed: 5000000, nature: 'B' }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 1000000, publishedOn: '2026-12-01' }],
      },
      expect: {
        amount: { '1-1': 300000, '2-1': 200000, '3-1': 300000, '4-1': 133333, '5-1': 66666, '6-1': 0, '7-1': 0 },
        rates: { 'A:tax': '100.0000%', 'A:pub': '100.0000%', 'A:gpp2': '33.3333%' },
        residual: 1,
        schedule: { exclusionEnd: '2026-12-15', objectionEnd: '2026-12-22' },
      },
    },
    {
      id: 'ex3', title: '設例3 別除権付債権と根抵当権', ronten: ['5-4'],
      note: '配当可能額200万円。甲銀行（抵当権）は不足額400万円を証明、乙信用金庫（根抵当権・極度額500万円）は証明なしで確定額800万円のうち極度額を超える300万円、丙リース（所有権留保）は証明なしで除斥。参加額 400万＋300万＋300万（丁）＝1000万円、配当率20%',
      input: {
        meta: meta(),
        creditors: [cr('c1', '株式会社甲銀行'), cr('c2', '乙信用金庫'), cr('c3', '丙リース株式会社'), cr('c4', '丁工業株式会社')],
        filings: [
          { no: 1, creditorId: 'c1', branches: [{ branch: 1, type: '貸付金', filed: 10000000, nature: 'B', secured: { asset: '本社土地', plannedShortfall: 6000000 } }] },
          { no: 2, creditorId: 'c2', branches: [{ branch: 1, type: '貸付金', filed: 8000000, nature: 'B', secured: { asset: '工場建物', plannedShortfall: 3000000, rootMortgage: true, maxAmount: 5000000 } }] },
          { no: 3, creditorId: 'c3', branches: [{ branch: 1, type: 'リース料債権', filed: 1500000, nature: 'B', secured: { asset: 'リース物件', plannedShortfall: 1500000 } }] },
          { no: 4, creditorId: 'c4', branches: [{ branch: 1, type: '売掛金', filed: 3000000, nature: 'B' }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', permittedOn: '2026-11-10', fund: 2000000, decisions: { '1-1': { shortfallProven: 4000000 } } }],
      },
      expect: {
        participating: { '1-1': 4000000, '2-1': 3000000, '3-1': 0, '4-1': 3000000 },
        amount: { '1-1': 800000, '2-1': 600000, '3-1': 0, '4-1': 600000 },
        treat: { '3-1': 'excluded' },
        rates: { B: '20.0000%' },
        residual: 0,
      },
    },
    {
      id: 'ex4', title: '設例4 1000円未満で受領意思の届出がない債権者', ronten: ['5-9'],
      note: '配当可能額20万円、一般破産債権 A 1900万円・B 5万円（受領意思なし）・C 4万円（受領意思あり）・D 3万円（受領意思なし）。1回目：200,000÷19,120,000＝1.0460…% → B 523円・D 313円が1000円未満で受領意思なし → 除く。2回目：200,000÷19,040,000＝1.0504…% → 1.0504%。A 199,576円、C 420円（受領意思ありなので1000円未満でも配当）。差額4円',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A'), cr('b', 'B商店', { acceptSmall: false }), cr('c', 'C野三郎', { acceptSmall: true }), cr('d', 'D株式会社', { acceptSmall: false })],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 19000000, nature: 'B' }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '売掛金', filed: 50000, nature: 'B' }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '立替金', filed: 40000, nature: 'B' }] },
          { no: 4, creditorId: 'd', branches: [{ branch: 1, type: '売掛金', filed: 30000, nature: 'B' }] },
        ],
        rounds: [{ kind: 'simple', simpleType: 'small', date: '2026-11-20', fund: 200000 }],
      },
      expect: {
        amount: { '1-1': 199576, '2-1': 0, '3-1': 420, '4-1': 0 },
        forfeited: ['2-1', '4-1'],
        rates: { B: '1.0504%' },
        residual: 4,
      },
    },
    {
      id: 'ex5', title: '設例5 中間配当の後の最後配当（除斥された債権の参加・寄託の後始末）', ronten: ['6-2', '6-3', '6-4'],
      note: '中間配当：A 1000万円・C 500万円・D（停止条件付）100万円、320万円を配当率20%。A 200万円、C 100万円、D 20万円は寄託。B（500万円）は査定申立て係属の証明がなく除斥。最後配当：B は査定決定で500万円が確定、D は条件不成就で除斥し寄託20万円を戻す。配当可能額500万円＋20万円＝520万円。累積配当率 r＝(520万＋既受領300万)÷2000万＝41%。A 410万−200万＝210万円、B 205万円、C 205万−100万＝105万円',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A'), cr('b', 'B株式会社'), cr('c', 'C株式会社'), cr('d', 'D信用保証協会')],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 10000000, nature: 'B' }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '損害賠償金', filed: 5000000, nature: 'B', review: { admitted: 0, reason: '責任を争う' }, determination: { status: 'assessed', amount: 5000000, decidedOn: '2027-03-01' } }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '売掛金', filed: 5000000, nature: 'B' }] },
          { no: 4, creditorId: 'd', branches: [{ branch: 1, type: '将来の求償権', filed: 1000000, nature: 'B', condition: 'future' }] },
        ],
        rounds: [
          { kind: 'interim', date: '2026-12-01', fund: 3200000 },
          { kind: 'final', date: '2027-06-01', fund: 5000000 },
        ],
      },
      expectRounds: [
        { amount: { '1-1': 2000000, '2-1': 0, '3-1': 1000000, '4-1': 200000 }, treat: { '2-1': 'excluded', '4-1': 'trust' }, rates: { B: '20.0000%' }, residual: 0 },
        { amount: { '1-1': 2100000, '2-1': 2050000, '3-1': 1050000, '4-1': 0 }, treat: { '4-1': 'excluded' }, rates: { B: '41.0000%' }, residual: 0, fund: 5200000 },
      ],
    },
    {
      id: 'ex6', title: '設例6 101条の弁済許可を受けた労働債権者', ronten: ['5-10'],
      note: '雇用関係の優先的破産債権 W1 100万円（101条で30万円の弁済を受けた）・W2 100万円。配当可能額50万円。(50万＋30万)÷200万＝40%。W1 40万−30万＝10万円、W2 40万円',
      input: {
        meta: meta(),
        creditors: [cr('w1', '元従業員W1'), cr('w2', '元従業員W2')],
        filings: [
          { no: 1, creditorId: 'w1', branches: [{ branch: 1, type: '退職金', filed: 1000000, nature: 'A:gpp2' }] },
          { no: 2, creditorId: 'w2', branches: [{ branch: 1, type: '退職金', filed: 1000000, nature: 'A:gpp2' }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 500000, priorPayments: [{ branchRef: '1-1', kind: 'art101', amount: 300000 }] }],
      },
      expect: { amount: { '1-1': 100000, '2-1': 400000 }, rates: { 'A:gpp2': '40.0000%' }, residual: 0 },
    },
    {
      id: 'ex7', title: '設例7 追加配当（前の回で1000円未満の債権者）', ronten: ['6-6', '5-9'],
      note: '最後配当100万円：A 300万円・B 100万円・C 3,000円（受領意思なし）。1回目24.9812%で C 749円 → 除く。2回目 25%で A 75万円・B 25万円。追加配当40万円：C は749円を受けたものとみなす。(40万＋100万749)÷400万3000＝34.9925% で C 1,049−749＝300円 → 1000円未満で除く。(40万＋100万)÷400万＝35%。A 30万円、B 10万円',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A'), cr('b', 'B株式会社'), cr('c', 'C商店', { acceptSmall: false })],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 3000000, nature: 'B' }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '売掛金', filed: 1000000, nature: 'B' }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '売掛金', filed: 3000, nature: 'B' }] },
        ],
        rounds: [
          { kind: 'final', date: '2026-11-20', fund: 1000000 },
          { kind: 'additional', date: '2027-04-01', fund: 400000, extraSource: [{ label: '還付金', amount: 400000 }] },
        ],
      },
      expectRounds: [
        { amount: { '1-1': 750000, '2-1': 250000, '3-1': 0 }, forfeited: ['3-1'], rates: { B: '25.0000%' }, residual: 0 },
        { amount: { '1-1': 300000, '2-1': 100000, '3-1': 0 }, forfeited: ['3-1'], rates: { B: '35.0000%' }, residual: 0 },
      ],
    },
    {
      id: 'ex8', title: '設例8 財団不足の場合の財団債権の按分弁済', ronten: ['7-2'],
      estatePay: true,
      note: '弁済に充てる額150万円。管財人報酬80万円、予納金相当額20万円（債権者申立て）、148条1項2号の財団債権10万円に満額。残り40万円を国税60万円・市税30万円・給料90万円（計180万円）に按分。400,000÷1,800,000＝22.2222…% → 22.2222%。国税133,333円、市税66,666円、給料199,999円。差額2円',
      input: {
        meta: meta({ petitioner: 'creditor' }),
        creditors: [],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 800000 },
          { id: 'dep', payee: '申立債権者 株式会社H', tier: 'deposit', amount: 200000 },
          { id: 'adm', payee: '○○市', tier: 'admin', amount: 100000, label: '固定資産税（開始後の年度分。法148条1項2号）' },
          { id: 'tax1', payee: '○○税務署', tier: 'general', amount: 600000, label: '源泉所得税' },
          { id: 'tax2', payee: '○○市', tier: 'general', amount: 300000, label: '住民税（特別徴収分）' },
          { id: 'wage', payee: '元従業員E', tier: 'general', amount: 900000, label: '開始前3か月間の給料' },
        ],
        estatePay: { available: 1500000 },
      },
      expect: { pay: { fee: 800000, dep: 200000, adm: 100000, tax1: 133333, tax2: 66666, wage: 199999 }, residual: 2 },
    },
    {
      id: 'ex9', title: '設例9 「破産管財実践マニュアル」書式集の「配当表」の記載例の再現', ronten: ['1-3', '1-7', '4-6', '4-10'],
      note: '野村剛司ほか「破産管財実践マニュアル」書式集（https://www.kanzaimanual.com/format/）に掲げられている「配当表」の記載例を、同じ金額・同じ経過で入力したもの（名前は記載例と同じく伏せ字）。3-1〜3-3は届出全部取下げ、4-1（将来の求償権・停B）は認めない旨の認否の後、代位弁済で求償権に変わり異議撤回で10,600,000円が確定。一般破産債権32,850,000円に821,250円を配当率2.5%',
      input: {
        meta: meta({ caseNo: '令和8年（フ）第○○○○号', debtor: '○○○○', trustee: '○○○○', startAt: '2026-01-15' }),
        creditors: [cr('a', '㈱○○'), cr('b', '○○㈱'), cr('c', '㈱○○銀行'), cr('d', '○○信用保証協会')],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: 'リース料債権', filed: 1000000 }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '売掛金', filed: 450000 }, { branch: 2, type: '約束手形', filed: 500000 }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '貸付金', filed: 10000000 }, { branch: 2, type: '約定利息金', filed: 100000 }, { branch: 3, type: '遅延損害金', filed: 500000 }, { branch: 4, type: '貸付金', filed: 5000000 }, { branch: 5, type: '約定利息金', filed: 50000 }, { branch: 6, type: '遅延損害金', filed: 250000 }],
            events: [{ type: 'withdraw', branch: 1, on: '2026-05-01' }, { type: 'withdraw', branch: 2, on: '2026-05-01' }, { type: 'withdraw', branch: 3, on: '2026-05-01' }] },
          { no: 4, creditorId: 'd', branches: [{ branch: 1, type: '将来の求償権', filed: 10600000, condition: 'future', review: { admitted: 0 }, note: '異議通知済み' }, { branch: 2, type: '求償権', filed: 15000000 }],
            events: [{ type: 'typeChange', branch: 1, to: '求償権', on: '2026-06-01' }, { type: 'reviewChange', branch: 1, review: { admitted: 10600000 }, on: '2026-06-02' }] },
        ],
        rounds: [{ kind: 'simple', simpleType: 'small', date: '2026-07-01', fund: 821250, decisions: { '4-1': { conditionMet: true } } }],
      },
      expect: {
        amount: { '1-1': 25000, '2-1': 11250, '2-2': 12500, '3-1': 0, '3-2': 0, '3-3': 0, '3-4': 125000, '3-5': 1250, '3-6': 6250, '4-1': 265000, '4-2': 375000 },
        participating: { '3-1': 0, '4-1': 10600000 },
        confirmed: { '3-1': 10000000, '4-1': 0 },
        notes: { '3-1': '届出全部取下', '4-1': '確定額（Ｂ）10,600,000円' },
        rates: { B: '2.5000%' },
        residual: 0,
      },
    },
    {
      id: 'ex10', title: '設例10 有名義債権への異議（訴訟係属あり・なし）', ronten: ['4-4', '5-3'],
      note: 'A（判決のある債権300万円）に他の債権者が異議を述べ、異議の主張の訴訟が係属 → 証明を要せず参加し、配当額は供託（法198条1項括弧書・129条・202条1号）。B（公正証書のある債権200万円）は管財人が認めなかったが訴訟の提起がない → 認めたものとみなす（法129条4項）。D（無名義100万円）は60万円を認め、残り40万円は係属の証明がなく除斥。参加額 300万＋200万＋500万＋60万＝1060万円、配当可能額106万円で10%',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A'), cr('b', 'B株式会社'), cr('c', 'C商事株式会社'), cr('d', 'D野四郎')],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '損害賠償金（確定判決）', filed: 3000000, titled: true, objections: [{ by: 'C商事株式会社', amount: 3000000 }], determination: { status: 'titledSuitPending' } }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '貸付金（執行証書）', filed: 2000000, titled: true, review: { admitted: 0, reason: '弁済の主張' } }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '売掛金', filed: 5000000 }] },
          { no: 4, creditorId: 'd', branches: [{ branch: 1, type: '請負代金', filed: 1000000, review: { admitted: 600000 } }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 1060000 }],
      },
      expect: {
        participating: { '1-1': 3000000, '2-1': 2000000, '3-1': 5000000, '4-1': 600000 },
        amount: { '1-1': 300000, '2-1': 200000, '3-1': 500000, '4-1': 60000 },
        deposit: { '1-1': 300000 },
        treat: { '1-1': 'deposit', '2-1': 'pay' },
        rates: { B: '10.0000%' },
        residual: 0,
      },
    },
    {
      id: 'ex11', title: '設例11 租税の不服申立て中（中間配当で寄託 → 最後配当で供託に移す）', ronten: ['4-5', '6-3', '6-4'],
      note: '国税100万円（優先的破産債権）は管財人の審査請求が係属中。中間配当300万円：租税に満額100万円を寄託（法214条1項2号）、残り200万円を一般400万円に50%。最後配当100万円：寄託100万円を戻して200万円を配り直す。租税は満額100万円で、なお係属中のため寄託額を供託に移す（法214条2項）。一般は累積75%（(100万＋既受領200万)÷400万）で100万円',
      input: {
        meta: meta(),
        creditors: [cr('x', '○○税務署'), cr('y', '株式会社Y')],
        filings: [
          { no: 1, creditorId: 'x', branches: [{ branch: 1, type: '法人税', filed: 1000000, nature: 'A:tax', publicClaim: { dueDate: '2025-02-28', appeal: true } }] },
          { no: 2, creditorId: 'y', branches: [{ branch: 1, type: '売掛金', filed: 4000000 }] },
        ],
        rounds: [{ kind: 'interim', date: '2026-12-01', fund: 3000000 }, { kind: 'final', date: '2027-06-01', fund: 1000000 }],
      },
      expectRounds: [
        { amount: { '1-1': 1000000, '2-1': 2000000 }, trust: { '1-1': 1000000 }, rates: { 'A:tax': '100.0000%', B: '50.0000%' }, residual: 0 },
        { amount: { '1-1': 0, '2-1': 1000000 }, trustReleased: { '1-1': 1000000 }, deposit: { '1-1': 1000000 }, rates: { 'A:tax': '100.0000%', B: '75.0000%' }, residual: 0, fund: 2000000 },
      ],
    },
    {
      id: 'ex12', title: '設例12 中間配当2回 → 最後配当（別除権者の疎明と寄託、解除条件付債権）', ronten: ['6-2', '6-3', '6-4', '6-5'],
      note: 'E（抵当権付600万円）は中間配当で処分着手を証明し不足額400万円を疎明（寄託）。R（解除条件付100万円）は担保を供しないので寄託。G 300万円。第1回140万円：17.5%で E 70万・R 17.5万（寄託）・G 52.5万。第2回80万円：累積27.5%で E 40万・R 10万（寄託）・G 30万。最後配当100万円：E の不足額は200万円と証明、R の条件は成就せず。寄託137.5万円を戻して237.5万円を配り直す。累積 (237.5万＋82.5万)÷600万＝53.3333%。E 1,066,666円は寄託110万円から払い、残り33,334円は他の債権者へ。R 533,333円（寄託27.5万円＋新たに258,333円）、G 1,599,999−825,000＝774,999円。差額2円',
      input: {
        meta: meta(),
        creditors: [cr('e', '株式会社E銀行'), cr('r', 'Rリース株式会社'), cr('g', 'G工業株式会社')],
        filings: [
          { no: 1, creditorId: 'e', branches: [{ branch: 1, type: '貸付金', filed: 6000000, secured: { asset: '工場土地', plannedShortfall: 3000000 } }] },
          { no: 2, creditorId: 'r', branches: [{ branch: 1, type: '損害賠償金', filed: 1000000, condition: 'resolutory' }] },
          { no: 3, creditorId: 'g', branches: [{ branch: 1, type: '売掛金', filed: 3000000 }] },
        ],
        rounds: [
          { kind: 'interim', date: '2026-10-01', fund: 1400000, decisions: { '1-1': { disposalStarted: true, shortfallShown: 4000000 } } },
          { kind: 'interim', date: '2027-02-01', fund: 800000, decisions: { '1-1': { disposalStarted: true, shortfallShown: 4000000 } } },
          { kind: 'final', date: '2027-08-01', fund: 1000000, decisions: { '1-1': { shortfallProven: 2000000 } } },
        ],
      },
      expectRounds: [
        { amount: { '1-1': 700000, '2-1': 175000, '3-1': 525000 }, trust: { '1-1': 700000, '2-1': 175000 }, rates: { B: '17.5000%' }, residual: 0 },
        { amount: { '1-1': 400000, '2-1': 100000, '3-1': 300000 }, trust: { '1-1': 400000, '2-1': 100000 }, rates: { B: '27.5000%' }, residual: 0 },
        { amount: { '1-1': 0, '2-1': 258333, '3-1': 774999 }, trustReleased: { '1-1': 1066666, '2-1': 275000 }, participating: { '1-1': 2000000 }, rates: { B: '53.3333%' }, residual: 2, fund: 2375000 },
      ],
    },
    {
      id: 'ex13', title: '設例13 中間配当の寄託と最後配当での1000円未満の判定（法214条5項）', ronten: ['5-9', '6-3', '6-4'],
      note: 'S（9,000円）は1000円未満受領意思の届出がない。中間配当1,000,900円：10%で A 100万円、S 900円は寄託（法214条1項6号）。最後配当6,000円：寄託900円を戻して6,900円。1回目 10.0599%で S は905円（寄託を含む）＜1000円 → 除く（法214条5項）。2回目 (6,900＋100万)÷1000万＝10.069% で A 6,900円',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A'), cr('s', 'S商店', { acceptSmall: false })],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 10000000 }] },
          { no: 2, creditorId: 's', branches: [{ branch: 1, type: '売掛金', filed: 9000 }] },
        ],
        rounds: [{ kind: 'interim', date: '2026-12-01', fund: 1000900 }, { kind: 'final', date: '2027-06-01', fund: 6000 }],
      },
      expectRounds: [
        { amount: { '1-1': 1000000, '2-1': 900 }, trust: { '2-1': 900 }, rates: { B: '10.0000%' }, residual: 0 },
        { amount: { '1-1': 6900, '2-1': 0 }, forfeited: ['2-1'], rates: { B: '10.0690%' }, residual: 0, fund: 6900 },
      ],
    },
    {
      id: 'ex14', title: '設例14 機構の立替払後の財団債権の按分弁済（一部代位・原債権者優先）', ronten: ['7-2', '7-6', '7-7'],
      estatePay: true,
      note: '元従業員Fの退職手当（財団部分60万円）と4月分給料（財団30万円）に機構が128万円を立替払：退職手当に全額、4月分に28万円（一部代位）。弁済に充てる額140万円。管財人報酬50万円に満額、残り90万円をその他の財団債権160万円（機構60万円・機構28万円・F 2万円・F 30万円（5月分）・市税40万円）に56.25%。4月分のまとまり（157,500＋11,250）は元従業員に先に2万円、機構に148,750円',
      helper: { jName: '元従業員F', jRetE: '600000', jRetP: '400000', jAdv: '1280000', jWages: '4月分,2026-04-25,300000,0\n5月分,2026-05-25,300000,0' },
      input: {
        meta: meta(),
        creditors: [],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 500000 },
          { id: 'j1', payee: '独立行政法人労働者健康安全機構', tier: 'general', amount: 600000, label: '退職手当（元従業員F）' },
          { id: 'j2', payee: '独立行政法人労働者健康安全機構', tier: 'general', amount: 280000, label: '4月分給料（元従業員F）', subrogation: { group: 'F-4月', role: 'subrogee' } },
          { id: 'w1', payee: '元従業員F', tier: 'general', amount: 20000, label: '4月分給料の残り', subrogation: { group: 'F-4月', role: 'original' } },
          { id: 'w2', payee: '元従業員F', tier: 'general', amount: 300000, label: '5月分給料' },
          { id: 'tax', payee: '○○市', tier: 'general', amount: 400000, label: '市民税' },
        ],
        estatePay: { available: 1400000 },
      },
      expect: { pay: { fee: 500000, j1: 337500, j2: 148750, w1: 20000, w2: 168750, tax: 225000 }, residual: 0 },
    },
    {
      id: 'ex15', title: '設例15 開始時現存額主義（保証人の一部弁済と超過配当）', ronten: ['4-7', '4-8'],
      note: 'K銀行の確定債権1000万円。開始後に保証協会が400万円を代位弁済したが、全額が消滅していないので名義変更はできず（法104条2項・4項）、K は1000万円で参加する。配当可能額1400万円、L 1000万円と按分して70%。K の配当700万円は実体法上の残額600万円を超えるが、減額しない（最決平成29年9月12日）',
      input: {
        meta: meta(),
        creditors: [cr('k', '株式会社K銀行'), cr('l', 'L株式会社'), cr('h', '○○信用保証協会')],
        filings: [
          { no: 1, creditorId: 'k', branches: [{ branch: 1, type: '貸付金', filed: 10000000, remaining: 6000000 }], events: [{ type: 'transfer', branch: 1, to: 'h', amount: 4000000, on: '2026-09-01', partialPayment: true }] },
          { no: 2, creditorId: 'l', branches: [{ branch: 1, type: '売掛金', filed: 10000000 }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 14000000 }],
      },
      expect: {
        amount: { '1-1': 7000000, '2-1': 7000000 },
        notes: { '1-1': '最決平成29年9月12日' },
        warnings: ['開始時現存額主義'],
        rates: { B: '70.0000%' },
        residual: 0,
      },
    },
    {
      id: 'ex16', title: '設例16 劣後的破産債権・約定劣後破産債権まで配当が回る場合', ronten: ['3-1', '3-4', '3-7', '5-8'],
      note: '配当可能額190万円。雇用関係50万円、一般100万円、劣後的（開始後の遅延損害金）10万円、約定劣後20万円の順に満額を配り、10万円が残る（警告）',
      input: {
        meta: meta(),
        creditors: [cr('w', '元従業員W'), cr('g', '株式会社G'), cr('s', '株式会社S（劣後ローン）')],
        filings: [
          { no: 1, creditorId: 'w', branches: [{ branch: 1, type: '給料', filed: 500000, nature: 'A:gpp2' }] },
          { no: 2, creditorId: 'g', branches: [{ branch: 1, type: '売掛金', filed: 1000000 }, { branch: 2, type: '開始後の遅延損害金', filed: 100000, nature: 'C' }] },
          { no: 3, creditorId: 's', branches: [{ branch: 1, type: '劣後特約付貸付金', filed: 200000, nature: 'D' }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 1900000 }],
      },
      expect: {
        amount: { '1-1': 500000, '2-1': 1000000, '2-2': 100000, '3-1': 200000 },
        rates: { 'A:gpp2': '100.0000%', B: '100.0000%', C: '100.0000%', D: '100.0000%' },
        residual: 100000,
        warnings: ['満額を配当しても'],
      },
    },
    {
      id: 'ex17', title: '設例17 外国の財産から弁済を受けた債権者（法109条・201条4項）', ronten: ['5-10'],
      note: 'A（1000万円）は開始後に外国の財産から200万円の弁済を受けた。B 1000万円。配当可能額300万円。(300万＋200万)÷2000万＝25%。A 250万−200万＝50万円、B 250万円',
      input: {
        meta: meta(),
        creditors: [cr('a', 'A Corporation'), cr('b', '株式会社B')],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '売掛金', filed: 10000000 }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '貸付金', filed: 10000000 }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 3000000, priorPayments: [{ branchRef: '1-1', kind: 'art109', amount: 2000000 }] }],
      },
      expect: { amount: { '1-1': 500000, '2-1': 2500000 }, rates: { B: '25.0000%' }, residual: 0 },
    },
    {
      id: 'ex18', title: '設例18 子の監護の費用（上限による分割）と雇用関係・一般との配当', ronten: ['2-7', '3-2'],
      note: '養育費 月12万円（子1人）×4か月＝48万円のうち、月8万円×4＝32万円が子の監護の費用の優先的破産債権（Ａ－ｃ(3)）、16万円が一般破産債権。配当可能額100万円：雇用関係30万円・子の監護の費用32万円に満額、残り38万円を一般216万円に 17.5925%。G 351,850円、養育費の一般部分28,148円。差額2円',
      helper: { supLines: '2026-02-28,120000,1,1\n2026-03-31,120000,1,1\n2026-04-30,120000,1,1\n2026-05-31,120000,1,1' },
      input: {
        meta: meta(),
        creditors: [cr('w', '元従業員W'), cr('m', '甲野花子'), cr('g', '株式会社G')],
        filings: [
          { no: 1, creditorId: 'w', branches: [{ branch: 1, type: '給料', filed: 300000, nature: 'A:gpp2' }] },
          { no: 2, creditorId: 'm', branches: [{ branch: 1, type: '養育費（月8万円×子1人の部分）', filed: 320000, nature: 'A:gpp3' }, { branch: 2, type: '養育費（上限を超える部分）', filed: 160000, nature: 'B' }] },
          { no: 3, creditorId: 'g', branches: [{ branch: 1, type: '売掛金', filed: 2000000 }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 1000000 }],
      },
      expect: { amount: { '1-1': 300000, '2-1': 320000, '2-2': 28148, '3-1': 351850 }, rates: { 'A:gpp2': '100.0000%', 'A:gpp3': '100.0000%', B: '17.5925%' }, residual: 2 },
    },
    {
      id: 'ex19', title: '設例19 相殺（破産債権者の相殺・破産管財人の相殺）', ronten: ['4-6', '4-11'],
      note: 'A銀行の確定債権500万円は、債権調査の後に破産者の預金80万円と相殺され（法67条1項）、420万円で参加する。B（確定300万円）には、破産管財人が破産者の売掛金50万円で裁判所の許可を得て相殺し（法102条）、250万円で参加する。C 230万円。配当可能額90万円で 900,000÷9,000,000＝10%',
      input: {
        meta: meta(),
        creditors: [cr('a', '株式会社A銀行'), cr('b', 'B商事株式会社'), cr('c', 'C工業株式会社')],
        filings: [
          { no: 1, creditorId: 'a', branches: [{ branch: 1, type: '貸付金', filed: 5000000 }], events: [{ type: 'setoff', branch: 1, by: 'creditor', amount: 800000, on: '2026-09-15' }] },
          { no: 2, creditorId: 'b', branches: [{ branch: 1, type: '売掛金', filed: 3000000 }], events: [{ type: 'setoff', branch: 1, by: 'trustee', amount: 500000, on: '2026-10-01' }] },
          { no: 3, creditorId: 'c', branches: [{ branch: 1, type: '請負代金', filed: 2300000 }] },
        ],
        rounds: [{ kind: 'simple', simpleType: 'small', date: '2026-11-20', fund: 900000 }],
      },
      expect: {
        participating: { '1-1': 4200000, '2-1': 2500000, '3-1': 2300000 },
        amount: { '1-1': 420000, '2-1': 250000, '3-1': 230000 },
        confirmed: { '1-1': 5000000 },
        notes: { '1-1': '相殺（法67条1項）により800,000円消滅', '2-1': '破産管財人の相殺（法102条）' },
        rates: { B: '10.0000%' },
        residual: 0,
      },
    },
    {
      id: 'ex20', title: '設例20 簡易分配（租税の和解契約方式・労働債権の101条）の後の簡易配当', ronten: ['6-8', '5-10'],
      note: '第1回：租税の優先的破産債権（国税60万円・市税40万円）に、和解許可による和解契約方式で100万円を簡易分配。第2回：雇用関係の優先的破産債権50万円に、101条の弁済許可で50万円を簡易分配。第3回：簡易配当100万円。優先的破産債権は既に満額を受けているので0、一般（G 400万円・H 100万円）に20%',
      input: {
        meta: meta(),
        creditors: [cr('x', '○○税務署'), cr('y', '○○市'), cr('w', '元従業員W'), cr('g', '株式会社G'), cr('h', 'H商店')],
        filings: [
          { no: 1, creditorId: 'x', branches: [{ branch: 1, type: '源泉所得税', filed: 600000, nature: 'A:tax', publicClaim: { dueDate: '2025-01-10' } }] },
          { no: 2, creditorId: 'y', branches: [{ branch: 1, type: '固定資産税', filed: 400000, nature: 'A:tax', publicClaim: { dueDate: '2025-04-30' } }] },
          { no: 3, creditorId: 'w', branches: [{ branch: 1, type: '給料（令和8年1月分・2月分）', filed: 500000, nature: 'A:gpp2' }] },
          { no: 4, creditorId: 'g', branches: [{ branch: 1, type: '売掛金', filed: 4000000 }] },
          { no: 5, creditorId: 'h', branches: [{ branch: 1, type: '売掛金', filed: 1000000 }] },
        ],
        rounds: [
          { kind: 'settlement', basis: 'art78', upTo: 'A:tax', date: '2026-09-01', fund: 1000000 },
          { kind: 'settlement', basis: 'art101', upTo: 'A:gpp2', date: '2026-09-15', fund: 500000 },
          { kind: 'simple', simpleType: 'small', date: '2026-11-20', fund: 1000000 },
        ],
      },
      expectRounds: [
        { amount: { '1-1': 600000, '2-1': 400000, '3-1': 0, '4-1': 0 }, rates: { 'A:tax': '100.0000%' }, residual: 0 },
        { amount: { '1-1': 0, '2-1': 0, '3-1': 500000, '4-1': 0 }, rates: { 'A:gpp2': '100.0000%' }, residual: 0 },
        { amount: { '1-1': 0, '2-1': 0, '3-1': 0, '4-1': 800000, '5-1': 200000 }, rates: { 'A:tax': '100.0000%', 'A:gpp2': '100.0000%', B: '20.0000%' }, residual: 0 },
      ],
    },
    {
      id: 'ex21', title: '設例21 債権者申立て：予納金・申立ての費用の償還をしてからの最後配当', ronten: ['2-8', '4-3', '5-1', '5-7'],
      note: '債権者Hの申立てによる破産。収入1200万円（裁判所から引き継いだ予納金100万円を含む）、支出（既払の管理費等）50万円。未払の財団債権は、管財人報酬150万円、Hが納めた予納金の償還100万円、Hの申立ての費用（申立手数料・郵券）2万円（いずれも法148条1項1号・2号）。配当・終結の費用3万円。配当可能額 1200万−50万−252万−3万＝895万円。一般破産債権3400万円（Hの遅延損害金200万円には破産者が異議を述べたが確定を妨げない。Jの請負代金500万円は400万円を認め100万円を認めない）に、8,950,000÷34,000,000＝26.3235…% → 26.3235%',
      input: {
        meta: meta({ petitioner: 'creditor' }),
        creditors: [cr('h', '株式会社H（申立債権者）'), cr('i', '株式会社I'), cr('j', 'J建設株式会社')],
        filings: [
          { no: 1, creditorId: 'h', branches: [{ branch: 1, type: '貸付金', filed: 18000000, nature: 'B' }, { branch: 2, type: '遅延損害金（開始前日まで）', filed: 2000000, nature: 'B', debtorObjection: true }] },
          { no: 2, creditorId: 'i', branches: [{ branch: 1, type: '売掛金', filed: 10000000, nature: 'B' }] },
          { no: 3, creditorId: 'j', branches: [{ branch: 1, type: '請負代金', filed: 5000000, nature: 'B', review: { admitted: 4000000, reason: '追加工事分の合意がない' } }] },
        ],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 1500000 },
          { id: 'dep', payee: '株式会社H（申立債権者）', tier: 'deposit', amount: 1000000, label: '予納金の償還（法148条1項1号）' },
          { id: 'cost', payee: '株式会社H（申立債権者）', tier: 'admin', amount: 20000, label: '申立手数料・郵券（法148条1項1号）' },
        ],
        ledgerFund: { receipts: [{ label: '不動産売却', amount: 8000000 }, { label: '売掛金回収', amount: 3000000 }, { label: '引継予納金', amount: 1000000 }], expenses: [{ label: '管理費・保険料等（既払）', amount: 500000 }], reserve: { fixed: 30000 } },
        rounds: [{ kind: 'final', date: '2026-11-20', permittedOn: '2026-11-02', publishedOn: '2026-11-06' }],
      },
      expect: {
        fund: 8950000,
        amount: { '1-1': 4738230, '1-2': 526470, '2-1': 2632350, '3-1': 1052940 },
        participating: { '1-2': 2000000, '3-1': 4000000 },
        rates: { B: '26.3235%' },
        residual: 10,
      },
    },
    {
      id: 'ex22', title: '設例22 債権者申立てで財団不足：予納金の全額を償還できない場合', ronten: ['2-8', '7-2'],
      estatePay: true,
      note: '債権者Hの申立てによる破産で、異時廃止の見込み。弁済に充てる額100万円。管財人報酬80万円に満額、残り20万円を予納金相当額（Hが納めた予納金50万円）に充てる（200,000÷500,000＝40%）。Hの申立ての費用2万円（法148条1項1号）、租税・給料には回らない。設定で予納金相当額を第2順位としない扱い（法148条1項1号・2号の中で按分）にすると、予納金192,307円・申立ての費用7,692円（38.4615%）になる',
      input: {
        meta: meta({ petitioner: 'creditor' }),
        creditors: [],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 800000 },
          { id: 'dep', payee: '株式会社H（申立債権者）', tier: 'deposit', amount: 500000, label: '予納金の償還（法148条1項1号）' },
          { id: 'cost', payee: '株式会社H（申立債権者）', tier: 'admin', amount: 20000, label: '申立手数料・郵券（法148条1項1号）' },
          { id: 'tax', payee: '○○市', tier: 'general', amount: 300000, label: '固定資産税（納期限から1年を経過していないもの）' },
          { id: 'wage', payee: '元従業員K', tier: 'general', amount: 400000, label: '開始前3か月間の給料' },
        ],
        estatePay: { available: 1000000 },
      },
      expect: { pay: { fee: 800000, dep: 200000, cost: 0, tax: 0, wage: 0 }, residual: 0 },
    },
    {
      id: 'ex23', title: '設例23 債権者申立てと包括的禁止命令：租税の「納期限から1年」の計算', ronten: ['2-1', '2-8', '3-1'],
      note: '債権者Hの申立て後、令和8年3月2日に包括的禁止命令（法25条1項）が発せられ、開始決定（令和8年6月15日）の前日まで続いた。固定資産税（納期限令和7年4月30日）は、1年の期間中に禁止の期間があるので、その日数（105日）を除いて数えると満了日が令和8年8月13日に延び、開始当時1年を経過していない財団債権（法148条1項3号括弧書）。法人税（納期限令和6年12月31日）の1年の満了日は禁止命令の前なので延びず、優先的破産債権。配当可能額 500万−80万−50万−60万−2万＝308万円。法人税100万円に満額、残り208万円を一般1200万円に17.3333%',
      helper: { taxDue: '2025-04-30' },
      input: {
        meta: meta({ petitioner: 'creditor', banPeriods: [{ from: '2026-03-02', to: '2026-06-14' }] }),
        creditors: [cr('t', '○○税務署'), cr('h', '株式会社H（申立債権者）'), cr('i', '株式会社I')],
        filings: [
          { no: 1, creditorId: 't', branches: [{ branch: 1, type: '法人税（令和6年3月期）', filed: 1000000, nature: 'A:tax', publicClaim: { dueDate: '2024-12-31' } }] },
          { no: 2, creditorId: 'h', branches: [{ branch: 1, type: '貸付金', filed: 8000000, nature: 'B' }] },
          { no: 3, creditorId: 'i', branches: [{ branch: 1, type: '売掛金', filed: 4000000, nature: 'B' }] },
        ],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 800000 },
          { id: 'dep', payee: '株式会社H（申立債権者）', tier: 'deposit', amount: 500000, label: '予納金の償還（法148条1項1号）' },
          { id: 'tax', payee: '○○市', tier: 'general', amount: 600000, label: '固定資産税（令和7年度第1期。納期限令和7年4月30日。包括的禁止命令の期間を除くと1年を経過していない）' },
        ],
        ledgerFund: { receipts: [{ label: '預金・売掛金回収', amount: 5000000 }], expenses: [], reserve: { fixed: 20000 } },
        rounds: [{ kind: 'final', date: '2026-11-20' }],
      },
      expect: {
        fund: 3080000,
        amount: { '1-1': 1000000, '2-1': 1386664, '3-1': 693332 },
        rates: { 'A:tax': '100.0000%', B: '17.3333%' },
        residual: 4,
      },
    },
    {
      id: 'ex24', title: '設例24 退職手当の財団債権部分と優先的破産債権部分', ronten: ['2-5', '2-6', '3-1', '3-2'],
      helper: { retAmt: '3000000', ret3r: '900000', ret3s: '750000' },
      note: '元従業員L（令和8年5月31日退職）の退職手当300万円。退職前3か月間の給料の総額90万円、開始前3か月間の給料の総額75万円で、多い方の90万円が財団債権、残り210万円が雇用関係の優先的破産債権（法149条2項）。配当可能額 600万−管財人報酬100万−退職手当の財団部分90万−5月分給料30万−費用2万＝378万円。優先210万円に満額、残り168万円を一般1600万円に10.5%',
      input: {
        meta: meta(),
        creditors: [cr('l', '元従業員L'), cr('m', '株式会社M'), cr('n', 'N株式会社')],
        filings: [
          { no: 1, creditorId: 'l', branches: [{ branch: 1, type: '退職手当（財団債権部分を除く）', filed: 2100000, nature: 'A:gpp2' }] },
          { no: 2, creditorId: 'm', branches: [{ branch: 1, type: '売掛金', filed: 10000000, nature: 'B' }] },
          { no: 3, creditorId: 'n', branches: [{ branch: 1, type: '貸付金', filed: 6000000, nature: 'B' }] },
        ],
        estateClaims: [
          { id: 'fee', payee: '破産管財人', tier: 'fee', amount: 1000000 },
          { id: 'ret', payee: '元従業員L', tier: 'general', kind: 'retire', amount: 900000, label: '退職手当（財団債権部分。法149条2項）' },
          { id: 'wage', payee: '元従業員L', tier: 'general', kind: 'wage', amount: 300000, label: '令和8年5月分給料（法149条1項）' },
        ],
        ledgerFund: { receipts: [{ label: '在庫・機械の売却', amount: 6000000 }], expenses: [], reserve: { fixed: 20000 } },
        rounds: [{ kind: 'final', date: '2026-11-20' }],
      },
      expect: {
        fund: 3780000,
        amount: { '1-1': 2100000, '2-1': 1050000, '3-1': 630000 },
        rates: { 'A:gpp2': '100.0000%', B: '10.5000%' },
        residual: 0,
      },
    },
    {
      id: 'ex25', title: '設例25 期限付無利息債権の劣後的破産債権部分', ronten: ['3-4', '3-5', '5-7'],
      helper: { niAmt: '1000000', niDue: '2029-06-14' },
      note: 'Oの無利息の貸付金100万円（期限 令和11年6月14日）。開始（令和8年6月15日）から期限までは2年と364日で、1年未満を切り捨てて2年。開始の時の法定利率年3%による2年分の利息6万円に相当する部分が劣後的破産債権、94万円が一般破産債権（法99条1項2号）。配当可能額200万円を一般400万円に50%。劣後的破産債権には回らない',
      input: {
        meta: meta(),
        creditors: [cr('o', '株式会社O'), cr('p', 'P商事株式会社')],
        filings: [
          { no: 1, creditorId: 'o', branches: [{ branch: 1, type: '貸付金（無利息。期限令和11年6月14日）のうち一般部分', filed: 940000, nature: 'B' }, { branch: 2, type: '同・劣後部分（法99条1項2号）', filed: 60000, nature: 'C' }] },
          { no: 2, creditorId: 'p', branches: [{ branch: 1, type: '売掛金', filed: 3060000, nature: 'B' }] },
        ],
        rounds: [{ kind: 'final', date: '2026-11-20', fund: 2000000 }],
      },
      expect: {
        amount: { '1-1': 470000, '1-2': 0, '2-1': 1530000 },
        rates: { B: '50.0000%' },
        residual: 0,
      },
    },
  ];

  // 設例の分類（画面の「設例から選ぶ」と docs/設例の計算過程.md の目次で使う）。複数の論点にわたる設例は、関係する分類のそれぞれに載せる
  HB.EXAMPLE_GROUPS = [
    ['配当表の書式・配当可能額・配当率と端数', ['ex1', 'ex2', 'ex9']],
    ['財団債権と破産債権の区分（租税・給料・退職手当・子の監護の費用）', ['ex1', 'ex18', 'ex23', 'ex24']],
    ['優先的破産債権の順位・劣後的破産債権', ['ex2', 'ex16', 'ex18', 'ex24', 'ex25']],
    ['債権調査と確定（取下げ・異議・有名義債権・名義変更・相殺）', ['ex9', 'ex10', 'ex15', 'ex19', 'ex21']],
    ['別除権付債権・根抵当権・停止条件付債権・解除条件付債権', ['ex3', 'ex5', 'ex9', 'ex12']],
    ['1000円未満の配当', ['ex4', 'ex7', 'ex13']],
    ['中間配当・寄託・供託', ['ex5', 'ex10', 'ex11', 'ex12', 'ex13']],
    ['既に受けた弁済との調整（101条・109条）・開始時現存額主義', ['ex6', 'ex15', 'ex17', 'ex20']],
    ['追加配当', ['ex7']],
    ['簡易分配（和解契約方式・101条の弁済許可）', ['ex20']],
    ['財団債権の按分弁済・機構の立替払', ['ex8', 'ex14', 'ex22']],
    ['債権者申立て（予納金・申立ての費用・包括的禁止命令）', ['ex8', 'ex21', 'ex22', 'ex23']],
    ['区分の補助計算・機構の立替払の欄を使う設例', ['ex1', 'ex14', 'ex18', 'ex23', 'ex24', 'ex25']],
  ];
  for (const [g, ids] of HB.EXAMPLE_GROUPS) for (const id of ids) { const e = HB.EXAMPLES.find((x) => x.id === id); if (e) (e.groups = e.groups || []).push(g); }
})(typeof window !== 'undefined' ? window : globalThis);
