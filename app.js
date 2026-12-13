(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));

  const REPO = "jiawenlee297-sggg/krw-rates-desk";
  const WORKFLOW = "refresh.yml";
  const LS_CSV = "krw-desk-csv-v2";
  const LS_THEME = "krw-desk-theme-v2";
  const LS_PAT = "krw-desk-pat-v2";
  const LS_REG = "apac-desk-region-v1";

  // ---------- App State
  let D = null;
  let S = {};
  let activeRegion = "krw"; // krw | sgd
  let activeView = "brief";
  let lbMode = 252; // trading days, 0 = all, 'custom' = dateFrom..dateTo
  let dateFrom = "";
  let dateTo = "";
  let briefCurveView = "curves"; // curves | ust | shifts
  let fullCurveView = "all"; // krw: all|ktb|irs|ccs|krus ; sgd: all|sgs|sgois|sgus|krsg
  let curveCompareDays = new Set([7, 30, 90]); // multi-select: 1, 7, 30, 90, 180, 365
  let curveCustomDate = "";
  let newsCat = "All";
  let wireExpanded = false;

  // RV Workbench state
  let rvMode = "tenor"; // tenor | fly | xasset
  let rvCurve = "KTB";
  let rvLegA = "3Y";
  let rvLegB = "10Y";
  let rvFlyLegs = ["2Y", "5Y", "10Y"];
  let rvXType = "bs"; // krw: bs|asw|basis|krus|carry|krsg ; sgd: bs|sgus|oisus|carry|krsg|asw|basis
  let rvXTenor = "5Y";
  let rvFlipped = false;
  let rvShowMA = false;
  let rvCatFilter = "All";
  let rvSortCol = "z";
  let rvSortDir = -1;
  let rvSelectedScreenerId = null;

  // Correlation state
  let corrY = "KTB10Y";
  let corrX = "UST10Y";

  // Trade Ideas state
  let ideasCatFilter = "All";
  let cachedIdeas = [];

  const NAMES = {
    // KRW
    KTB1Y: "KTB 1Y", KTB2Y: "KTB 2Y", KTB3Y: "KTB 3Y", KTB5Y: "KTB 5Y",
    KTB7Y: "KTB 7Y", KTB10Y: "KTB 10Y", KTB15Y: "KTB 15Y", KTB20Y: "KTB 20Y", KTB30Y: "KTB 30Y",
    IRS1Y: "IRS 1Y", IRS2Y: "IRS 2Y", IRS3Y: "IRS 3Y", IRS4Y: "IRS 4Y",
    IRS5Y: "IRS 5Y", IRS7Y: "IRS 7Y", IRS10Y: "IRS 10Y", IRS12Y: "IRS 12Y",
    IRS15Y: "IRS 15Y", IRS20Y: "IRS 20Y", IRS30Y: "IRS 30Y",
    CCS1Y: "CCS 1Y", CCS2Y: "CCS 2Y", CCS3Y: "CCS 3Y", CCS4Y: "CCS 4Y",
    CCS5Y: "CCS 5Y", CCS7Y: "CCS 7Y", CCS10Y: "CCS 10Y", CCS12Y: "CCS 12Y",
    CCS15Y: "CCS 15Y", CCS20Y: "CCS 20Y", CCS30Y: "CCS 30Y",
    CD91: "CD 91D", CP91: "CP 91D", MSB1Y: "MSB 1Y", MSB2Y: "MSB 2Y", CORP3Y: "Corp 3Y AA-",
    CALL: "Call O/N",
    KTBF3Y: "KTBF 3Y", KTBF10Y: "KTBF 10Y",
    USDKRW: "USDKRW", KOSPI: "KOSPI",
    // SGD
    SGS6M: "SGS 6M", SGS1Y: "SGS 1Y", SGS2Y: "SGS 2Y", SGS5Y: "SGS 5Y",
    SGS7Y: "SGS 7Y", SGS10Y: "SGS 10Y", SGS15Y: "SGS 15Y", SGS20Y: "SGS 20Y",
    SGS30Y: "SGS 30Y", SGS50Y: "SGS 50Y",
    SGOIS6M: "OIS 6M", SGOIS1Y: "OIS 1Y", SGOIS2Y: "OIS 2Y", SGOIS3Y: "OIS 3Y",
    SGOIS4Y: "OIS 4Y", SGOIS5Y: "OIS 5Y", SGOIS7Y: "OIS 7Y", SGOIS10Y: "OIS 10Y",
    SGOIS15Y: "OIS 15Y", SGOIS20Y: "OIS 20Y", SGOIS30Y: "OIS 30Y",
    SGDCCS1Y: "SGD CCS 1Y", SGDCCS2Y: "SGD CCS 2Y", SGDCCS3Y: "SGD CCS 3Y",
    SGDCCS5Y: "SGD CCS 5Y", SGDCCS7Y: "SGD CCS 7Y", SGDCCS10Y: "SGD CCS 10Y",
    SGDCCS15Y: "SGD CCS 15Y", SGDCCS20Y: "SGD CCS 20Y", SGDCCS30Y: "SGD CCS 30Y",
    SORA: "SORA O/N", SORA1M: "SORA 1M", SORA3M: "SORA 3M", SORA6M: "SORA 6M",
    USDSGD: "USDSGD", STI: "STI",
    // Global / USD
    UST3M: "UST 3M", UST1Y: "UST 1Y", UST2Y: "UST 2Y", UST3Y: "UST 3Y",
    UST5Y: "UST 5Y", UST7Y: "UST 7Y", UST10Y: "UST 10Y", UST20Y: "UST 20Y", UST30Y: "UST 30Y",
    SOFR: "SOFR O/N", SOFR30: "SOFR 30D", SOFR90: "SOFR 90D",
    DXY: "DXY",
  };
  const nm = (k) => NAMES[k] || k;

  const TENOR_ORDER = ["6M", "1Y", "2Y", "3Y", "4Y", "5Y", "7Y", "10Y", "12Y", "15Y", "20Y", "30Y", "50Y"];
  const BRIEF_TENORS = ["1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "15Y", "20Y", "30Y"];
  const tenorNum = (t) => {
    if (!t) return 0;
    if (t.endsWith("M")) return (parseFloat(t) || 0) / 12;
    return parseFloat(t) || 0;
  };
  const CURVE_LABELS = { KTB: "KTB", IRS: "KRW IRS", CCS: "KRW CCS", SGS: "SGS", SGOIS: "SORA OIS", SGDCCS: "SGD CCS", UST: "UST" };
  const curveLbl = (c) => CURVE_LABELS[c] || c;

  const CORR_ASSETS_BY_REG = {
    krw: [
      ["KOSPI", "pct"], ["USDKRW", "pct"], ["KTBF3Y", "pct"], ["KTBF10Y", "pct"],
      ["KTB3Y", "bp"], ["KTB10Y", "bp"], ["IRS5Y", "bp"], ["CCS5Y", "bp"],
      ["UST2Y", "bp"], ["UST10Y", "bp"], ["SOFR", "bp"], ["DXY", "pct"],
      ["SGS10Y", "bp"], ["USDSGD", "pct"],
    ],
    sgd: [
      ["STI", "pct"], ["USDSGD", "pct"], ["SGS2Y", "bp"], ["SGS5Y", "bp"],
      ["SGS10Y", "bp"], ["SGS30Y", "bp"], ["SGOIS2Y", "bp"], ["SGOIS5Y", "bp"],
      ["SGOIS10Y", "bp"], ["SORA", "bp"], ["UST2Y", "bp"], ["UST10Y", "bp"],
      ["SOFR", "bp"], ["DXY", "pct"], ["KTB10Y", "bp"], ["USDKRW", "pct"],
    ],
  };
  const getCorrAssets = () => CORR_ASSETS_BY_REG[activeRegion];

  // Shared APAC Cross-Market RV (KRW vs SGD)
  const RV_APAC_XMKT = [
    { id: "krsg2", cat: "KRW vs SGD", t: "krsg", ten: "2Y", n: "KTB 2Y − SGS 2Y", legs: [["KTB2Y", 1], ["SGS2Y", -1]] },
    { id: "krsg5", cat: "KRW vs SGD", t: "krsg", ten: "5Y", n: "KTB 5Y − SGS 5Y", legs: [["KTB5Y", 1], ["SGS5Y", -1]] },
    { id: "krsg10", cat: "KRW vs SGD", t: "krsg", ten: "10Y", n: "KTB 10Y − SGS 10Y", legs: [["KTB10Y", 1], ["SGS10Y", -1]] },
    { id: "krsg20", cat: "KRW vs SGD", t: "krsg", ten: "20Y", n: "KTB 20Y − SGS 20Y", legs: [["KTB20Y", 1], ["SGS20Y", -1]] },
    { id: "krsg30", cat: "KRW vs SGD", t: "krsg", ten: "30Y", n: "KTB 30Y − SGS 30Y", legs: [["KTB30Y", 1], ["SGS30Y", -1]] },
    { id: "irsois5", cat: "KRW vs SGD", t: "irsois", ten: "5Y", n: "KRW 5Y IRS − SGD 5Y OIS", legs: [["IRS5Y", 1], ["SGOIS5Y", -1]] },
    { id: "irsois10", cat: "KRW vs SGD", t: "irsois", ten: "10Y", n: "KRW 10Y IRS − SGD 10Y OIS", legs: [["IRS10Y", 1], ["SGOIS10Y", -1]] },
  ];

  // Canonical RV Universes by Region
  const RV_UNIVERSE_BY_REG = {
    krw: [
      // KTB curve & flies
      { id: "ktb1s3s", cat: "Curve", t: "curve", ins: "KTB", lo: "1Y", hi: "3Y", n: "KTB 1s3s", legs: [["KTB3Y", 1], ["KTB1Y", -1]] },
      { id: "ktb2s5s", cat: "Curve", t: "curve", ins: "KTB", lo: "2Y", hi: "5Y", n: "KTB 2s5s", legs: [["KTB5Y", 1], ["KTB2Y", -1]] },
      { id: "ktb2s10s", cat: "Curve", t: "curve", ins: "KTB", lo: "2Y", hi: "10Y", n: "KTB 2s10s", legs: [["KTB10Y", 1], ["KTB2Y", -1]] },
      { id: "ktb3s10s", cat: "Curve", t: "curve", ins: "KTB", lo: "3Y", hi: "10Y", n: "KTB 3s10s", legs: [["KTB10Y", 1], ["KTB3Y", -1]] },
      { id: "ktb5s10s", cat: "Curve", t: "curve", ins: "KTB", lo: "5Y", hi: "10Y", n: "KTB 5s10s", legs: [["KTB10Y", 1], ["KTB5Y", -1]] },
      { id: "ktb10s20s", cat: "Curve", t: "curve", ins: "KTB", lo: "10Y", hi: "20Y", n: "KTB 10s20s", legs: [["KTB20Y", 1], ["KTB10Y", -1]] },
      { id: "ktb10s30s", cat: "Curve", t: "curve", ins: "KTB", lo: "10Y", hi: "30Y", n: "KTB 10s30s", legs: [["KTB30Y", 1], ["KTB10Y", -1]] },
      { id: "ktb2510", cat: "Curve", t: "fly", ins: "KTB", n: "KTB 2s5s10s Fly", legs: [["KTB5Y", 2], ["KTB2Y", -1], ["KTB10Y", -1]] },
      { id: "ktb3510", cat: "Curve", t: "fly", ins: "KTB", n: "KTB 3s5s10s Fly", legs: [["KTB5Y", 2], ["KTB3Y", -1], ["KTB10Y", -1]] },
      // IRS & CCS curves
      { id: "irs1s3s", cat: "Curve", t: "curve", ins: "IRS", lo: "1Y", hi: "3Y", n: "IRS 1s3s", legs: [["IRS3Y", 1], ["IRS1Y", -1]] },
      { id: "irs1s5s", cat: "Curve", t: "curve", ins: "IRS", lo: "1Y", hi: "5Y", n: "IRS 1s5s", legs: [["IRS5Y", 1], ["IRS1Y", -1]] },
      { id: "irs2s10s", cat: "Curve", t: "curve", ins: "IRS", lo: "2Y", hi: "10Y", n: "IRS 2s10s", legs: [["IRS10Y", 1], ["IRS2Y", -1]] },
      { id: "irs5s10s", cat: "Curve", t: "curve", ins: "IRS", lo: "5Y", hi: "10Y", n: "IRS 5s10s", legs: [["IRS10Y", 1], ["IRS5Y", -1]] },
      { id: "irs10s20s", cat: "Curve", t: "curve", ins: "IRS", lo: "10Y", hi: "20Y", n: "IRS 10s20s", legs: [["IRS20Y", 1], ["IRS10Y", -1]] },
      { id: "irs2510", cat: "Curve", t: "fly", ins: "IRS", n: "IRS 2s5s10s Fly", legs: [["IRS5Y", 2], ["IRS2Y", -1], ["IRS10Y", -1]] },
      { id: "ccs1s5s", cat: "Curve", t: "curve", ins: "CCS", lo: "1Y", hi: "5Y", n: "CCS 1s5s", legs: [["CCS5Y", 1], ["CCS1Y", -1]] },
      { id: "ccs2s10s", cat: "Curve", t: "curve", ins: "CCS", lo: "2Y", hi: "10Y", n: "CCS 2s10s", legs: [["CCS10Y", 1], ["CCS2Y", -1]] },
      { id: "ccs5s10s", cat: "Curve", t: "curve", ins: "CCS", lo: "5Y", hi: "10Y", n: "CCS 5s10s", legs: [["CCS10Y", 1], ["CCS5Y", -1]] },
      { id: "ccs10s20s", cat: "Curve", t: "curve", ins: "CCS", lo: "10Y", hi: "20Y", n: "CCS 10s20s", legs: [["CCS20Y", 1], ["CCS10Y", -1]] },
      // Bond-Swap Spreads (IRS - KTB)
      { id: "bs1", cat: "Bond-Swap", t: "bs", ten: "1Y", n: "Bond-Swap 1Y (IRS−KTB)", legs: [["IRS1Y", 1], ["KTB1Y", -1]] },
      { id: "bs2", cat: "Bond-Swap", t: "bs", ten: "2Y", n: "Bond-Swap 2Y (IRS−KTB)", legs: [["IRS2Y", 1], ["KTB2Y", -1]] },
      { id: "bs3", cat: "Bond-Swap", t: "bs", ten: "3Y", n: "Bond-Swap 3Y (IRS−KTB)", legs: [["IRS3Y", 1], ["KTB3Y", -1]] },
      { id: "bs5", cat: "Bond-Swap", t: "bs", ten: "5Y", n: "Bond-Swap 5Y (IRS−KTB)", legs: [["IRS5Y", 1], ["KTB5Y", -1]] },
      { id: "bs10", cat: "Bond-Swap", t: "bs", ten: "10Y", n: "Bond-Swap 10Y (IRS−KTB)", legs: [["IRS10Y", 1], ["KTB10Y", -1]] },
      { id: "bs20", cat: "Bond-Swap", t: "bs", ten: "20Y", n: "Bond-Swap 20Y (IRS−KTB)", legs: [["IRS20Y", 1], ["KTB20Y", -1]] },
      { id: "bs30", cat: "Bond-Swap", t: "bs", ten: "30Y", n: "Bond-Swap 30Y (IRS−KTB)", legs: [["IRS30Y", 1], ["KTB30Y", -1]] },
      // Asset-Swap Spreads (KTB - CCS)
      { id: "asw1", cat: "Asset-Swap", t: "asw", ten: "1Y", n: "Asset-Swap 1Y (KTB−CCS)", legs: [["KTB1Y", 1], ["CCS1Y", -1]] },
      { id: "asw2", cat: "Asset-Swap", t: "asw", ten: "2Y", n: "Asset-Swap 2Y (KTB−CCS)", legs: [["KTB2Y", 1], ["CCS2Y", -1]] },
      { id: "asw3", cat: "Asset-Swap", t: "asw", ten: "3Y", n: "Asset-Swap 3Y (KTB−CCS)", legs: [["KTB3Y", 1], ["CCS3Y", -1]] },
      { id: "asw5", cat: "Asset-Swap", t: "asw", ten: "5Y", n: "Asset-Swap 5Y (KTB−CCS)", legs: [["KTB5Y", 1], ["CCS5Y", -1]] },
      { id: "asw10", cat: "Asset-Swap", t: "asw", ten: "10Y", n: "Asset-Swap 10Y (KTB−CCS)", legs: [["KTB10Y", 1], ["CCS10Y", -1]] },
      { id: "asw20", cat: "Asset-Swap", t: "asw", ten: "20Y", n: "Asset-Swap 20Y (KTB−CCS)", legs: [["KTB20Y", 1], ["CCS20Y", -1]] },
      { id: "asw30", cat: "Asset-Swap", t: "asw", ten: "30Y", n: "Asset-Swap 30Y (KTB−CCS)", legs: [["KTB30Y", 1], ["CCS30Y", -1]] },
      // Cross-Currency Swap Basis (CCS - IRS)
      { id: "basis1", cat: "Basis", t: "basis", ten: "1Y", n: "Basis 1Y (CCS−IRS)", legs: [["CCS1Y", 1], ["IRS1Y", -1]] },
      { id: "basis2", cat: "Basis", t: "basis", ten: "2Y", n: "Basis 2Y (CCS−IRS)", legs: [["CCS2Y", 1], ["IRS2Y", -1]] },
      { id: "basis3", cat: "Basis", t: "basis", ten: "3Y", n: "Basis 3Y (CCS−IRS)", legs: [["CCS3Y", 1], ["IRS3Y", -1]] },
      { id: "basis5", cat: "Basis", t: "basis", ten: "5Y", n: "Basis 5Y (CCS−IRS)", legs: [["CCS5Y", 1], ["IRS5Y", -1]] },
      { id: "basis7", cat: "Basis", t: "basis", ten: "7Y", n: "Basis 7Y (CCS−IRS)", legs: [["CCS7Y", 1], ["IRS7Y", -1]] },
      { id: "basis10", cat: "Basis", t: "basis", ten: "10Y", n: "Basis 10Y (CCS−IRS)", legs: [["CCS10Y", 1], ["IRS10Y", -1]] },
      { id: "basis15", cat: "Basis", t: "basis", ten: "15Y", n: "Basis 15Y (CCS−IRS)", legs: [["CCS15Y", 1], ["IRS15Y", -1]] },
      { id: "basis20", cat: "Basis", t: "basis", ten: "20Y", n: "Basis 20Y (CCS−IRS)", legs: [["CCS20Y", 1], ["IRS20Y", -1]] },
      { id: "basis30", cat: "Basis", t: "basis", ten: "30Y", n: "Basis 30Y (CCS−IRS)", legs: [["CCS30Y", 1], ["IRS30Y", -1]] },
      // Cross-Market & Carry
      { id: "krus2", cat: "Cross-Mkt", t: "krus", ten: "2Y", n: "KTB 2Y − UST 2Y", legs: [["KTB2Y", 1], ["UST2Y", -1]] },
      { id: "krus5", cat: "Cross-Mkt", t: "krus", ten: "5Y", n: "KTB 5Y − UST 5Y", legs: [["KTB5Y", 1], ["UST5Y", -1]] },
      { id: "krus10", cat: "Cross-Mkt", t: "krus", ten: "10Y", n: "KTB 10Y − UST 10Y", legs: [["KTB10Y", 1], ["UST10Y", -1]] },
      { id: "krus20", cat: "Cross-Mkt", t: "krus", ten: "20Y", n: "KTB 20Y − UST 20Y", legs: [["KTB20Y", 1], ["UST20Y", -1]] },
      { id: "krus30", cat: "Cross-Mkt", t: "krus", ten: "30Y", n: "KTB 30Y − UST 30Y", legs: [["KTB30Y", 1], ["UST30Y", -1]] },
      { id: "carry3", cat: "Cross-Mkt", t: "carry", ten: "3Y", n: "KTB 3Y − CD 91D (Carry)", legs: [["KTB3Y", 1], ["CD91", -1]] },
      { id: "carryirs1", cat: "Cross-Mkt", t: "carry", ten: "1Y", n: "IRS 1Y − CD 91D", legs: [["IRS1Y", 1], ["CD91", -1]] },
      { id: "credit3", cat: "Cross-Mkt", t: "credit", ten: "3Y", n: "Corp 3Y AA− − KTB 3Y", legs: [["CORP3Y", 1], ["KTB3Y", -1]] },
      ...RV_APAC_XMKT,
    ],
    sgd: [
      // SGS curve & flies
      { id: "sgs1s2s", cat: "Curve", t: "curve", ins: "SGS", lo: "1Y", hi: "2Y", n: "SGS 1s2s", legs: [["SGS2Y", 1], ["SGS1Y", -1]] },
      { id: "sgs2s5s", cat: "Curve", t: "curve", ins: "SGS", lo: "2Y", hi: "5Y", n: "SGS 2s5s", legs: [["SGS5Y", 1], ["SGS2Y", -1]] },
      { id: "sgs2s10s", cat: "Curve", t: "curve", ins: "SGS", lo: "2Y", hi: "10Y", n: "SGS 2s10s", legs: [["SGS10Y", 1], ["SGS2Y", -1]] },
      { id: "sgs5s10s", cat: "Curve", t: "curve", ins: "SGS", lo: "5Y", hi: "10Y", n: "SGS 5s10s", legs: [["SGS10Y", 1], ["SGS5Y", -1]] },
      { id: "sgs5s20s", cat: "Curve", t: "curve", ins: "SGS", lo: "5Y", hi: "20Y", n: "SGS 5s20s", legs: [["SGS20Y", 1], ["SGS5Y", -1]] },
      { id: "sgs10s20s", cat: "Curve", t: "curve", ins: "SGS", lo: "10Y", hi: "20Y", n: "SGS 10s20s", legs: [["SGS20Y", 1], ["SGS10Y", -1]] },
      { id: "sgs10s30s", cat: "Curve", t: "curve", ins: "SGS", lo: "10Y", hi: "30Y", n: "SGS 10s30s", legs: [["SGS30Y", 1], ["SGS10Y", -1]] },
      { id: "sgs20s30s", cat: "Curve", t: "curve", ins: "SGS", lo: "20Y", hi: "30Y", n: "SGS 20s30s", legs: [["SGS30Y", 1], ["SGS20Y", -1]] },
      { id: "sgs2510", cat: "Curve", t: "fly", ins: "SGS", n: "SGS 2s5s10s Fly", legs: [["SGS5Y", 2], ["SGS2Y", -1], ["SGS10Y", -1]] },
      { id: "sgs51020", cat: "Curve", t: "fly", ins: "SGS", n: "SGS 5s10s20s Fly", legs: [["SGS10Y", 2], ["SGS5Y", -1], ["SGS20Y", -1]] },
      { id: "sgs102030", cat: "Curve", t: "fly", ins: "SGS", n: "SGS 10s20s30s Fly", legs: [["SGS20Y", 2], ["SGS10Y", -1], ["SGS30Y", -1]] },
      // SORA OIS curve & flies
      { id: "ois1s3s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "1Y", hi: "3Y", n: "OIS 1s3s", legs: [["SGOIS3Y", 1], ["SGOIS1Y", -1]] },
      { id: "ois2s5s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "2Y", hi: "5Y", n: "OIS 2s5s", legs: [["SGOIS5Y", 1], ["SGOIS2Y", -1]] },
      { id: "ois2s10s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "2Y", hi: "10Y", n: "OIS 2s10s", legs: [["SGOIS10Y", 1], ["SGOIS2Y", -1]] },
      { id: "ois5s10s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "5Y", hi: "10Y", n: "OIS 5s10s", legs: [["SGOIS10Y", 1], ["SGOIS5Y", -1]] },
      { id: "ois10s20s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "10Y", hi: "20Y", n: "OIS 10s20s", legs: [["SGOIS20Y", 1], ["SGOIS10Y", -1]] },
      { id: "ois10s30s", cat: "Curve", t: "curve", ins: "SGOIS", lo: "10Y", hi: "30Y", n: "OIS 10s30s", legs: [["SGOIS30Y", 1], ["SGOIS10Y", -1]] },
      { id: "ois2510", cat: "Curve", t: "fly", ins: "SGOIS", n: "OIS 2s5s10s Fly", legs: [["SGOIS5Y", 2], ["SGOIS2Y", -1], ["SGOIS10Y", -1]] },
      // Bond-Swap Spreads (SORA OIS - SGS)
      { id: "sgbs1", cat: "Bond-Swap", t: "bs", ten: "1Y", n: "Bond-Swap 1Y (OIS−SGS)", legs: [["SGOIS1Y", 1], ["SGS1Y", -1]] },
      { id: "sgbs2", cat: "Bond-Swap", t: "bs", ten: "2Y", n: "Bond-Swap 2Y (OIS−SGS)", legs: [["SGOIS2Y", 1], ["SGS2Y", -1]] },
      { id: "sgbs5", cat: "Bond-Swap", t: "bs", ten: "5Y", n: "Bond-Swap 5Y (OIS−SGS)", legs: [["SGOIS5Y", 1], ["SGS5Y", -1]] },
      { id: "sgbs10", cat: "Bond-Swap", t: "bs", ten: "10Y", n: "Bond-Swap 10Y (OIS−SGS)", legs: [["SGOIS10Y", 1], ["SGS10Y", -1]] },
      { id: "sgbs15", cat: "Bond-Swap", t: "bs", ten: "15Y", n: "Bond-Swap 15Y (OIS−SGS)", legs: [["SGOIS15Y", 1], ["SGS15Y", -1]] },
      { id: "sgbs20", cat: "Bond-Swap", t: "bs", ten: "20Y", n: "Bond-Swap 20Y (OIS−SGS)", legs: [["SGOIS20Y", 1], ["SGS20Y", -1]] },
      { id: "sgbs30", cat: "Bond-Swap", t: "bs", ten: "30Y", n: "Bond-Swap 30Y (OIS−SGS)", legs: [["SGOIS30Y", 1], ["SGS30Y", -1]] },
      // Optional Desk CSV SGD CCS spreads (auto-populated if SGDCCS* loaded)
      { id: "sgasw5", cat: "Asset-Swap", t: "asw", ten: "5Y", n: "Asset-Swap 5Y (SGS−CCS)", legs: [["SGS5Y", 1], ["SGDCCS5Y", -1]] },
      { id: "sgasw10", cat: "Asset-Swap", t: "asw", ten: "10Y", n: "Asset-Swap 10Y (SGS−CCS)", legs: [["SGS10Y", 1], ["SGDCCS10Y", -1]] },
      { id: "sgbasis5", cat: "Basis", t: "basis", ten: "5Y", n: "Basis 5Y (CCS−OIS)", legs: [["SGDCCS5Y", 1], ["SGOIS5Y", -1]] },
      { id: "sgbasis10", cat: "Basis", t: "basis", ten: "10Y", n: "Basis 10Y (CCS−OIS)", legs: [["SGDCCS10Y", 1], ["SGOIS10Y", -1]] },
      // Cross-Market (SGS - UST, OIS - UST) & SORA Carry
      { id: "sgus2", cat: "Cross-Mkt", t: "sgus", ten: "2Y", n: "SGS 2Y − UST 2Y", legs: [["SGS2Y", 1], ["UST2Y", -1]] },
      { id: "sgus5", cat: "Cross-Mkt", t: "sgus", ten: "5Y", n: "SGS 5Y − UST 5Y", legs: [["SGS5Y", 1], ["UST5Y", -1]] },
      { id: "sgus10", cat: "Cross-Mkt", t: "sgus", ten: "10Y", n: "SGS 10Y − UST 10Y", legs: [["SGS10Y", 1], ["UST10Y", -1]] },
      { id: "sgus20", cat: "Cross-Mkt", t: "sgus", ten: "20Y", n: "SGS 20Y − UST 20Y", legs: [["SGS20Y", 1], ["UST20Y", -1]] },
      { id: "sgus30", cat: "Cross-Mkt", t: "sgus", ten: "30Y", n: "SGS 30Y − UST 30Y", legs: [["SGS30Y", 1], ["UST30Y", -1]] },
      { id: "oisus5", cat: "Cross-Mkt", t: "oisus", ten: "5Y", n: "SORA OIS 5Y − UST 5Y", legs: [["SGOIS5Y", 1], ["UST5Y", -1]] },
      { id: "oisus10", cat: "Cross-Mkt", t: "oisus", ten: "10Y", n: "SORA OIS 10Y − UST 10Y", legs: [["SGOIS10Y", 1], ["UST10Y", -1]] },
      { id: "sgcarry2", cat: "Cross-Mkt", t: "carry", ten: "2Y", n: "SGS 2Y − SORA (Carry)", legs: [["SGS2Y", 1], ["SORA", -1]] },
      { id: "sgcarry5", cat: "Cross-Mkt", t: "carry", ten: "5Y", n: "SGS 5Y − SORA (Carry)", legs: [["SGS5Y", 1], ["SORA", -1]] },
      { id: "sgcarryois1", cat: "Cross-Mkt", t: "carry", ten: "1Y", n: "OIS 1Y − SORA", legs: [["SGOIS1Y", 1], ["SORA", -1]] },
      ...RV_APAC_XMKT,
    ],
  };
  const getRvUniverse = () => RV_UNIVERSE_BY_REG[activeRegion];

  // ---------- Window Slicing & Math Utilities
  function sliceWindow(pts) {
    if (!pts || !pts.length) return [];
    if (lbMode === "custom") {
      return pts.filter(([d]) => (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo));
    }
    if (!lbMode || lbMode <= 0) return pts;
    return pts.slice(-lbMode);
  }

  function chartSlice(pts) {
    if (!pts || !pts.length) return [];
    if (lbMode === "custom") {
      return pts.filter(([d]) => !dateFrom || d >= dateFrom);
    }
    if (!lbMode || lbMode <= 0) return pts;
    return pts.slice(-lbMode);
  }

  function lbLabel() {
    if (lbMode === "custom") return `${dateFrom || "start"} → ${dateTo || "latest"}`;
    const m = { 21: "1M", 63: "3M", 126: "6M", 252: "1Y", 504: "2Y", 0: "All" };
    return m[lbMode] || `${lbMode}D`;
  }

  function computeLinearSpread(legs) {
    // legs: [[key, weight], ...] -> returns [[date, bp], ...]
    const valid = legs.filter(([k, w]) => k && w !== 0 && S[k]?.data?.length);
    if (valid.length !== legs.length || !valid.length) return null;
    const maps = valid.map(([k, w]) => ({ w, m: new Map(S[k].data) }));
    const dates = S[valid[0][0]].data.map((p) => p[0]);
    const out = [];
    for (const d of dates) {
      let ok = true, sum = 0;
      for (const { w, m } of maps) {
        if (!m.has(d)) { ok = false; break; }
        sum += w * m.get(d);
      }
      if (ok) out.push([d, +(sum * 100).toFixed(2)]);
    }
    return out;
  }

  function calcRSI(vals, period = 14) {
    if (vals.length <= period) return 50;
    let gains = 0, losses = 0;
    for (let i = vals.length - period; i < vals.length; i++) {
      const diff = vals[i] - vals[i - 1];
      if (diff > 0) gains += diff;
      else losses -= diff;
    }
    if (losses === 0) return 100;
    const rs = (gains / period) / (losses / period);
    return 100 - 100 / (1 + rs);
  }

  function calcHalfLife(vals) {
    // Ornstein-Uhlenbeck AR(1) on Δy_t = a + b * y_{t-1}
    const n = vals.length - 1;
    if (n < 20) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const x = vals[i], y = vals[i + 1] - vals[i];
      sx += x; sy += y; sxx += x * x; sxy += x * y;
    }
    const denom = n * sxx - sx * sx;
    if (!denom) return null;
    const b = (n * sxy - sx * sy) / denom;
    if (b >= -0.001 || b <= -1.9) return null;
    const hl = -Math.log(2) / Math.log(1 + b);
    return hl > 0 && hl < 400 ? hl : null;
  }

  function rollingMA(pts, n) {
    const out = [];
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      sum += pts[i][1];
      if (i >= n) sum -= pts[i - n][1];
      if (i >= n - 1) out.push([pts[i][0], +(sum / n).toFixed(2)]);
    }
    return out;
  }

  function analyzeSpread(pts) {
    if (!pts || pts.length < 15) return null;
    const w0 = sliceWindow(pts);
    const w = w0.length >= 12 ? w0 : pts.slice(-Math.min(pts.length, 20));
    const vals = w.map((p) => p[1]);
    const allVals = pts.map((p) => p[1]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length - 1));
    const last = pts[pts.length - 1][1];
    const z = sd ? (last - mean) / sd : 0;
    const z5 = pts.length > 5 && sd ? (pts[pts.length - 6][1] - mean) / sd : z;
    const pct = (vals.filter((x) => x <= last).length / vals.length) * 100;
    const back = (k) => (pts.length > k ? last - pts[pts.length - 1 - k][1] : null);
    const rsi = calcRSI(allVals, 14);
    const hl = calcHalfLife(vals);

    // 20D moving average
    const ma20 = allVals.length >= 20 ? allVals.slice(-20).reduce((a, b) => a + b, 0) / 20 : mean;
    const ma60 = allVals.length >= 60 ? allVals.slice(-60).reduce((a, b) => a + b, 0) / 60 : mean;

    // Historical 20D reversion hit-rate from ±1.75σ breaches
    let hits = 0, tot = 0;
    if (sd > 0) {
      for (let i = 0; i < vals.length - 20; i++) {
        const zi = (vals[i] - mean) / sd;
        if (Math.abs(zi) >= 1.75 && (i === 0 || Math.abs((vals[i - 1] - mean) / sd) < 1.75)) {
          tot++;
          for (let j = i + 1; j <= i + 20; j++) {
            if (Math.abs((vals[j] - mean) / sd) <= 0.75) { hits++; break; }
          }
        }
      }
    }

    return {
      w, mean, sd, last, z, z5, pct,
      d1: back(1), d5: back(5), d20: back(20),
      rsi, hl, ma20, ma60,
      rev: tot ? hits / tot : null, tot,
      p1: mean + sd, m1: mean - sd,
      p2: mean + 2 * sd, m2: mean - 2 * sd,
    };
  }

  function quickBacktest(pts, win = 60, entryZ = 1.75, exitZ = 0.4, stopZ = 3.2, maxHold = 25, cost = 0.8) {
    if (!pts || pts.length <= win + 15) return null;
    let pos = 0, entryPx = 0, hold = 0, cum = 0;
    const trades = [], daily = [];
    for (let i = win; i < pts.length; i++) {
      const sl = pts.slice(i - win, i);
      const m = sl.reduce((a, b) => a + b[1], 0) / win;
      const sd = Math.sqrt(sl.reduce((a, b) => a + (b[1] - m) ** 2, 0) / (win - 1)) || 1e-6;
      const px = pts[i][1], prev = pts[i - 1][1], z = (px - m) / sd;
      let dm = 0;
      if (pos !== 0) {
        dm = pos * (px - prev);
        cum += dm;
        hold++;
        const hitT = (pos === -1 && z <= exitZ) || (pos === 1 && z >= -exitZ);
        const hitS = (pos === -1 && z >= stopZ) || (pos === 1 && z <= -stopZ);
        if (hitT || hitS || hold >= maxHold || i === pts.length - 1) {
          cum -= cost;
          dm -= cost;
          trades.push({ pnl: pos * (px - entryPx) - cost, hold });
          pos = 0; hold = 0;
        }
      } else {
        if (z >= entryZ) { pos = -1; entryPx = px; hold = 0; }
        else if (z <= -entryZ) { pos = 1; entryPx = px; hold = 0; }
      }
      daily.push(dm);
    }
    if (!trades.length) return { n: 0, winRate: 0, avgPnl: 0, avgHold: 0, sharpe: 0, totalPnl: 0 };
    const wins = trades.filter((t) => t.pnl > 0).length;
    const dm = daily.reduce((a, b) => a + b, 0) / daily.length;
    const dsd = Math.sqrt(daily.reduce((a, b) => a + (b - dm) ** 2, 0) / Math.max(1, daily.length - 1));
    return {
      n: trades.length,
      winRate: (wins / trades.length) * 100,
      avgPnl: trades.reduce((a, t) => a + t.pnl, 0) / trades.length,
      avgHold: trades.reduce((a, t) => a + t.hold, 0) / trades.length,
      sharpe: dsd ? (dm / dsd) * Math.sqrt(252) : 0,
      totalPnl: cum,
    };
  }

  function nearestVal(pts, daysAgo) {
    if (!pts || !pts.length) return null;
    if (daysAgo === 1) return pts.length > 1 ? pts[pts.length - 2][1] : null;
    const target = Date.parse(pts[pts.length - 1][0]) - daysAgo * 864e5;
    for (let i = pts.length - 1; i >= 0; i--) {
      if (Date.parse(pts[i][0]) <= target) return pts[i][1];
    }
    return null;
  }

  function nearestOnOrBefore(pts, isoDate) {
    if (!pts || !pts.length || !isoDate) return null;
    for (let i = pts.length - 1; i >= 0; i--) {
      if (pts[i][0] <= isoDate) return pts[i][1];
    }
    return null;
  }

  function fmtSign(v, d = 1, suf = "") {
    if (v == null || isNaN(v)) return "–";
    return `${v > 0 ? "+" : ""}${v.toFixed(d)}${suf}`;
  }

  function chgClass(v) {
    return v > 0 ? "up" : v < 0 ? "dn" : "neutral";
  }

  function ord(n) {
    const r = Math.round(n);
    const mod100 = Math.abs(r) % 100;
    const suf = mod100 >= 11 && mod100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[Math.abs(r) % 10] || "th");
    return `${r}${suf}`;
  }

  // ---------- Crisp Editorial SVG Line Chart Engine
  function drawLineChart(el, lines, opt = {}) {
    el.innerHTML = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    el.appendChild(svg);
    const tip = document.createElement("div");
    tip.className = "tip";
    el.appendChild(tip);

    const render = () => {
      const W = el.clientWidth || 560;
      const H = opt.h || 240;
      const L = 46, R = 14, T = 12, B = 24;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("height", H);

      const all = lines.flatMap((l) => l.pts);
      if (!all.length) {
        svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="13">${esc(opt.empty || "No data available")}</text>`;
        return;
      }

      const cats = opt.cats || (opt.cat ? [...new Set(lines.flatMap((l) => l.pts.map((p) => p[0])))] : null);
      const xs = opt.cat ? cats.map((_, i) => i) : all.map((p) => Date.parse(p[0]));
      const vals = all.map((p) => p[1]);
      if (opt.bands) {
        vals.push(opt.bands.m + 2.2 * opt.bands.sd, opt.bands.m - 2.2 * opt.bands.sd);
      }
      let y0 = Math.min(...vals), y1 = Math.max(...vals);
      const pad = (y1 - y0) * 0.08 || 1;
      y0 -= pad; y1 += pad;
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      const X = (t) => L + ((W - L - R) * (t - x0)) / (x1 - x0 || 1);
      const Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
      const xv = (p) => (opt.cat ? cats.indexOf(p[0]) : Date.parse(p[0]));

      let h = "";
      const tickStep = (n) => {
        const s = (y1 - y0) / n;
        const mag = 10 ** Math.floor(Math.log10(s || 1));
        const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= s) || s;
        const out = [];
        for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) out.push(+v.toFixed(6));
        return out;
      };

      for (const v of tickStep(5)) {
        const yy = Y(v).toFixed(1);
        h += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--hair)" stroke-width="1"/>`;
        h += `<text x="${L - 7}" y="${+yy + 4}" text-anchor="end" font-size="10.5" font-family="var(--font-num)" fill="var(--mute)">${opt.fmt ? opt.fmt(v) : v}</text>`;
      }

      if (opt.cat) {
        cats.forEach((c, i) => {
          h += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-family="var(--font-num)" fill="var(--mute)">${esc(c)}</text>`;
        });
      } else {
        const n = Math.max(2, Math.floor((W - L - R) / 95));
        for (let i = 0; i <= n; i++) {
          const t = x0 + ((x1 - x0) * i) / n;
          const d = new Date(t);
          const lbl = d.toLocaleDateString(undefined, {
            month: "short", year: "2-digit", ...(x1 - x0 < 1.2e10 ? { day: "numeric" } : {}),
          });
          const anc = i === 0 ? "start" : i === n ? "end" : "middle";
          h += `<text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="${anc}" font-size="10.5" font-family="var(--font-num)" fill="var(--mute)">${lbl}</text>`;
        }
      }

      if (opt.bands) {
        const { m, sd } = opt.bands;
        h += `<rect x="${L}" width="${W - L - R}" y="${Y(m + 2 * sd)}" height="${Math.max(0, Y(m - 2 * sd) - Y(m + 2 * sd))}" fill="var(--band2)"/>`;
        h += `<rect x="${L}" width="${W - L - R}" y="${Y(m + sd)}" height="${Math.max(0, Y(m - sd) - Y(m + sd))}" fill="var(--band1)"/>`;
        for (const k of [2, -2]) {
          h += `<line x1="${L}" x2="${W - R}" y1="${Y(m + k * sd)}" y2="${Y(m + k * sd)}" stroke="var(--red)" stroke-dasharray="4 3" stroke-width="1.1" opacity="0.8"/>`;
        }
        h += `<line x1="${L}" x2="${W - R}" y1="${Y(m)}" y2="${Y(m)}" stroke="var(--mute)" stroke-width="1.1"/>`;
      }

      if (opt.zero && y0 < 0 && y1 > 0) {
        h += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--rule)" stroke-width="1.2"/>`;
      }

      for (const l of lines) {
        if (!l.pts.length) continue;
        const dPath = l.pts
          .map((p, i) => (i ? "L" : "M") + X(xv(p)).toFixed(1) + "," + Y(p[1]).toFixed(1))
          .join("");
        h += `<path d="${dPath}" fill="none" stroke="${l.c}" stroke-width="${l.w || 2}" ${l.dash ? 'stroke-dasharray="5 3"' : ""} stroke-linejoin="round"/>`;
        if (opt.cat) {
          l.pts.forEach((p) => {
            h += `<circle cx="${X(xv(p)).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.4" fill="${l.c}" stroke="var(--paper)" stroke-width="1.5"/>`;
          });
        } else {
          const lp = l.pts[l.pts.length - 1];
          h += `<circle cx="${X(xv(lp)).toFixed(1)}" cy="${Y(lp[1]).toFixed(1)}" r="3.4" fill="${l.c}" stroke="var(--paper)" stroke-width="1.5"/>`;
        }
      }

      h += `<line id="xh" y1="${T}" y2="${H - B}" stroke="var(--mute)" stroke-dasharray="2 2" stroke-width="1" visibility="hidden"/>`;
      h += `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" id="hit"/>`;
      svg.innerHTML = h;

      const hit = svg.querySelector("#hit"), xh = svg.querySelector("#xh");
      const basePts = opt.cat ? cats.map((c) => [c, 0]) : lines[0].pts;
      hit.addEventListener("pointermove", (e) => {
        const rect = svg.getBoundingClientRect();
        const px = ((e.clientX - rect.left) * W) / rect.width;
        let bi = 0, bd = 1e18;
        basePts.forEach((p, i) => {
          const d = Math.abs(X(xv(p)) - px);
          if (d < bd) { bd = d; bi = i; }
        });
        const keyX = basePts[bi][0];
        const xx = X(xv(basePts[bi]));
        xh.setAttribute("x1", xx); xh.setAttribute("x2", xx); xh.setAttribute("visibility", "visible");
        const fmt = opt.fmt || ((v) => v.toFixed(2));
        const rowsHtml = lines
          .map((l) => {
            const q = l.pts.find((z) => z[0] === keyX);
            return q ? `<div><span style="color:${l.c}">■</span> ${esc(l.n)}: <b>${fmt(q[1])}</b></div>` : "";
          })
          .join("");
        const p0 = lines[0].pts.find((z) => z[0] === keyX);
        const zHtml = opt.bands && p0
          ? `<div style="color:var(--mute);margin-top:2px">Z: <b>${((p0[1] - opt.bands.m) / (opt.bands.sd || 1)).toFixed(2)}σ</b></div>`
          : "";
        tip.innerHTML = `<div style="color:var(--mute);margin-bottom:2px">${esc(keyX)}</div>${rowsHtml}${zHtml}`;
        tip.style.display = "block";
        const tx = xx * (rect.width / W);
        tip.style.left = Math.min(Math.max(4, tx + 12), Math.max(4, rect.width - tip.offsetWidth - 4)) + "px";
        tip.style.top = "8px";
      });
      hit.addEventListener("pointerleave", () => {
        tip.style.display = "none";
        xh.setAttribute("visibility", "hidden");
      });
    };

    if (el._ro) el._ro.disconnect();
    const ro = new ResizeObserver(render);
    ro.observe(el);
    el._ro = ro;
    render();
  }

  // ---------- Scatter + OLS Regression Chart (Hedge Beta)
  function drawScatterChart(el, pts, opt = {}) {
    el.innerHTML = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    el.appendChild(svg);

    const render = () => {
      const W = el.clientWidth || 500;
      const H = opt.h || 215;
      const L = 46, R = 16, T = 14, B = 28;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("height", H);

      if (!pts || pts.length < 10) {
        svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="13">Not enough overlapping observations</text>`;
        return;
      }

      const xs = pts.map((p) => p[2]); // X = driver
      const ys = pts.map((p) => p[1]); // Y = dependent
      let x0 = Math.min(...xs), x1 = Math.max(...xs);
      let y0 = Math.min(...ys), y1 = Math.max(...ys);
      const px = (x1 - x0) * 0.1 || 1, py = (y1 - y0) * 0.1 || 1;
      x0 -= px; x1 += px; y0 -= py; y1 += py;
      const X = (v) => L + ((W - L - R) * (v - x0)) / (x1 - x0 || 1);
      const Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0 || 1));

      let h = "";
      if (x0 < 0 && x1 > 0) h += `<line x1="${X(0)}" x2="${X(0)}" y1="${T}" y2="${H - B}" stroke="var(--rule)" stroke-width="1"/>`;
      if (y0 < 0 && y1 > 0) h += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--rule)" stroke-width="1"/>`;

      // Axis labels
      h += `<text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="10.5" font-family="var(--font-num)" fill="var(--mute)">${esc(opt.xLabel || "X")}</text>`;
      h += `<text x="${L + 4}" y="${T + 10}" text-anchor="start" font-size="10.5" font-family="var(--font-num)" fill="var(--mute)">${esc(opt.yLabel || "Y")}</text>`;

      // Points (highlight most recent 10 sessions in carmine)
      const cut = pts.length - 10;
      pts.forEach((p, i) => {
        const recent = i >= cut;
        h += `<circle cx="${X(p[2]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="${recent ? 3.2 : 2.3}" fill="${recent ? "var(--red)" : "var(--blue)"}" opacity="${recent ? 0.9 : 0.42}"/>`;
      });

      // OLS regression line
      if (opt.beta != null && opt.alpha != null) {
        const ly0 = opt.alpha + opt.beta * x0;
        const ly1 = opt.alpha + opt.beta * x1;
        h += `<line x1="${X(x0).toFixed(1)}" y1="${Y(ly0).toFixed(1)}" x2="${X(x1).toFixed(1)}" y2="${Y(ly1).toFixed(1)}" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="5 3"/>`;
      }

      svg.innerHTML = h;
    };

    if (el._ro) el._ro.disconnect();
    const ro = new ResizeObserver(render);
    ro.observe(el);
    el._ro = ro;
    render();
  }

  // ---------- View 1: Desk Brief
  function renderTopTape() {
    const items = activeRegion === "sgd"
      ? [
          ["STI", (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }), "pct"],
          ["USDSGD", (v) => v.toFixed(4), "fx4"],
          ["SGS2Y", (v) => v.toFixed(2) + "%", "bp"],
          ["SGS10Y", (v) => v.toFixed(2) + "%", "bp"],
          ["SGOIS5Y", (v) => v.toFixed(2) + "%", "bp"],
          ["SORA", (v) => v.toFixed(2) + "%", "bp"],
          ["UST10Y", (v) => v.toFixed(2) + "%", "bp"],
        ]
      : [
          ["KOSPI", (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }), "pct"],
          ["USDKRW", (v) => v.toFixed(1), "fx"],
          ["KTB3Y", (v) => v.toFixed(2) + "%", "bp"],
          ["KTB10Y", (v) => v.toFixed(2) + "%", "bp"],
          ["IRS5Y", (v) => v.toFixed(2) + "%", "bp"],
          ["CCS5Y", (v) => v.toFixed(2) + "%", "bp"],
          ["UST10Y", (v) => v.toFixed(2) + "%", "bp"],
        ];
    $("#topTape").innerHTML = items
      .map(([k, fmt, mode]) => {
        const pts = S[k]?.data;
        if (!pts?.length) return "";
        const last = pts.at(-1)[1], prev = pts.length > 1 ? pts.at(-2)[1] : last;
        const diff = last - prev;
        const dStr =
          mode === "bp" ? fmtSign(diff * 100, 1, "bp")
          : mode === "pct" ? fmtSign((diff / (prev || 1)) * 100, 2, "%")
          : mode === "fx4" ? fmtSign(diff, 4)
          : fmtSign(diff, 1);
        return `<span class="tape-item"><span class="k">${esc(nm(k))}</span><span class="v">${fmt(last)}</span><span class="d ${chgClass(diff)}">${dStr}</span></span>`;
      })
      .join("");
  }

  function renderBrief() {
    const isSGD = activeRegion === "sgd";
    $("#briefEyebrow").textContent = isSGD ? "SGD RATES · MARKET SNAPSHOT" : "KRW RATES · MARKET SNAPSHOT";
    $("#briefNewsTitle").textContent = isSGD ? "Top Singapore Stories" : "Top Korea Stories";
    $("#briefIdeasTitle").textContent = isSGD ? "Top Executable SGD Trade Ideas" : "Top Executable KRW Trade Ideas";

    if (isSGD) {
      const s2 = S.SGS2Y?.data, s10 = S.SGS10Y?.data, fx = S.USDSGD?.data, eq = S.STI?.data;
      const sp210 = computeLinearSpread([["SGS10Y", 1], ["SGS2Y", -1]]);
      if (s2 && s10 && sp210) {
        const v2 = s2.at(-1)[1], v10 = s10.at(-1)[1];
        const d2 = (v2 - (s2.at(-2)?.[1] ?? v2)) * 100;
        const d10 = (v10 - (s10.at(-2)?.[1] ?? v10)) * 100;
        const slope = sp210.at(-1)[1];
        const dSlope = slope - (sp210.at(-2)?.[1] ?? slope);
        const dir =
          d2 <= -0.5 && d10 <= -0.5 ? "SGS Yields Lower"
          : d2 >= 0.5 && d10 >= 0.5 ? "SGS Yields Higher"
          : Math.abs(d2) < 0.5 && Math.abs(d10) < 0.5 ? "SGS Yields Steady"
          : "SGS Curve Mixed";
        $("#thesisHeadline").textContent = `${dir} — 2Y ${v2.toFixed(2)}% (${fmtSign(d2, 1, "bp")}) · 10Y ${v10.toFixed(2)}% (${fmtSign(d10, 1, "bp")})`;

        const ois5 = S.SGOIS5Y?.data?.at(-1)?.[1];
        const s5 = S.SGS5Y?.data?.at(-1)?.[1];
        const u10 = S.UST10Y?.data?.at(-1)?.[1];
        const k10 = S.KTB10Y?.data?.at(-1)?.[1];
        const parts = [
          `2s10s ${fmtSign(slope, 1, "bp")} (${fmtSign(dSlope, 1, "bp")})`,
          eq ? `STI ${eq.at(-1)[1].toLocaleString(undefined, { maximumFractionDigits: 0 })}` : null,
          fx ? `USDSGD ${fx.at(-1)[1].toFixed(4)}` : null,
          ois5 != null && s5 != null ? `5Y OIS−SGS ${fmtSign((ois5 - s5) * 100, 1, "bp")}` : null,
          u10 != null ? `10Y SGS−UST ${fmtSign((v10 - u10) * 100, 1, "bp")}` : null,
          k10 != null ? `10Y KTB−SGS ${fmtSign((k10 - v10) * 100, 1, "bp")}` : null,
        ].filter(Boolean);
        $("#thesisLede").textContent = parts.join(" · ");
      } else {
        $("#thesisHeadline").textContent = "SGD Rates Snapshot Loading…";
        $("#thesisLede").textContent = "Awaiting MAS SGS & BlueGamma SORA OIS feeds.";
      }
    } else {
      const k3 = S.KTB3Y?.data, k10 = S.KTB10Y?.data, fx = S.USDKRW?.data, kp = S.KOSPI?.data;
      const sp310 = computeLinearSpread([["KTB10Y", 1], ["KTB3Y", -1]]);
      if (k3 && k10 && sp310) {
        const v3 = k3.at(-1)[1], v10 = k10.at(-1)[1];
        const d3 = (v3 - (k3.at(-2)?.[1] ?? v3)) * 100;
        const d10 = (v10 - (k10.at(-2)?.[1] ?? v10)) * 100;
        const slope = sp310.at(-1)[1];
        const dSlope = slope - (sp310.at(-2)?.[1] ?? slope);

        const dir =
          d3 <= -0.5 && d10 <= -0.5 ? "KTB Yields Lower"
          : d3 >= 0.5 && d10 >= 0.5 ? "KTB Yields Higher"
          : Math.abs(d3) < 0.5 && Math.abs(d10) < 0.5 ? "KTB Yields Steady"
          : "KTB Curve Mixed";

        $("#thesisHeadline").textContent = `${dir} — 3Y ${v3.toFixed(3)}% (${fmtSign(d3, 1, "bp")}) · 10Y ${v10.toFixed(3)}% (${fmtSign(d10, 1, "bp")})`;

        const irs5 = S.IRS5Y?.data?.at(-1)?.[1];
        const ccs5 = S.CCS5Y?.data?.at(-1)?.[1];
        const k5 = S.KTB5Y?.data?.at(-1)?.[1];
        const parts = [
          `3s10s ${fmtSign(slope, 1, "bp")} (${fmtSign(dSlope, 1, "bp")})`,
          kp ? `KOSPI ${kp.at(-1)[1].toLocaleString(undefined, { maximumFractionDigits: 0 })}` : null,
          fx ? `USDKRW ${fx.at(-1)[1].toFixed(1)}` : null,
          irs5 != null && k5 != null ? `5Y IRS−KTB ${fmtSign((irs5 - k5) * 100, 1, "bp")}` : null,
          ccs5 != null && k5 != null ? `5Y KTB−CCS ${fmtSign((k5 - ccs5) * 100, 1, "bp")}` : null,
          ccs5 != null && irs5 != null ? `5Y Basis (CCS−IRS) ${fmtSign((ccs5 - irs5) * 100, 1, "bp")}` : null,
        ].filter(Boolean);
        $("#thesisLede").textContent = parts.join(" · ");
      }
    }

    // 2. Compact 4x2 KPI Strip (1D change only)
    const pulseKeys = isSGD
      ? [
          ["STI", "STI", (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }), "pct"],
          ["USDSGD", "USDSGD", (v) => v.toFixed(4), "fx4"],
          ["SGS2Y", "SGS 2Y", (v) => v.toFixed(3) + "%", "bp"],
          ["SGS10Y", "SGS 10Y", (v) => v.toFixed(3) + "%", "bp"],
          ["SGOIS5Y", "OIS 5Y", (v) => v.toFixed(3) + "%", "bp"],
          ["SORA", "SORA O/N", (v) => v.toFixed(3) + "%", "bp"],
          ["SORA3M", "3M SORA", (v) => v.toFixed(3) + "%", "bp"],
          ["UST10Y", "UST 10Y", (v) => v.toFixed(3) + "%", "bp"],
        ]
      : [
          ["KOSPI", "KOSPI", (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }), "pct"],
          ["USDKRW", "USDKRW", (v) => v.toFixed(2), "fx"],
          ["KTB3Y", "KTB 3Y", (v) => v.toFixed(3) + "%", "bp"],
          ["KTB10Y", "KTB 10Y", (v) => v.toFixed(3) + "%", "bp"],
          ["IRS5Y", "IRS 5Y", (v) => v.toFixed(3) + "%", "bp"],
          ["CCS5Y", "CCS 5Y", (v) => v.toFixed(3) + "%", "bp"],
          ["CD91", "CD 91D", (v) => v.toFixed(3) + "%", "bp"],
          ["UST10Y", "UST 10Y", (v) => v.toFixed(3) + "%", "bp"],
        ];

    $("#macroPulse").innerHTML = pulseKeys
      .map(([k, lbl, fmt, mode]) => {
        const pts = S[k]?.data;
        if (!pts?.length) return `<div class="kpi-cell"><div class="k">${lbl}</div><div class="v neutral">–</div><div class="d">No feed</div></div>`;
        const last = pts.at(-1)[1];
        const d1 = pts.length > 1 ? last - pts.at(-2)[1] : 0;
        const df = (x, base) =>
          mode === "bp" ? fmtSign(x * 100, 1, "bp")
          : mode === "pct" ? fmtSign((x / (base || 1)) * 100, 2, "%")
          : mode === "fx4" ? fmtSign(x, 4)
          : fmtSign(x, 2);
        return `<div class="kpi-cell">
          <div class="k">${lbl}</div>
          <div class="v">${fmt(last)}</div>
          <div class="d"><span class="${chgClass(d1)}">${df(d1, last - d1)}</span> 1D</div>
        </div>`;
      })
      .join("");

    renderBriefWire();
    renderBriefCurves();
    renderBriefIdeas();
  }

  function ago(iso) {
    if (!iso) return "";
    const mins = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 6e4));
    if (mins < 60) return `${mins}m`;
    if (mins < 1440) return `${Math.round(mins / 60)}h`;
    return `${Math.round(mins / 1440)}d`;
  }

  function renderBriefWire() {
    const all = (activeRegion === "sgd" ? D?.news_sgd : D?.news) || [];
    const tags = ["All", ...new Set(all.map((n) => n.tag))];
    if (!tags.includes(newsCat)) newsCat = "All";
    $("#briefNewsFilter").innerHTML = tags
      .map((t) => `<button class="pill ${t === newsCat ? "active" : ""}" type="button" data-ncat="${esc(t)}">${esc(t)}</button>`)
      .join("");

    const filt = all.filter((n) => newsCat === "All" || n.tag === newsCat);
    const lim = wireExpanded ? 16 : 6;
    const shown = filt.slice(0, lim);

    $("#briefWire").innerHTML = shown.length
      ? shown
          .map(
            (n) => `<li class="wire-item">
              <a class="wire-link" href="${esc(n.url)}" target="_blank" rel="noopener">
                <div class="wire-title">${esc(n.title)}</div>
                <div class="wire-meta"><span class="wire-tag">${esc(n.tag)}</span><span>${esc(n.source || "Wire")}</span><span>·</span><span>${ago(n.time)}</span></div>
              </a>
            </li>`
          )
          .join("")
      : '<li class="wire-item neutral">No headlines available.</li>';

    const btn = $("#wireMoreBtn");
    btn.hidden = filt.length <= 6;
    btn.textContent = wireExpanded ? "Show fewer stories" : `More stories (${filt.length} total)`;
  }

  function renderBriefCurves() {
    const isSGD = activeRegion === "sgd";
    const activeTenors = BRIEF_TENORS;
    const curvePts = (pref, days = 0) =>
      activeTenors
        .filter((t) => S[pref + t])
        .map((t) => [t, days ? nearestVal(S[pref + t].data, days) : S[pref + t].data.at(-1)[1]])
        .filter((p) => p[1] != null);

    // Toggle pills & title
    $("#briefCurveTitle").textContent = isSGD
      ? "SGD Term Structure — SGS & SORA OIS (1Y–30Y)"
      : "KRW Term Structure — KTB, IRS & CCS (1Y–30Y)";
    const toggleOpts = isSGD
      ? [["curves", "SGS · SORA OIS"], ["ust", "+ UST · KTB"], ["shifts", "SGS 1W/1M"]]
      : [["curves", "KTB · IRS · CCS"], ["ust", "+ UST"], ["shifts", "KTB 1W/1M"]];
    $("#briefCurveToggle").innerHTML = toggleOpts
      .map(([id, lbl]) => `<button class="pill outline ${id === briefCurveView ? "active" : ""}" type="button" data-cview="${id}">${lbl}</button>`)
      .join("");

    let lines = [];
    if (isSGD) {
      if (briefCurveView === "curves") {
        lines = [
          { n: "SGS", c: "var(--blue)", pts: curvePts("SGS") },
          { n: "SORA OIS", c: "var(--red)", pts: curvePts("SGOIS") },
          { n: "SGD CCS", c: "var(--teal)", pts: curvePts("SGDCCS") },
        ].filter((l) => l.pts.length >= 2);
      } else if (briefCurveView === "ust") {
        lines = [
          { n: "SGS", c: "var(--blue)", pts: curvePts("SGS") },
          { n: "SORA OIS", c: "var(--red)", pts: curvePts("SGOIS") },
          { n: "KTB", c: "var(--teal)", dash: true, pts: curvePts("KTB") },
          { n: "US Treasury", c: "var(--mute)", dash: true, pts: curvePts("UST") },
        ].filter((l) => l.pts.length >= 2);
      } else {
        lines = [
          { n: "SGS Today", c: "var(--blue)", pts: curvePts("SGS", 0) },
          { n: "SGS 1W ago", c: "var(--red)", dash: true, pts: curvePts("SGS", 7) },
          { n: "SGS 1M ago", c: "var(--mute)", dash: true, pts: curvePts("SGS", 30) },
        ].filter((l) => l.pts.length >= 2);
      }
    } else {
      if (briefCurveView === "curves") {
        lines = [
          { n: "KTB", c: "var(--blue)", pts: curvePts("KTB") },
          { n: "KRW IRS", c: "var(--red)", pts: curvePts("IRS") },
          { n: "KRW CCS", c: "var(--teal)", pts: curvePts("CCS") },
        ].filter((l) => l.pts.length >= 2);
      } else if (briefCurveView === "ust") {
        lines = [
          { n: "KTB", c: "var(--blue)", pts: curvePts("KTB") },
          { n: "KRW IRS", c: "var(--red)", pts: curvePts("IRS") },
          { n: "KRW CCS", c: "var(--teal)", pts: curvePts("CCS") },
          { n: "US Treasury", c: "var(--mute)", dash: true, pts: curvePts("UST") },
        ].filter((l) => l.pts.length >= 2);
      } else {
        lines = [
          { n: "KTB Today", c: "var(--blue)", pts: curvePts("KTB", 0) },
          { n: "KTB 1W ago", c: "var(--red)", dash: true, pts: curvePts("KTB", 7) },
          { n: "KTB 1M ago", c: "var(--mute)", dash: true, pts: curvePts("KTB", 30) },
        ].filter((l) => l.pts.length >= 2);
      }
    }

    drawLineChart($("#briefCurveChart"), lines, {
      cat: true, cats: activeTenors, fmt: (v) => v.toFixed(2) + "%", h: 195,
    });
    $("#briefCurveLeg").innerHTML = lines
      .map((l) => `<span class="${l.dash ? "dashed" : ""}" style="--c:${l.c}">${esc(l.n)}</span>`)
      .join("");

    const cellRate = (k) => {
      const pts = S[k]?.data;
      if (!pts?.length) return `<td class="mono neutral">–</td>`;
      const last = pts.at(-1)[1], d1 = pts.length > 1 ? (last - pts.at(-2)[1]) * 100 : null;
      return `<td class="mono">${last.toFixed(2)}<span class="sub-num ${chgClass(d1)}">${d1 == null ? "" : fmtSign(d1, 1)}</span></td>`;
    };
    const cellSp = (a, b) => {
      const pa = S[a]?.data, pb = S[b]?.data;
      if (!pa?.length || !pb?.length) return `<td class="mono neutral">–</td>`;
      const sp = (pa.at(-1)[1] - pb.at(-1)[1]) * 100;
      return `<td class="mono">${fmtSign(sp, 1)}</td>`;
    };

    if (isSGD) {
      const hasSgdCcs = activeTenors.some((t) => S["SGDCCS" + t]?.data?.length);
      $("#briefCurveHead").innerHTML = `<tr>
        <th>Tenor</th><th>SGS (%)</th><th>OIS (%)</th>
        ${hasSgdCcs ? "<th>CCS (%)</th>" : ""}
        <th>OIS−SGS</th>
        ${hasSgdCcs ? "<th>CCS−OIS</th>" : ""}
        <th>SGS−UST</th><th>OIS−UST</th><th>KTB−SGS</th>
      </tr>`;
      $("#briefCurveTable tbody").innerHTML = activeTenors
        .map(
          (t) => `<tr class="row-click" data-ten="${t}">
            <td class="mono"><b>${t}</b></td>
            ${cellRate("SGS" + t)}
            ${cellRate("SGOIS" + t)}
            ${hasSgdCcs ? cellRate("SGDCCS" + t) : ""}
            ${cellSp("SGOIS" + t, "SGS" + t)}
            ${hasSgdCcs ? cellSp("SGDCCS" + t, "SGOIS" + t) : ""}
            ${cellSp("SGS" + t, "UST" + t)}
            ${cellSp("SGOIS" + t, "UST" + t)}
            ${cellSp("KTB" + t, "SGS" + t)}
          </tr>`
        )
        .join("");
      $("#briefCurveFootnote").textContent = "Spreads in bp. Official MAS SGS (1Y T-Bill, 2Y–30Y) & BlueGamma SORA OIS (1Y–30Y). Click any row for Spreads & RV.";
    } else {
      $("#briefCurveHead").innerHTML = `<tr>
        <th>Tenor</th><th>KTB (%)</th><th>IRS (%)</th><th>CCS (%)</th>
        <th>IRS−KTB</th><th>KTB−CCS</th><th>CCS−IRS</th><th>KTB−UST</th>
      </tr>`;
      $("#briefCurveTable tbody").innerHTML = activeTenors
        .map(
          (t) => `<tr class="row-click" data-ten="${t}">
            <td class="mono"><b>${t}</b></td>
            ${cellRate("KTB" + t)}
            ${cellRate("IRS" + t)}
            ${cellRate("CCS" + t)}
            ${cellSp("IRS" + t, "KTB" + t)}
            ${cellSp("KTB" + t, "CCS" + t)}
            ${cellSp("CCS" + t, "IRS" + t)}
            ${cellSp("KTB" + t, "UST" + t)}
          </tr>`
        )
        .join("");
      $("#briefCurveFootnote").textContent = "Spreads in bp. SMBS quotes live IRS & CCS 1Y–20Y (30Y available via Desk CSV). Click any row for Spreads & RV.";
    }
  }

  function renderBriefIdeas() {
    const top3 = cachedIdeas.slice(0, 3);
    $("#briefIdeas").innerHTML = top3.length
      ? top3.map((it) => renderTicketHTML(it)).join("")
      : '<p class="sec-note">No active signals generated yet.</p>';
  }

  // ---------- View 2: Full Curves
  const SHIFT_META = [
    [1, "1D ago", "#b45309"],
    [7, "1W ago", "var(--red)"],
    [30, "1M ago", "var(--teal)"],
    [90, "3M ago", "#6366f1"],
    [180, "6M ago", "#9333ea"],
    [365, "1Y ago", "var(--mute)"],
  ];

  function renderFullCurves() {
    const isSGD = activeRegion === "sgd";

    // Region-specific headers and curve mode buttons
    const fcOpts = isSGD
      ? [
          ["all", "SGD Overlay (SGS/OIS/UST)"],
          ["sgs", "SGS Shifts"],
          ["sgois", "SORA OIS Shifts"],
          ["sgus", "SGS − UST (bp)"],
          ["krsg", "KTB − SGS (bp)"],
        ]
      : [
          ["all", "KRW Overlay (KTB/IRS/CCS)"],
          ["ktb", "KTB Shifts"],
          ["irs", "IRS Shifts"],
          ["ccs", "CCS Shifts"],
          ["krus", "KTB − UST (bp)"],
        ];
    if (!fcOpts.some(([id]) => id === fullCurveView)) fullCurveView = "all";
    $("#fullCurveSel").innerHTML = fcOpts
      .map(([id, lbl]) => `<button class="pill outline ${id === fullCurveView ? "active" : ""}" type="button" data-fc="${id}">${lbl}</button>`)
      .join("");

    $("#curvesViewTitle").textContent = isSGD
      ? "SGS, SGD SORA OIS, SORA & US Treasury Curves"
      : "KTB, KRW IRS, CCS & US Treasury Curves";
    $("#curvesViewNote").textContent = isSGD
      ? "Live closes: Official MAS SGS Benchmark Yields (6M–50Y), SGD SORA OIS (6M–30Y, BlueGamma), MAS SORA O/N & Compounded Averages, UST & SOFR."
      : "Live closes: KTB 1Y–30Y (Naver/Refinitiv), KRW IRS & CCS 1Y–20Y (SMBS Interdealer), CD 91D / MSB / Corp (SMBS/KOFIA), UST & SOFR.";
    $("#leftLadderTitle").textContent = isSGD ? "SGS Sovereign & SORA OIS Ladder" : "KRW Sovereign, IRS & CCS Ladder";
    $("#rightLadderTitle").textContent = isSGD ? "SORA Money Market & USD Benchmarks" : "Money Market, Credit & USD Benchmarks";
    $("#rightLadderNote").textContent = isSGD ? "SORA O/N, 1M/3M/6M Comp, UST, SOFR" : "CD 91D, MSB, Corp, UST, SOFR";

    const active = isSGD
      ? TENOR_ORDER.filter((t) => S["SGS" + t] || S["SGOIS" + t] || S["UST" + t])
      : TENOR_ORDER.filter((t) => t !== "6M" && t !== "50Y" && (S["KTB" + t] || S["IRS" + t] || S["CCS" + t] || S["UST" + t]));

    const getC = (pref, days = 0, customDt = "") =>
      active
        .filter((t) => S[pref + t])
        .map((t) => {
          const pts = S[pref + t].data;
          const v = customDt ? nearestOnOrBefore(pts, customDt) : days ? nearestVal(pts, days) : pts.at(-1)[1];
          return [t, v];
        })
        .filter((p) => p[1] != null);

    const isShiftMode = fullCurveView !== "all";
    $("#curveShiftControls").style.display = isShiftMode ? "flex" : "none";

    const chosenShifts = SHIFT_META.filter(([d]) => curveCompareDays.has(d));
    const chosenLabels = chosenShifts.map(([, l]) => l.replace(" ago", ""));
    if (curveCustomDate) chosenLabels.push(curveCustomDate);

    let lines = [], title = "", meta = "", fmt = (v) => v.toFixed(2) + "%", zero = false;

    const buildDiffLines = (prefA, prefB, lblA, lblB) => {
      fmt = (v) => v.toFixed(0) + "bp";
      zero = true;
      const common = active.filter((t) => S[prefA + t] && S[prefB + t]);
      const mkDiff = (d, customDt = "") =>
        common
          .map((t) => {
            const pa = S[prefA + t].data, pb = S[prefB + t].data;
            const a = customDt ? nearestOnOrBefore(pa, customDt) : d ? nearestVal(pa, d) : pa.at(-1)[1];
            const b = customDt ? nearestOnOrBefore(pb, customDt) : d ? nearestVal(pb, d) : pb.at(-1)[1];
            return a != null && b != null ? [t, +((a - b) * 100).toFixed(1)] : null;
          })
          .filter(Boolean);
      const out = [{ n: `${lblA} − ${lblB} Today`, c: "var(--blue)", pts: mkDiff(0) }];
      for (const [days, lbl, col] of chosenShifts) out.push({ n: lbl, c: col, dash: true, pts: mkDiff(days) });
      if (curveCustomDate) out.push({ n: curveCustomDate, c: "var(--ink)", dash: true, pts: mkDiff(0, curveCustomDate) });
      return out.filter((l) => l.pts.length >= 2);
    };

    const buildShiftLines = (pref, lblP) => {
      const out = [{ n: `${lblP} Today`, c: "var(--blue)", pts: getC(pref, 0) }];
      for (const [days, lbl, col] of chosenShifts) out.push({ n: lbl, c: col, dash: true, pts: getC(pref, days) });
      if (curveCustomDate) out.push({ n: curveCustomDate, c: "var(--ink)", dash: true, pts: getC(pref, 0, curveCustomDate) });
      return out.filter((l) => l.pts.length >= 2);
    };

    if (isSGD) {
      if (fullCurveView === "all") {
        title = "SGD Sovereign & SORA OIS Term Structure (%)";
        meta = "Live closes: MAS SGS (6M–50Y), BlueGamma SORA OIS (6M–30Y), US Treasury";
        lines = [
          { n: "SGS", c: "var(--blue)", pts: getC("SGS") },
          { n: "SORA OIS", c: "var(--red)", pts: getC("SGOIS") },
          { n: "SGD CCS", c: "var(--teal)", pts: getC("SGDCCS") },
          { n: "UST", c: "var(--mute)", dash: true, pts: getC("UST") },
        ].filter((l) => l.pts.length >= 2);
      } else if (fullCurveView === "sgs" || fullCurveView === "sgois") {
        const P = fullCurveView.toUpperCase();
        const L = P === "SGOIS" ? "SORA OIS" : "SGS";
        title = `${L} Historical Curve Shifts (%)`;
        meta = chosenLabels.length ? `Today vs ${chosenLabels.join(", ")}` : "Today only — toggle lookbacks on the right";
        lines = buildShiftLines(P, L);
      } else if (fullCurveView === "sgus") {
        title = "SGS − US Treasury Spread Curve (bp)";
        meta = chosenLabels.length ? `Today vs ${chosenLabels.join(", ")}` : "Today only — toggle lookbacks on the right";
        lines = buildDiffLines("SGS", "UST", "SGS", "UST");
      } else {
        title = "KTB − SGS Cross-Market Spread Curve (bp)";
        meta = chosenLabels.length ? `Today vs ${chosenLabels.join(", ")}` : "Today only — toggle lookbacks on the right";
        lines = buildDiffLines("KTB", "SGS", "KTB", "SGS");
      }
    } else {
      if (fullCurveView === "all") {
        title = "KRW Sovereign & Swap Term Structure (%)";
        meta = "Live closes: KTB (Naver/Refinitiv), IRS & CCS 1Y–20Y (SMBS Interdealer)";
        lines = [
          { n: "KTB", c: "var(--blue)", pts: getC("KTB") },
          { n: "KRW IRS", c: "var(--red)", pts: getC("IRS") },
          { n: "KRW CCS", c: "var(--teal)", pts: getC("CCS") },
          { n: "UST", c: "var(--mute)", dash: true, pts: getC("UST") },
        ].filter((l) => l.pts.length >= 2);
      } else if (fullCurveView === "ktb" || fullCurveView === "irs" || fullCurveView === "ccs") {
        const P = fullCurveView.toUpperCase();
        title = `${P} Historical Curve Shifts (%)`;
        meta = chosenLabels.length ? `Today vs ${chosenLabels.join(", ")}` : "Today only — toggle lookbacks on the right";
        lines = buildShiftLines(P, P);
      } else {
        title = "KTB − US Treasury Spread Curve (bp)";
        meta = chosenLabels.length ? `Today vs ${chosenLabels.join(", ")}` : "Today only — toggle lookbacks on the right";
        lines = buildDiffLines("KTB", "UST", "KTB", "UST");
      }
    }

    $("#fullCurveTitle").textContent = title;
    $("#fullCurveMeta").textContent = meta;
    drawLineChart($("#fullCurveChart"), lines, { cat: true, cats: active, fmt, h: 250, zero });
    $("#fullCurveLeg").innerHTML = lines
      .map((l) => `<span class="${l.dash ? "dashed" : ""}" style="--c:${l.c}">${esc(l.n)}</span>`)
      .join("");

    // Dynamic lookback delta column header tied to top LOOKBACK bar
    const lbColTitle = `Δ ${lbLabel()} (bp)`;
    $("#krwLbCol").textContent = lbColTitle;
    $("#mmLbCol").textContent = lbColTitle;

    // Ladders
    const renderLadder = (elId, groups) => {
      let html = "";
      groups.forEach((keys, gi) => {
        const present = keys.filter((k) => S[k]?.data?.length);
        present.forEach((k, idx) => {
          const pts = S[k].data, last = pts.at(-1)[1];
          const d1 = pts.length > 1 ? (last - pts.at(-2)[1]) * 100 : null;
          const w1 = nearestVal(pts, 7); const d5 = w1 != null ? (last - w1) * 100 : null;
          const m1 = nearestVal(pts, 30); const d20 = m1 != null ? (last - m1) * 100 : null;
          const win = sliceWindow(pts);
          const dLb = win.length > 1 ? (last - win[0][1]) * 100 : null;
          html += `<tr class="${gi > 0 && idx === 0 ? "group-sep" : ""}">
            <td><b>${esc(nm(k))}</b></td>
            <td class="mono">${last.toFixed(3)}%</td>
            <td class="mono ${chgClass(d1)}">${fmtSign(d1, 1)}</td>
            <td class="mono ${chgClass(d5)}">${fmtSign(d5, 1)}</td>
            <td class="mono ${chgClass(d20)}">${fmtSign(d20, 1)}</td>
            <td class="mono ${chgClass(dLb)}">${fmtSign(dLb, 1)}</td>
            <td class="mono neutral">${esc(pts.at(-1)[0])}</td>
          </tr>`;
        });
      });
      $(elId).innerHTML = html;
    };

    if (isSGD) {
      renderLadder("#krwLadder tbody", [
        ["SGS6M", "SGS1Y", "SGS2Y", "SGS5Y", "SGS10Y", "SGS15Y", "SGS20Y", "SGS30Y", "SGS50Y"],
        ["SGOIS6M", "SGOIS1Y", "SGOIS2Y", "SGOIS3Y", "SGOIS4Y", "SGOIS5Y", "SGOIS7Y", "SGOIS10Y", "SGOIS15Y", "SGOIS20Y", "SGOIS30Y"],
        ["SGDCCS1Y", "SGDCCS2Y", "SGDCCS3Y", "SGDCCS5Y", "SGDCCS7Y", "SGDCCS10Y", "SGDCCS15Y", "SGDCCS20Y", "SGDCCS30Y"],
      ]);
      renderLadder("#mmUsdLadder tbody", [
        ["SORA", "SORA1M", "SORA3M", "SORA6M"],
        ["SOFR", "SOFR30", "SOFR90"],
        ["UST3M", "UST1Y", "UST2Y", "UST3Y", "UST5Y", "UST7Y", "UST10Y", "UST20Y", "UST30Y"],
      ]);
    } else {
      renderLadder("#krwLadder tbody", [
        ["KTB1Y", "KTB2Y", "KTB3Y", "KTB5Y", "KTB10Y", "KTB20Y", "KTB30Y"],
        ["IRS1Y", "IRS2Y", "IRS3Y", "IRS4Y", "IRS5Y", "IRS7Y", "IRS10Y", "IRS12Y", "IRS15Y", "IRS20Y", "IRS30Y"],
        ["CCS1Y", "CCS2Y", "CCS3Y", "CCS4Y", "CCS5Y", "CCS7Y", "CCS10Y", "CCS12Y", "CCS15Y", "CCS20Y", "CCS30Y"],
      ]);
      renderLadder("#mmUsdLadder tbody", [
        ["CD91", "CP91", "MSB1Y", "MSB2Y", "CORP3Y"],
        ["SOFR", "SOFR30", "SOFR90"],
        ["UST3M", "UST1Y", "UST2Y", "UST3Y", "UST5Y", "UST7Y", "UST10Y", "UST20Y", "UST30Y"],
      ]);
    }
  }

  // ---------- View 3: Spreads & RV (Two-Click Tenor Picker + Inter-Asset)
  function availableTenors(prefix) {
    return TENOR_ORDER.filter((t) => S[prefix + t]?.data?.length >= 15);
  }

  function renderRvPicker() {
    const isSGD = activeRegion === "sgd";
    $("#rvViewTitle").textContent = isSGD
      ? "SGD Customisable Spreads & Relative Value"
      : "KRW Customisable Spreads & Relative Value";

    // Region-aware screener category pills
    const filterOpts = isSGD
      ? [
          ["All", "All"],
          ["Curve", "Curve & Fly"],
          ["Bond-Swap", "Bond-Swap (OIS−SGS)"],
          ["Cross-Mkt", "SGS−UST & Carry"],
          ["KRW vs SGD", "KRW vs SGD"],
        ]
      : [
          ["All", "All"],
          ["Curve", "Curve & Fly"],
          ["Bond-Swap", "Bond-Swap (IRS−KTB)"],
          ["Asset-Swap", "Asset-Swap (KTB−CCS)"],
          ["Basis", "Basis (CCS−IRS)"],
          ["Cross-Mkt", "KTB−UST & Carry"],
          ["KRW vs SGD", "KRW vs SGD"],
        ];
    if (isSGD && Object.keys(S).some((k) => k.startsWith("SGDCCS"))) {
      filterOpts.splice(3, 0, ["Asset-Swap", "ASW (SGS−CCS)"], ["Basis", "Basis (CCS−OIS)"]);
    }
    if (!filterOpts.some(([id]) => id === rvCatFilter)) rvCatFilter = "All";
    $("#rvFilterStrip").innerHTML = filterOpts
      .map(([id, lbl]) => `<button class="pill outline ${id === rvCatFilter ? "active" : ""}" type="button" data-cat="${esc(id)}">${esc(lbl)}</button>`)
      .join("");

    const bar = $("#rvPickerBar");
    if (rvMode === "tenor" || rvMode === "fly") {
      const candidateCurves = isSGD
        ? ["SGS", "SGOIS", "SGDCCS", "UST", "KTB"]
        : ["KTB", "IRS", "CCS", "UST", "SGS"];
      const curves = candidateCurves.filter((c) => availableTenors(c).length >= (rvMode === "fly" ? 3 : 2));
      if (!curves.includes(rvCurve)) rvCurve = curves[0] || (isSGD ? "SGS" : "KTB");
      const tens = availableTenors(rvCurve);

      if (rvMode === "tenor") {
        if (rvLegA && !tens.includes(rvLegA)) rvLegA = null;
        if (rvLegB && !tens.includes(rvLegB)) rvLegB = null;
        if (rvLegA && rvLegB && rvLegA === rvLegB) rvLegB = null;
      } else {
        rvFlyLegs = rvFlyLegs.filter((t) => tens.includes(t));
      }

      const selCount = rvMode === "tenor" ? (rvLegA ? 1 : 0) + (rvLegB ? 1 : 0) : rvFlyLegs.length;
      const hint =
        rvMode === "tenor"
          ? selCount === 0 ? "Select 2 Tenors (click to toggle)"
            : selCount === 1 ? "Select 1 more Tenor (or click to unselect)"
            : "Tenors (B − A · click to unselect)"
          : selCount < 3 ? `Select ${3 - selCount} more Tenor${3 - selCount > 1 ? "s" : ""} (click to toggle)`
            : "Butterfly (2×Belly − Wings · click to unselect)";

      bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="eyebrow mute">Curve</span>
          <div class="pill-strip" id="rvCurveStrip">
            ${curves.map((c) => `<button class="pill outline ${c === rvCurve ? "active" : ""}" type="button" data-rvc="${c}">${esc(curveLbl(c))}</button>`).join("")}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="eyebrow mute">${hint}</span>
          <div class="tenor-pills" id="rvTenorStrip">
            ${tens.map((t) => {
              let cls = "", tag = "";
              if (rvMode === "tenor") {
                if (t === rvLegA) { cls = "leg-a"; tag = '<span class="badge-sm">A</span>'; }
                else if (t === rvLegB) { cls = "leg-b"; tag = '<span class="badge-sm">B</span>'; }
              } else {
                const idx = rvFlyLegs.indexOf(t);
                if (idx === 0) { cls = "leg-a"; tag = '<span class="badge-sm">W1</span>'; }
                else if (idx === 1) { cls = "leg-b"; tag = '<span class="badge-sm">2×B</span>'; }
                else if (idx === 2) { cls = "leg-c"; tag = '<span class="badge-sm">W2</span>'; }
              }
              return `<button class="tenor-btn ${cls}" type="button" data-ten="${t}" title="${cls ? "Click to unselect" : "Click to select"}">${t}${tag}</button>`;
            }).join("")}
            ${selCount > 0 ? `<button class="pill" type="button" id="rvClearTenors" title="Clear selected tenors">Clear</button>` : ""}
          </div>
        </div>
      `;
    } else {
      let xTypes = isSGD
        ? [
            ["bs", "Bond-Swap (OIS − SGS)"],
            ["sgus", "Cross-Mkt (SGS − UST)"],
            ["oisus", "Swap vs UST (OIS − UST)"],
            ["carry", "Carry (vs SORA)"],
            ["krsg", "APAC (KTB − SGS)"],
            ["irsois", "APAC Swap (KRW IRS − SGD OIS)"],
          ]
        : [
            ["bs", "Bond-Swap (IRS − KTB)"],
            ["asw", "Asset-Swap (KTB − CCS)"],
            ["basis", "Basis (CCS − IRS)"],
            ["krus", "Cross-Mkt (KTB − UST)"],
            ["carry", "Carry (vs CD 91D)"],
            ["krsg", "APAC (KTB − SGS)"],
            ["irsois", "APAC Swap (KRW IRS − SGD OIS)"],
          ];
      if (isSGD && getXAssetTenors("asw").length) {
        xTypes.splice(1, 0, ["asw", "Asset-Swap (SGS − CCS)"], ["basis", "Basis (CCS − OIS)"]);
      }
      xTypes = xTypes.filter(([id]) => getXAssetTenors(id).length > 0);
      if (!xTypes.some(([id]) => id === rvXType)) rvXType = xTypes[0]?.[0] || "bs";
      const xTens = getXAssetTenors(rvXType);
      if (!xTens.includes(rvXTenor)) rvXTenor = xTens.includes("5Y") ? "5Y" : xTens.includes("10Y") ? "10Y" : xTens[xTens.length - 1] || xTens[0];

      bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="eyebrow mute">Spread Type</span>
          <div class="pill-strip" id="rvXTypeStrip">
            ${xTypes.map(([id, lbl]) => `<button class="pill outline ${id === rvXType ? "active" : ""}" type="button" data-xt="${id}">${lbl}</button>`).join("")}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="eyebrow mute">Tenor</span>
          <div class="tenor-pills" id="rvXTenorStrip">
            ${xTens.map((t) => `<button class="tenor-btn ${t === rvXTenor ? "leg-b" : ""}" type="button" data-xten="${t}">${t}</button>`).join("")}
          </div>
        </div>
      `;
    }
  }

  function getXAssetTenors(xType) {
    const isSGD = activeRegion === "sgd";
    const ok = (k) => S[k]?.data?.length >= 15;
    if (xType === "bs") {
      return isSGD
        ? TENOR_ORDER.filter((t) => ok("SGOIS" + t) && ok("SGS" + t))
        : TENOR_ORDER.filter((t) => ok("IRS" + t) && ok("KTB" + t));
    }
    if (xType === "asw") {
      return isSGD
        ? TENOR_ORDER.filter((t) => ok("SGS" + t) && ok("SGDCCS" + t))
        : TENOR_ORDER.filter((t) => ok("KTB" + t) && ok("CCS" + t));
    }
    if (xType === "basis") {
      return isSGD
        ? TENOR_ORDER.filter((t) => ok("SGDCCS" + t) && ok("SGOIS" + t))
        : TENOR_ORDER.filter((t) => ok("IRS" + t) && ok("CCS" + t));
    }
    if (xType === "krus") return TENOR_ORDER.filter((t) => ok("KTB" + t) && ok("UST" + t));
    if (xType === "sgus") return TENOR_ORDER.filter((t) => ok("SGS" + t) && ok("UST" + t));
    if (xType === "oisus") return TENOR_ORDER.filter((t) => ok("SGOIS" + t) && ok("UST" + t));
    if (xType === "krsg") return TENOR_ORDER.filter((t) => ok("KTB" + t) && ok("SGS" + t));
    if (xType === "irsois") return TENOR_ORDER.filter((t) => ok("IRS" + t) && ok("SGOIS" + t));
    if (xType === "carry") {
      return isSGD
        ? ["6M", "1Y", "2Y", "5Y", "10Y"].filter((t) => ok("SGS" + t) && ok("SORA"))
        : ["1Y", "2Y", "3Y", "5Y", "10Y"].filter((t) => ok("KTB" + t) && ok("CD91"));
    }
    return [];
  }

  function getActiveRvSpread() {
    const isSGD = activeRegion === "sgd";
    let typeLbl = "", title = "", legs = [];
    if (rvMode === "tenor") {
      typeLbl = "TENOR SPREAD";
      if (!rvLegA || !rvLegB) {
        const picked = rvLegA || rvLegB;
        const msg = picked
          ? `${curveLbl(rvCurve)} ${picked} selected — pick 1 more tenor`
          : `${curveLbl(rvCurve)} — select any 2 tenors above`;
        return { typeLbl, title: msg, legs: [], pts: null, st: null, incomplete: true, need: picked ? 1 : 2 };
      }
      const hi = rvFlipped ? rvLegA : rvLegB;
      const lo = rvFlipped ? rvLegB : rvLegA;
      title = `${curveLbl(rvCurve)} ${lo.replace(/Y$/, "")}s${hi.replace(/Y$/, "")}s (${hi} − ${lo})`;
      legs = [[rvCurve + hi, 1], [rvCurve + lo, -1]];
    } else if (rvMode === "fly") {
      typeLbl = "BUTTERFLY";
      if (rvFlyLegs.length < 3) {
        const need = 3 - rvFlyLegs.length;
        const msg = rvFlyLegs.length
          ? `${curveLbl(rvCurve)} ${rvFlyLegs.join(" / ")} — pick ${need} more tenor${need > 1 ? "s" : ""}`
          : `${curveLbl(rvCurve)} — select any 3 tenors above`;
        return { typeLbl, title: msg, legs: [], pts: null, st: null, incomplete: true, need };
      }
      const sorted = [...rvFlyLegs].sort((a, b) => tenorNum(a) - tenorNum(b));
      const mult = rvFlipped ? -1 : 1;
      title = `${curveLbl(rvCurve)} ${sorted.join("/")} Fly (${rvFlipped ? "Wings − 2×Belly" : "2×Belly − Wings"})`;
      legs = [[rvCurve + sorted[1], 2 * mult], [rvCurve + sorted[0], -1 * mult], [rvCurve + sorted[2], -1 * mult]];
    } else {
      const t = rvXTenor;
      const m = rvFlipped ? -1 : 1;
      if (rvXType === "bs") {
        typeLbl = "BOND-SWAP SPREAD";
        if (isSGD) {
          title = rvFlipped ? `SGS ${t} − SORA OIS ${t}` : `Bond-Swap ${t} (SORA OIS ${t} − SGS ${t})`;
          legs = [["SGOIS" + t, m], ["SGS" + t, -m]];
        } else {
          title = rvFlipped ? `KTB ${t} − IRS ${t}` : `Bond-Swap ${t} (IRS ${t} − KTB ${t})`;
          legs = [["IRS" + t, m], ["KTB" + t, -m]];
        }
      } else if (rvXType === "asw") {
        typeLbl = "ASSET-SWAP SPREAD";
        if (isSGD) {
          title = rvFlipped ? `SGD CCS ${t} − SGS ${t}` : `Asset-Swap ${t} (SGS ${t} − SGD CCS ${t})`;
          legs = [["SGS" + t, m], ["SGDCCS" + t, -m]];
        } else {
          title = rvFlipped ? `CCS ${t} − KTB ${t}` : `Asset-Swap ${t} (KTB ${t} − CCS ${t})`;
          legs = [["KTB" + t, m], ["CCS" + t, -m]];
        }
      } else if (rvXType === "basis") {
        typeLbl = "BASIS SPREAD";
        if (isSGD) {
          title = rvFlipped ? `SORA OIS ${t} − SGD CCS ${t}` : `Basis ${t} (SGD CCS ${t} − SORA OIS ${t})`;
          legs = [["SGDCCS" + t, m], ["SGOIS" + t, -m]];
        } else {
          title = rvFlipped ? `IRS ${t} − CCS ${t}` : `Basis ${t} (CCS ${t} − IRS ${t})`;
          legs = [["CCS" + t, m], ["IRS" + t, -m]];
        }
      } else if (rvXType === "krus") {
        typeLbl = "CROSS-MARKET";
        title = rvFlipped ? `UST ${t} − KTB ${t}` : `KTB ${t} − UST ${t}`;
        legs = [["KTB" + t, m], ["UST" + t, -m]];
      } else if (rvXType === "sgus") {
        typeLbl = "CROSS-MARKET";
        title = rvFlipped ? `UST ${t} − SGS ${t}` : `SGS ${t} − UST ${t}`;
        legs = [["SGS" + t, m], ["UST" + t, -m]];
      } else if (rvXType === "oisus") {
        typeLbl = "SWAP VS UST";
        title = rvFlipped ? `UST ${t} − SORA OIS ${t}` : `SORA OIS ${t} − UST ${t}`;
        legs = [["SGOIS" + t, m], ["UST" + t, -m]];
      } else if (rvXType === "krsg") {
        typeLbl = "KRW VS SGD";
        title = rvFlipped ? `SGS ${t} − KTB ${t}` : `KTB ${t} − SGS ${t}`;
        legs = [["KTB" + t, m], ["SGS" + t, -m]];
      } else if (rvXType === "irsois") {
        typeLbl = "KRW VS SGD SWAP";
        title = rvFlipped ? `SGD OIS ${t} − KRW IRS ${t}` : `KRW IRS ${t} − SGD OIS ${t}`;
        legs = [["IRS" + t, m], ["SGOIS" + t, -m]];
      } else {
        typeLbl = "CARRY SPREAD";
        if (isSGD) {
          title = rvFlipped ? `SORA O/N − SGS ${t}` : `SGS ${t} − SORA O/N`;
          legs = [["SGS" + t, m], ["SORA", -m]];
        } else {
          title = rvFlipped ? `CD 91D − KTB ${t}` : `KTB ${t} − CD 91D`;
          legs = [["KTB" + t, m], ["CD91", -m]];
        }
      }
    }
    const pts = computeLinearSpread(legs);
    return { typeLbl, title, legs, pts, st: analyzeSpread(pts) };
  }

  function renderRvAnalysis() {
    const { typeLbl, title, pts, st, incomplete, need } = getActiveRvSpread();
    $("#rvActiveType").textContent = typeLbl;
    $("#rvActiveTitle").textContent = title;
    $("#rvWindowTag").textContent = st ? `Lookback: ${lbLabel()} · ${st.w.length} sessions` : `Lookback: ${lbLabel()}`;

    if (incomplete) {
      $("#rvStatRibbon").innerHTML = `<div class="stat-cell" style="grid-column:1/-1"><div class="k">Custom Spread</div><div class="v neutral">Select ${need} more tenor${need > 1 ? "s" : ""} above to compute spread, Z-score &amp; bands.</div></div>`;
      drawLineChart($("#rvChart"), [], { empty: `Pick ${need} more tenor${need > 1 ? "s" : ""} above`, h: 275 });
      $("#rvTechStrip").innerHTML = "";
      return;
    }

    if (!st) {
      $("#rvStatRibbon").innerHTML = `<div class="stat-cell" style="grid-column:1/-1"><div class="k">Status</div><div class="v neutral">Insufficient overlapping history for this pair.</div></div>`;
      drawLineChart($("#rvChart"), [], { empty: "Select an available tenor or inter-asset spread", h: 275 });
      $("#rvTechStrip").innerHTML = "";
      return;
    }

    $("#rvStatRibbon").innerHTML = [
      ["Last Spread", `${st.last.toFixed(1)} bp`, `<span class="${chgClass(st.d1)}">${fmtSign(st.d1, 1)}</span> 1D · <span class="${chgClass(st.d5)}">${fmtSign(st.d5, 1)}</span> 1W`],
      ["Window Mean", `${st.mean.toFixed(1)} bp`, `SD: ${st.sd.toFixed(1)} bp`],
      ["±1 SD Band", `${st.m1.toFixed(1)} / ${st.p1.toFixed(1)}`, `68% range (bp)`],
      ["±2 SD Band", `${st.m2.toFixed(1)} / ${st.p2.toFixed(1)}`, `95% range (bp)`],
      ["Z-Score", `<span class="${Math.abs(st.z) >= 2 ? "up" : Math.abs(st.z) >= 1 ? "dn" : ""}">${fmtSign(st.z, 2, "σ")}</span>`, `${ord(st.pct)} percentile`],
      ["Mean Reversion", st.hl ? `${st.hl.toFixed(0)}d HL` : "Trending", st.rev != null ? `20D rev: ${Math.round(st.rev * 100)}% (${st.tot})` : "Few 1.75σ hits"],
    ]
      .map(([k, v, s]) => `<div class="stat-cell"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`)
      .join("");

    const chartLines = [{ n: title, c: "var(--blue)", pts: chartSlice(pts) }];
    if (rvShowMA) {
      chartLines.push({ n: "20D MA", c: "var(--amber)", dash: true, w: 1.5, pts: chartSlice(rollingMA(pts, 20)) });
    }
    drawLineChart($("#rvChart"), chartLines, {
      bands: { m: st.mean, sd: st.sd },
      fmt: (v) => v.toFixed(1),
      h: 275,
      zero: true,
    });

    const turning = Math.abs(st.z) < Math.abs(st.z5);
    const maState = st.last > st.ma20 ? "above" : "below";
    const rsiTag = st.rsi >= 70 ? "Overbought" : st.rsi <= 30 ? "Oversold" : "Neutral";
    $("#rvTechStrip").innerHTML = `
      <b>Technical &amp; Flow Readout:</b>
      14D RSI <span class="mono"><b>${st.rsi.toFixed(0)}</b> (${rsiTag})</span> ·
      Trading <b>${maState}</b> 20D MA (<span class="mono">${st.ma20.toFixed(1)} bp</span>) and 60D MA (<span class="mono">${st.ma60.toFixed(1)} bp</span>) ·
      5D Z-velocity: <b>${turning ? "turning back toward mean" : "still extending"}</b> (<span class="mono">${fmtSign(st.z5, 2)}σ → ${fmtSign(st.z, 2)}σ</span>).
    `;
  }

  function renderRvScreener() {
    const rows = getRvUniverse().map((sp) => {
      const pts = computeLinearSpread(sp.legs);
      const st = analyzeSpread(pts);
      return { sp, pts, st };
    }).filter((r) => r.st && (rvCatFilter === "All" || r.sp.cat === rvCatFilter));

    rows.sort((a, b) => {
      const getVal = (r) => {
        if (rvSortCol === "z") return Math.abs(r.st.z);
        if (rvSortCol === "hl") return r.st.hl ?? 999;
        return r.st[rvSortCol] ?? -1e9;
      };
      return (getVal(a) - getVal(b)) * rvSortDir;
    });

    const zGauge = (z) => {
      const c = Math.max(-3, Math.min(3, z));
      const w = (Math.abs(c) / 3) * 50;
      const col = Math.abs(z) >= 2 ? "var(--red)" : Math.abs(z) >= 1 ? "var(--amber)" : "var(--mute)";
      return `<span class="zbar"><b></b><i style="${c >= 0 ? "left:50%" : "right:50%"};width:${w}%;background:${col}"></i></span>`;
    };

    $("#rvScreener tbody").innerHTML = rows
      .map(({ sp, st }) => {
        const absZ = Math.abs(st.z);
        const sig =
          absZ >= 2 ? `<span class="up"><b>▲ ${st.z > 0 ? "Wide" : "Tight"}</b></span>`
          : absZ >= 1.25 ? `<span style="color:var(--amber);font-weight:600">● ${st.z > 0 ? "Wide" : "Tight"}</span>`
          : `<span class="neutral">Neutral</span>`;
        return `<tr class="row-click ${sp.id === rvSelectedScreenerId ? "sel" : ""}" data-spid="${sp.id}">
          <td><b>${esc(sp.n)}</b> <span class="tag-sm" style="margin-left:4px">${esc(sp.cat)}</span></td>
          <td class="mono">${st.last.toFixed(1)}</td>
          <td class="mono ${chgClass(st.d1)}">${fmtSign(st.d1, 1)}</td>
          <td class="mono ${chgClass(st.d5)}">${fmtSign(st.d5, 1)}</td>
          <td class="mono">${st.mean.toFixed(1)}</td>
          <td class="mono neutral">${st.m1.toFixed(0)}/${st.p1.toFixed(0)}</td>
          <td class="mono neutral">${st.m2.toFixed(0)}/${st.p2.toFixed(0)}</td>
          <td class="mono"><b>${fmtSign(st.z, 2)}</b></td>
          <td>${zGauge(st.z)}</td>
          <td class="mono">${st.pct.toFixed(0)}%</td>
          <td class="mono">${st.hl ? st.hl.toFixed(0) + "d" : "—"}</td>
          <td>${sig}</td>
        </tr>`;
      })
      .join("");
  }

  function loadSpreadIntoWorkbench(sp) {
    rvSelectedScreenerId = sp.id;
    rvFlipped = false;
    if (sp.t === "curve") {
      rvMode = "tenor";
      rvCurve = sp.ins;
      rvLegA = sp.lo;
      rvLegB = sp.hi;
    } else if (sp.t === "fly") {
      rvMode = "fly";
      rvCurve = sp.ins;
      rvFlyLegs = sp.legs.map(([k]) => k.replace(sp.ins, "")).sort((a, b) => tenorNum(a) - tenorNum(b));
    } else if (["bs", "asw", "basis", "krus", "sgus", "oisus", "carry", "krsg", "irsois"].includes(sp.t)) {
      rvMode = "xasset";
      rvXType = sp.t;
      rvXTenor = sp.ten;
    }
    $$("#rvModeStrip button").forEach((b) => b.classList.toggle("active", b.dataset.rvmode === rvMode));
    renderRvPicker();
    renderRvAnalysis();
    renderRvScreener();
  }

  // ---------- View 4: Correlations & Hedge Betas
  function dailyChgMap(k, kind) {
    const pts = S[k]?.data || [];
    const m = new Map();
    for (let i = 1; i < pts.length; i++) {
      const v = kind === "pct" ? (pts[i][1] / pts[i - 1][1] - 1) * 100 : (pts[i][1] - pts[i - 1][1]) * 100;
      m.set(pts[i][0], v);
    }
    return m;
  }

  function alignedChanges(ky, kx) {
    const assets = getCorrAssets();
    const my = assets.find((c) => c[0] === ky);
    const mx = assets.find((c) => c[0] === kx);
    if (!my || !mx || !S[ky] || !S[kx]) return [];
    const A = dailyChgMap(ky, my[1]);
    const B = dailyChgMap(kx, mx[1]);
    return [...A.keys()].filter((d) => B.has(d)).sort().map((d) => [d, A.get(d), B.get(d)]);
  }

  function olsStats(pairs) {
    const n = pairs.length;
    if (n < 10) return null;
    let sx = 0, sy = 0;
    for (const [, y, x] of pairs) { sx += x; sy += y; }
    const mx = sx / n, my = sy / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (const [, y, x] of pairs) {
      sxy += (x - mx) * (y - my);
      sxx += (x - mx) ** 2;
      syy += (y - my) ** 2;
    }
    if (!sxx || !syy) return null;
    const r = sxy / Math.sqrt(sxx * syy);
    const beta = sxy / sxx;
    const alpha = my - beta * mx;
    return { r, r2: r * r, beta, alpha, n };
  }

  function renderCorrelations() {
    const isSGD = activeRegion === "sgd";
    $("#corrViewTitle").textContent = isSGD
      ? "SGD Cross-Asset Correlations & Hedge Betas"
      : "KRW Cross-Asset Correlations & Hedge Betas";
    $("#corrViewNote").textContent = isSGD
      ? "Daily changes over the selected lookback (bp for SGS, SORA OIS, SORA, UST, KTB; % returns for STI, USDSGD, DXY, USDKRW). Click any cell to inspect rolling 60D correlation and hedge beta."
      : "Daily changes over the selected lookback (bp for KTB, IRS, CCS, UST, SGS; % returns for KOSPI, USDKRW, DXY, USDSGD, and KTBF proxies). Click any cell to inspect rolling 60D correlation and hedge beta.";

    const assets = getCorrAssets();
    const ks = assets.map((c) => c[0]).filter((k) => S[k]?.data?.length >= 25);
    $("#corrWindowMeta").textContent = `${lbLabel()} window`;
    if (ks.length < 2) {
      $("#corrMatrix").innerHTML = "<tr><td>Not enough series.</td></tr>";
      return;
    }
    const defY = isSGD ? "SGS10Y" : "KTB10Y";
    if (!ks.includes(corrY)) corrY = ks.includes(defY) ? defY : ks[0];
    if (!ks.includes(corrX) || corrX === corrY) corrX = ks.includes("UST10Y") ? "UST10Y" : ks[1];

    const heatBg = (r) => {
      if (r == null) return "transparent";
      const a = Math.min(1, Math.abs(r));
      return r > 0 ? `rgba(184, 29, 36, ${a * 0.62})` : `rgba(13, 79, 139, ${a * 0.62})`;
    };

    let h = `<thead><tr><th></th>${ks.map((k) => `<th>${nm(k).split(" ").map(esc).join("<br>")}</th>`).join("")}</tr></thead><tbody>`;
    for (const a of ks) {
      h += `<tr><td>${esc(nm(a))}</td>`;
      for (const b of ks) {
        if (a === b) {
          h += `<td style="color:var(--mute)">1.00</td>`;
          continue;
        }
        const pairs = sliceWindow(alignedChanges(a, b));
        const st = olsStats(pairs);
        const r = st?.r;
        const hi = r != null && Math.abs(r) >= 0.5 ? "color:#fff;font-weight:700" : "";
        const sel = a === corrY && b === corrX ? "sel" : "";
        h += `<td class="cell ${sel}" data-y="${a}" data-x="${b}" style="background:${heatBg(r)};${hi}" title="${nm(a)} vs ${nm(b)}: r=${r?.toFixed(2) ?? "–"}, β=${st?.beta.toFixed(2) ?? "–"} (n=${pairs.length})">${r == null ? "–" : r.toFixed(2)}</td>`;
      }
      h += "</tr>";
    }
    $("#corrMatrix").innerHTML = h + "</tbody>";

    const opts = ks.map((k) => `<option value="${k}">${esc(nm(k))}</option>`).join("");
    $("#corrSelA").innerHTML = opts; $("#corrSelA").value = corrY;
    $("#corrSelB").innerHTML = opts; $("#corrSelB").value = corrX;

    renderRollAndScatter();
  }

  function renderRollAndScatter() {
    if (corrY === corrX) {
      drawLineChart($("#rollChart"), [], { empty: "Select two different instruments", h: 205 });
      drawScatterChart($("#scatterChart"), [], { h: 215 });
      $("#betaStats").textContent = "";
      return;
    }

    const allPairs = alignedChanges(corrY, corrX);
    const roll = [];
    for (let i = 60; i <= allPairs.length; i++) {
      const st = olsStats(allPairs.slice(i - 60, i));
      if (st) roll.push([allPairs[i - 1][0], +st.r.toFixed(3)]);
    }

    $("#rollTitle").textContent = `Rolling 60D Correlation: ${nm(corrY)} vs ${nm(corrX)}`;
    drawLineChart($("#rollChart"), [{ n: `${nm(corrY)} vs ${nm(corrX)}`, c: "var(--blue)", pts: chartSlice(roll) }], {
      fmt: (v) => v.toFixed(2), h: 205, zero: true, empty: "Insufficient overlapping history",
    });

    const winPairs = sliceWindow(allPairs);
    const reg = olsStats(winPairs);
    const assets = getCorrAssets();
    const uY = assets.find((c) => c[0] === corrY)?.[1] || "bp";
    const uX = assets.find((c) => c[0] === corrX)?.[1] || "bp";
    $("#betaTitle").textContent = `Daily Sensitivity: Δ${nm(corrY)} (${uY}) on Δ${nm(corrX)} (${uX})`;
    if (reg) {
      const mult = uX === "bp" ? 10 : 1;
      $("#betaStats").textContent = `r = ${reg.r.toFixed(2)} · β = ${reg.beta.toFixed(2)} (per +${mult}${uX} → ${fmtSign(reg.beta * mult, 1)}${uY}) · R² = ${(reg.r2 * 100).toFixed(0)}% · n=${reg.n}`;
    } else {
      $("#betaStats").textContent = "";
    }
    drawScatterChart($("#scatterChart"), winPairs, {
      beta: reg?.beta, alpha: reg?.alpha, h: 215,
      xLabel: `Δ ${nm(corrX)} (${uX})`, yLabel: `Δ ${nm(corrY)} (${uY})`,
    });
  }

  // ---------- View 5: Multi-Factor Trade Generation Engine
  function macroSnapshot() {
    const chg20 = (k, isPct) => {
      const pts = S[k]?.data;
      if (!pts || pts.length < 21) return null;
      const a = pts.at(-1)[1], b = pts.at(-21)[1];
      return isPct ? (a / b - 1) * 100 : (a - b) * 100;
    };
    return {
      fxLevel: S.USDKRW?.data?.at(-1)?.[1],
      fx20: chg20("USDKRW", true),
      kospi20: chg20("KOSPI", true),
      sgFxLevel: S.USDSGD?.data?.at(-1)?.[1],
      sgFx20: chg20("USDSGD", true),
      sti20: chg20("STI", true),
      ust10_20: chg20("UST10Y", false),
      ktb3_20: chg20("KTB3Y", false),
      sgs2_20: chg20("SGS2Y", false),
      cd91: S.CD91?.data?.at(-1)?.[1],
      sora: S.SORA?.data?.at(-1)?.[1],
    };
  }

  function generateTradeIdeas() {
    const isSGD = activeRegion === "sgd";
    const mac = macroSnapshot();
    const candidates = [];

    for (const sp of getRvUniverse()) {
      const pts = computeLinearSpread(sp.legs);
      const st = analyzeSpread(pts);
      if (!st || st.sd < 0.8) continue;

      const absZ = Math.abs(st.z);
      if (absZ < 0.85) continue;

      const wide = st.z > 0;
      const bt = quickBacktest(pts);
      const turning = Math.abs(st.z) < Math.abs(st.z5);
      const rsiExtreme = (wide && st.rsi >= 65) || (!wide && st.rsi <= 35);

      // Composite conviction score (0 - 100)
      let score = Math.min(45, absZ * 18);
      if (st.hl && st.hl <= 35) score += 18;
      else if (st.hl && st.hl <= 70) score += 10;
      if (turning) score += 10;
      if (rsiExtreme) score += 8;
      if (bt && bt.n >= 3 && bt.winRate >= 58 && bt.sharpe > 0.3) score += 14;
      if (st.rev != null && st.rev >= 0.6) score += 7;

      // Execution levels (Entry, Target, Stop, R:R)
      const entry = st.last;
      const target = +(st.mean + Math.sign(st.z) * 0.25 * st.sd).toFixed(1);
      const reward = Math.abs(entry - target);
      const rawStopDist = Math.max(reward / 1.8, Math.min(1.25 * st.sd, Math.abs(st.mean + Math.sign(st.z) * 3.1 * st.sd - entry)));
      const stop = +(entry + Math.sign(st.z) * Math.max(4.0, rawStopDist)).toFixed(1);
      const risk = Math.abs(stop - entry);
      const rr = risk > 0 ? reward / risk : 1.0;

      // Direction & DV01-neutral trade structure
      const insLbl = curveLbl(sp.ins || "");
      let action = "", struct = "", macroBullet = "", group = "Curve";
      if (sp.t === "curve") {
        group = "Curve";
        action = wide ? `Flatten ${sp.n}` : `Steepen ${sp.n}`;
        struct = wide
          ? `Receive / Long ${insLbl} ${sp.hi} vs Pay / Short ${insLbl} ${sp.lo} (DV01-neutral)`
          : `Pay / Short ${insLbl} ${sp.hi} vs Receive / Long ${insLbl} ${sp.lo} (DV01-neutral)`;
        if (isSGD) {
          macroBullet = wide
            ? `Long-end duration / UST term-premium pushed slope to the ${ord(st.pct)} pctile; ${mac.ust10_20 != null ? `UST 10Y moved ${fmtSign(mac.ust10_20, 1, "bp")} over 20D` : "curve steepness looks stretched vs MAS S$NEER anchor"}.`
            : `Flat slope (${st.last.toFixed(1)} bp) offers asymmetric steepening risk; ${mac.sgs2_20 != null ? `front-end SGS 2Y shifted ${fmtSign(mac.sgs2_20, 1, "bp")} over 20D` : "watch MAS SORA liquidity and SGS auction calendar"}.`;
        } else {
          macroBullet = wide
            ? `Long-end supply / global term-premium pushed slope to the ${ord(st.pct)} pctile; ${mac.ust10_20 != null ? `UST 10Y moved ${fmtSign(mac.ust10_20, 1, "bp")} over 20D` : "curve steepness looks stretched vs BOK terminal anchor"}.`
            : `Flat/inverted slope (${st.last.toFixed(1)} bp) leaves thin carry for flatteners; ${mac.ktb3_20 != null ? `front-end KTB 3Y shifted ${fmtSign(mac.ktb3_20, 1, "bp")} over 20D` : "asymmetrical steepening risk if BOK eases or issuance weighs on long end"}.`;
        }
      } else if (sp.t === "fly") {
        group = "Curve";
        action = wide ? `Receive Belly on ${sp.n}` : `Pay Belly on ${sp.n}`;
        struct = wide
          ? `Long / Receive belly vs Short / Pay 50/50 DV01 wings`
          : `Short / Pay belly vs Long / Receive 50/50 DV01 wings`;
        macroBullet = wide
          ? `Belly has cheapened to ${fmtSign(st.z, 2, "σ")} vs wings; neutral to parallel level risk and historically reverts after auction supply clears.`
          : `Belly looks rich at ${fmtSign(st.z, 2, "σ")} vs wings; offers low-beta exposure to curvature normalization without directional duration risk.`;
      } else if (sp.t === "bs") {
        group = "Swap";
        action = wide ? `Tighten ${sp.ten} Bond-Swap` : `Widen ${sp.ten} Bond-Swap`;
        if (isSGD) {
          struct = wide
            ? `Receive SGD SORA OIS ${sp.ten} vs Sell Cash SGS ${sp.ten}`
            : `Buy Cash SGS ${sp.ten} vs Pay SGD SORA OIS ${sp.ten}`;
          macroBullet = wide
            ? `SORA OIS trades elevated vs cash SGS (${st.last.toFixed(1)} bp, ${ord(st.pct)} pctile), often driven by corporate hedging or offshore paying flows.`
            : `Cash SGS cheapened relative to SORA OIS (${st.last.toFixed(1)} bp); attractive swap-spread widener ahead of institutional SGS demand.`;
        } else {
          struct = wide
            ? `Receive KRW IRS ${sp.ten} vs Sell Cash KTB ${sp.ten}`
            : `Buy Cash KTB ${sp.ten} vs Pay KRW IRS ${sp.ten}`;
          macroBullet = wide
            ? `IRS trades rich/high vs cash KTB (${st.last.toFixed(1)} bp, ${ord(st.pct)} pctile), typically driven by offshore paying or hedging flows that mean-revert.`
            : `Cash KTB cheapened relative to IRS (${st.last.toFixed(1)} bp); attractive swap-spread widener if foreign KTB inflows stabilize.`;
        }
      } else if (sp.t === "asw") {
        group = "Swap";
        const bond = isSGD ? "SGS" : "KTB", ccs = isSGD ? "SGD CCS" : "KRW CCS";
        action = wide ? `Buy ${sp.ten} ${bond} on Asset-Swap` : `Fade ${sp.ten} Asset-Swap Richness`;
        struct = wide
          ? `Buy Cash ${bond} ${sp.ten} + Pay ${ccs} ${sp.ten} (lock USD-hedged pickup)`
          : `Sell ${bond} ${sp.ten} + Receive ${ccs} ${sp.ten}`;
        macroBullet = isSGD
          ? `SGD asset-swap pickup reflects USD/SGD FX swap basis; USDSGD is ${mac.sgFxLevel ? mac.sgFxLevel.toFixed(4) : "n/a"} (${mac.sgFx20 != null ? fmtSign(mac.sgFx20, 1, "%") + " 20D" : "stable"}).`
          : `Asset-swap pickup is driven by USD funding & exporter FX hedging; USDKRW is ${mac.fxLevel ? mac.fxLevel.toFixed(1) : "n/a"} (${mac.fx20 != null ? fmtSign(mac.fx20, 1, "%") + " 20D" : "stable"}), directly influencing offshore CCS receiving demand.`;
      } else if (sp.t === "basis") {
        group = "Swap";
        const bLbl = isSGD ? "CCS−OIS" : "CCS−IRS";
        const sw = isSGD ? "SORA OIS" : "IRS";
        action = wide ? `Widen ${sp.ten} Basis (${bLbl})` : `Narrow ${sp.ten} Basis (${bLbl})`;
        struct = wide
          ? `Pay CCS ${sp.ten} vs Receive ${sw} ${sp.ten} (fade rich basis)`
          : `Receive CCS ${sp.ten} vs Pay ${sw} ${sp.ten} (fade deep negative basis)`;
        macroBullet = isSGD
          ? `Cross-currency basis (${bLbl}) sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile); USDSGD 20D move (${mac.sgFx20 != null ? fmtSign(mac.sgFx20, 1, "%") : "n/a"}) drives FX swap basis.`
          : `Cross-currency basis (${bLbl}) sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile), reflecting onshore USD funding vs KRW liquidity; USDKRW 20D move (${mac.fx20 != null ? fmtSign(mac.fx20, 1, "%") : "n/a"}) is the key catalyst.`;
      } else if (sp.t === "krus") {
        group = "Macro";
        action = wide ? `Long KTB ${sp.ten} vs Short UST ${sp.ten}` : `Short KTB ${sp.ten} vs Long UST ${sp.ten}`;
        struct = wide
          ? `Receive/Buy KTB ${sp.ten} vs Pay/Sell UST ${sp.ten} (DV01-neutral)`
          : `Pay/Sell KTB ${sp.ten} vs Receive/Buy UST ${sp.ten} (DV01-neutral)`;
        macroBullet = `Cross-market spread sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile); UST 10Y moved ${mac.ust10_20 != null ? fmtSign(mac.ust10_20, 1, "bp") : "n/a"} over 20D — monitor BOK vs Fed policy divergence and FX hedge cost.`;
      } else if (sp.t === "sgus" || sp.t === "oisus") {
        group = "Macro";
        const legA = sp.t === "oisus" ? `SORA OIS ${sp.ten}` : `SGS ${sp.ten}`;
        action = wide ? `Long ${legA} vs Short UST ${sp.ten}` : `Short ${legA} vs Long UST ${sp.ten}`;
        struct = wide
          ? `Receive/Buy ${legA} vs Pay/Sell UST ${sp.ten} (DV01-neutral)`
          : `Pay/Sell ${legA} vs Receive/Buy UST ${sp.ten} (DV01-neutral)`;
        macroBullet = `SGD–USD spread sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile); UST 10Y moved ${mac.ust10_20 != null ? fmtSign(mac.ust10_20, 1, "bp") : "n/a"} and USDSGD ${mac.sgFx20 != null ? fmtSign(mac.sgFx20, 1, "%") : "n/a"} over 20D — watch MAS S$NEER slope vs Fed path.`;
      } else if (sp.t === "krsg" || sp.t === "irsois") {
        group = "APAC";
        const aLbl = sp.t === "irsois" ? `KRW IRS ${sp.ten}` : `KTB ${sp.ten}`;
        const bLbl = sp.t === "irsois" ? `SGD OIS ${sp.ten}` : `SGS ${sp.ten}`;
        action = wide ? `Long ${aLbl} vs Short ${bLbl}` : `Short ${aLbl} vs Long ${bLbl}`;
        struct = wide
          ? `Receive/Buy ${aLbl} vs Pay/Sell ${bLbl} (DV01-neutral APAC RV)`
          : `Pay/Sell ${aLbl} vs Receive/Buy ${bLbl} (DV01-neutral APAC RV)`;
        macroBullet = `KRW–SGD differential sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile); captures BOK vs MAS S$NEER policy divergence with USDKRW (${mac.fx20 != null ? fmtSign(mac.fx20, 1, "%") : "n/a"} 20D) vs USDSGD (${mac.sgFx20 != null ? fmtSign(mac.sgFx20, 1, "%") : "n/a"} 20D).`;
      } else if (sp.t === "credit") {
        group = "Macro";
        action = wide ? `Tighten Corp 3Y AA− Credit Spread` : `Fade Tight Corp 3Y AA− Credit Spread`;
        struct = wide
          ? `Buy KRW Corp 3Y AA− vs Sell KTB 3Y (duration-matched)`
          : `Sell KRW Corp 3Y AA− vs Buy KTB 3Y (duration-matched)`;
        macroBullet = `Onshore AA− corporate credit spread sits at ${st.last.toFixed(1)} bp (${ord(st.pct)} pctile); ${mac.kospi20 != null ? `KOSPI moved ${fmtSign(mac.kospi20, 1, "%")} over 20D` : "watch domestic credit fund flows and CP/CD funding stability"}.`;
      } else {
        group = "Macro";
        const fund = isSGD ? "SORA O/N" : "CD 91D";
        const fundVal = isSGD ? mac.sora : mac.cd91;
        action = wide ? `Capture Carry: Long ${sp.n}` : `Fade Carry Compression: ${sp.n}`;
        struct = wide ? `Receive/Long ${sp.n.split(" − ")[0]} vs Funding (${fund})` : `Pay/Short ${sp.n.split(" − ")[0]} vs Funding (${fund})`;
        macroBullet = `${fund} anchors front-end funding at ${fundVal ? fundVal.toFixed(2) + "%" : "n/a"}; ${wide ? "elevated positive carry cushions entry while waiting for mean reversion." : `negative/thin carry penalizes longs unless front-end easing accelerates.`}`;
      }

      const conv = score >= 68 ? "high" : score >= 50 ? "tactical" : "watch";
      const convLabel = conv === "high" ? "High Conviction" : conv === "tactical" ? "Tactical" : "Watchlist";

      const bullets = [
        `<b>Statistical Stretch:</b> Trading at ${st.last.toFixed(1)} bp (${fmtSign(st.z, 2, "σ")}, ${ord(st.pct)} pctile of ${lbLabel()} range; mean ${st.mean.toFixed(1)} bp, ±2σ at ${st.m2.toFixed(0)}/${st.p2.toFixed(0)} bp).`,
        `<b>Technical &amp; Speed:</b> 14D RSI at ${st.rsi.toFixed(0)} and 5D z-score is ${turning ? "already turning back toward mean" : "still extending (scale in on confirmation)"}${st.hl ? `; OU half-life ≈ ${st.hl.toFixed(0)} trading days` : ""}.`,
        `<b>Macro / Flow Driver:</b> ${macroBullet}`,
      ];
      if (bt && bt.n >= 2) {
        bullets.push(
          `<b>Backtest Check (60D Rolling Z):</b> ${bt.winRate.toFixed(0)}% win rate across ${bt.n} signals (avg ${fmtSign(bt.avgPnl, 1, "bp")}/trade, avg hold ${bt.avgHold.toFixed(0)}d, Sharpe ${bt.sharpe.toFixed(2)}).`
        );
      }

      const loH = st.hl ? Math.min(30, Math.max(5, Math.round(st.hl * 0.8))) : 10;
      const hiH = st.hl ? Math.min(60, Math.max(loH + 10, Math.round(st.hl * 1.5))) : 25;

      candidates.push({
        sp, st, bt, score, conv, convLabel, group,
        action, struct, entry, target, stop, rr,
        horizon: `${loH}–${hiH}d`,
        bullets,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    cachedIdeas = candidates;
  }

  function renderTicketHTML(it) {
    return `<article class="ticket ${it.conv}">
      <div class="ticket-top">
        <span class="conv-badge ${it.conv}">${esc(it.convLabel)}</span>
        <span class="mono" style="font-size:11.5px;color:var(--mute)">Z ${fmtSign(it.st.z, 2, "σ")} · ${esc(it.sp.cat)}</span>
      </div>
      <div>
        <h3 class="ticket-title">${esc(it.action)}</h3>
        <p class="ticket-struct">${esc(it.struct)}</p>
      </div>
      <div class="exec-grid">
        <div class="exec-cell"><div class="k">Entry</div><div class="v">${it.entry.toFixed(1)} bp</div></div>
        <div class="exec-cell"><div class="k">Target / Exit</div><div class="v dn">${it.target.toFixed(1)} bp</div></div>
        <div class="exec-cell"><div class="k">Stop Loss</div><div class="v up">${it.stop.toFixed(1)} bp</div></div>
        <div class="exec-cell"><div class="k">R:R / Hold</div><div class="v">${it.rr.toFixed(1)}x · ${esc(it.horizon)}</div></div>
      </div>
      <ul class="ticket-bullets">
        ${it.bullets.map((b) => `<li>${b}</li>`).join("")}
      </ul>
      <div class="ticket-foot">
        <span>Mean: <b class="mono">${it.st.mean.toFixed(1)}bp</b> · 1D: <b class="mono ${chgClass(it.st.d1)}">${fmtSign(it.st.d1, 1)}</b></span>
        <button class="tool-btn" type="button" data-inspect="${it.sp.id}">Inspect chart →</button>
      </div>
    </article>`;
  }

  function renderIdeasView() {
    const isSGD = activeRegion === "sgd";
    $("#ideasViewTitle").textContent = isSGD
      ? "Executable SGD & APAC Rates Trade Ideas"
      : "Executable KRW & APAC Rates Trade Ideas";
    const iOpts = isSGD
      ? [
          ["All", "All Setups"],
          ["Curve", "Curve & Flies"],
          ["Swap", "Bond-Swap (OIS−SGS)"],
          ["Macro", "SGS−UST & Carry"],
          ["APAC", "KRW vs SGD"],
        ]
      : [
          ["All", "All Setups"],
          ["Curve", "Curve & Flies"],
          ["Swap", "Bond-Swap / ASW / Basis"],
          ["Macro", "KTB−UST & Carry"],
          ["APAC", "KRW vs SGD"],
        ];
    if (!iOpts.some(([id]) => id === ideasCatFilter)) ideasCatFilter = "All";
    $("#ideasFilterStrip").innerHTML = iOpts
      .map(([id, lbl]) => `<button class="pill outline ${id === ideasCatFilter ? "active" : ""}" type="button" data-icat="${id}">${lbl}</button>`)
      .join("");

    const list = cachedIdeas.filter((it) => ideasCatFilter === "All" || it.group === ideasCatFilter);
    $("#ideasGrid").innerHTML = list.length
      ? list.map(renderTicketHTML).join("")
      : '<div class="plate" style="grid-column:1/-1"><p class="sec-note">No spreads meet the ≥0.85σ stretch threshold in this category and lookback. Try widening the lookback or switching category.</p></div>';
  }

  // ---------- Data Provenance Modal & CSV Parsing
  function renderSourcesModal() {
    const keys = Object.keys(S).sort();
    const liveN = keys.filter((k) => S[k].kind === "live").length;
    $("#srcSummary").textContent = `Active Feeds (${liveN} Live · ${keys.length} Total)`;
    $("#srcTable tbody").innerHTML = keys
      .map((k) => {
        const s = S[k];
        return `<tr>
          <td><b>${esc(nm(k))}</b></td>
          <td><span class="tag-sm ${esc(s.kind)}">${esc(s.kind)}</span></td>
          <td class="mono">${esc(s.data.at(-1)[0])}</td>
          <td class="mono">${s.data.length}</td>
          <td style="text-align:left;color:var(--ink-2);white-space:normal">${esc(s.source)}</td>
        </tr>`;
      })
      .join("");
  }

  function parseCSV(txt) {
    const lines = txt.trim().split(/\r?\n/).map((l) => l.split(/[,\t]/).map((x) => x.trim()));
    if (lines.length < 2) throw new Error("CSV needs header + at least 1 row");
    const hdr = lines[0];
    const di = hdr.findIndex((h) => /date/i.test(h));
    if (di < 0) throw new Error("Missing 'date' column");
    const out = {};
    hdr.forEach((h, i) => {
      if (i === di) return;
      const k = h.toUpperCase().replace(/\s+/g, "");
      if (!/^(IRS|CCS|KTB|SGS|SGOIS|SGDCCS)\d+[YM]$|^CD91$|^SORA(1M|3M|6M)?$/.test(k)) return;
      const pts = lines
        .slice(1)
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r[di] || "") && r[i] !== "" && !isNaN(+r[i]))
        .map((r) => [r[di], +r[i]])
        .sort((a, b) => (a[0] < b[0] ? -1 : 1));
      if (pts.length) {
        out[k] = { label: nm(k), unit: "%", source: "Desk CSV (browser localStorage)", kind: "manual", data: pts };
      }
    });
    if (!Object.keys(out).length) throw new Error("No valid KRW/SGD rate columns found");
    return out;
  }

  function buildData() {
    S = { ...(D?.series || {}) };
    try {
      const csv = localStorage.getItem(LS_CSV);
      if (csv) {
        Object.assign(S, parseCSV(csv));
        $("#csvInput").value = csv;
      }
    } catch {}
    // Client-side KTBF proxy fallback
    const px = (y, n) => {
      const r = y / 200;
      let sum = 0;
      for (let i = 1; i <= 2 * n; i++) sum += 2.5 / (1 + r) ** i;
      return sum + 100 / (1 + r) ** (2 * n);
    };
    for (const [k, src, n] of [["KTBF3Y", "KTB3Y", 3], ["KTBF10Y", "KTB10Y", 10]]) {
      if (!S[k] && S[src]) {
        S[k] = {
          label: `${k} (yield-implied)`, unit: "price", kind: "proxy",
          source: `Proxy: 5% coupon ${n}Y notional priced off cash ${src}`,
          data: S[src].data.map(([d, v]) => [d, +px(v, n).toFixed(4)]),
        };
      }
    }
  }

  function syncUrlHash() {
    try {
      history.replaceState(null, "", `#${activeRegion}/${activeView}`);
    } catch {}
  }

  function renderActiveView() {
    if (!D) return;
    if (activeView === "brief") renderBrief();
    else if (activeView === "curves") renderFullCurves();
    else if (activeView === "rv") { renderRvPicker(); renderRvAnalysis(); renderRvScreener(); }
    else if (activeView === "corr") renderCorrelations();
    else if (activeView === "ideas") renderIdeasView();
  }

  function renderAll() {
    generateTradeIdeas();
    renderTopTape();
    renderSourcesModal();
    renderActiveView();
  }

  function switchRegion(reg) {
    if (reg !== "krw" && reg !== "sgd") return;
    activeRegion = reg;
    try { localStorage.setItem(LS_REG, reg); } catch {}
    $$("#regionSwitch .reg-btn").forEach((b) => b.classList.toggle("active", b.dataset.reg === reg));

    // Reset region-specific sub-selections cleanly while keeping activeView & global lookback
    newsCat = "All";
    wireExpanded = false;
    briefCurveView = "curves";
    fullCurveView = "all";
    rvCatFilter = "All";
    rvSelectedScreenerId = null;
    rvFlipped = false;
    ideasCatFilter = "All";
    if (reg === "sgd") {
      rvCurve = "SGS"; rvLegA = "2Y"; rvLegB = "10Y"; rvFlyLegs = ["2Y", "5Y", "10Y"];
      rvXType = "bs"; rvXTenor = "5Y";
      corrY = "SGS10Y"; corrX = "UST10Y";
    } else {
      rvCurve = "KTB"; rvLegA = "3Y"; rvLegB = "10Y"; rvFlyLegs = ["2Y", "5Y", "10Y"];
      rvXType = "bs"; rvXTenor = "5Y";
      corrY = "KTB10Y"; corrX = "UST10Y";
    }
    syncUrlHash();
    if (D) renderAll();
  }

  function switchView(v) {
    if (!["brief", "curves", "rv", "corr", "ideas"].includes(v)) v = "brief";
    activeView = v;
    $$("#mainNav .tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    $$(".view").forEach((el) => el.classList.toggle("active", el.id === `view-${v}`));
    syncUrlHash();
    renderActiveView();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function initRouteFromHash() {
    const raw = (location.hash || "").replace(/^#/, "").toLowerCase();
    const parts = raw.split("/").filter(Boolean);
    let initReg = "krw";
    try { initReg = localStorage.getItem(LS_REG) || "krw"; } catch {}
    let initView = "brief";
    if (parts[0] === "krw" || parts[0] === "sgd") {
      initReg = parts[0];
      if (parts[1] && ["brief", "curves", "rv", "corr", "ideas"].includes(parts[1])) initView = parts[1];
    } else if (["brief", "curves", "rv", "corr", "ideas"].includes(parts[0])) {
      initView = parts[0];
    }
    activeRegion = initReg === "sgd" ? "sgd" : "krw";
    activeView = initView;
    if (activeRegion === "sgd") {
      rvCurve = "SGS"; rvLegA = "2Y"; rvLegB = "10Y"; corrY = "SGS10Y"; corrX = "UST10Y";
    }
    $$("#regionSwitch .reg-btn").forEach((b) => b.classList.toggle("active", b.dataset.reg === activeRegion));
    $$("#mainNav .tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === activeView));
    $$(".view").forEach((el) => el.classList.toggle("active", el.id === `view-${activeView}`));
  }

  async function loadData(bust = false) {
    $("#asof").textContent = "Loading live feeds…";
    try {
      const r = await fetch("data/krw.json" + (bust ? "?t=" + Date.now() : ""));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      D = await r.json();
      buildData();
      const gen = new Date(D.generated);
      const hrs = (Date.now() - gen.getTime()) / 36e5;
      $("#livePip").className = "live-pip" + (hrs > 48 ? " stale" : "");
      $("#asof").textContent = `Updated ${gen.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · Live EOD`;
      renderAll();
    } catch (e) {
      $("#livePip").className = "live-pip err";
      $("#asof").textContent = `Feed error (${e.message})`;
    }
  }

  // ---------- Theme Toggle (Light-First)
  function applyTheme(t) {
    if (t === "dark") {
      document.documentElement.dataset.theme = "dark";
      $("#themeBtn").textContent = "◐ Light";
    } else {
      delete document.documentElement.dataset.theme;
      $("#themeBtn").textContent = "◐ Dark";
    }
    try { localStorage.setItem(LS_THEME, t); } catch {}
  }
  applyTheme((() => { try { return localStorage.getItem(LS_THEME) || "light"; } catch { return "light"; } })());
  $("#themeBtn").addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  // ---------- Event Wiring
  $("#regionSwitch").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-reg]");
    if (b && b.dataset.reg !== activeRegion) switchRegion(b.dataset.reg);
  });

  $("#mainNav").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (b) switchView(b.dataset.view);
  });

  document.addEventListener("click", (e) => {
    const jump = e.target.closest("[data-jump]");
    if (jump) { switchView(jump.dataset.jump); return; }
    const nav = e.target.closest("[data-nav]");
    if (nav) { e.preventDefault(); switchView(nav.dataset.nav); return; }
    const insp = e.target.closest("[data-inspect]");
    if (insp) {
      const sp = getRvUniverse().find((x) => x.id === insp.dataset.inspect);
      if (sp) {
        switchView("rv");
        loadSpreadIntoWorkbench(sp);
      }
    }
  });

  // Global Lookback
  $("#lbStrip").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-lb]");
    if (!b) return;
    $$("#lbStrip button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    if (b.dataset.lb === "custom") {
      lbMode = "custom";
      $("#customDates").classList.add("open");
      if (!$("#dateFrom").value) {
        const d = new Date(); d.setFullYear(d.getFullYear() - 1);
        $("#dateFrom").value = d.toISOString().slice(0, 10);
        $("#dateTo").value = new Date().toISOString().slice(0, 10);
      }
      dateFrom = $("#dateFrom").value;
      dateTo = $("#dateTo").value;
    } else {
      lbMode = parseInt(b.dataset.lb, 10);
      $("#customDates").classList.remove("open");
    }
    if (D) {
      generateTradeIdeas();
      renderActiveView();
    }
  });

  for (const id of ["#dateFrom", "#dateTo"]) {
    $(id).addEventListener("change", () => {
      dateFrom = $("#dateFrom").value;
      dateTo = $("#dateTo").value;
      if (D && lbMode === "custom") {
        generateTradeIdeas();
        renderActiveView();
      }
    });
  }

  // Brief Controls
  $("#briefNewsFilter").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ncat]");
    if (!b) return;
    newsCat = b.dataset.ncat;
    wireExpanded = false;
    renderBriefWire();
  });

  $("#wireMoreBtn").addEventListener("click", () => {
    wireExpanded = !wireExpanded;
    renderBriefWire();
  });

  $("#briefCurveToggle").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cview]");
    if (!b) return;
    $$("#briefCurveToggle button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    briefCurveView = b.dataset.cview;
    renderBriefCurves();
  });

  $("#briefCurveTable tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-ten]");
    if (!tr) return;
    const t = tr.dataset.ten;
    switchView("rv");
    if (activeRegion === "sgd") {
      if (S["SGOIS" + t] && S["SGS" + t]) {
        rvMode = "xasset"; rvXType = "bs"; rvXTenor = t; rvFlipped = false;
      } else {
        rvMode = "tenor"; rvCurve = "SGS"; rvLegA = t === "10Y" ? "2Y" : t; rvLegB = "10Y"; rvFlipped = false;
      }
    } else {
      if (S["IRS" + t] && S["KTB" + t]) {
        rvMode = "xasset"; rvXType = "bs"; rvXTenor = t; rvFlipped = false;
      } else {
        rvMode = "tenor"; rvCurve = "KTB"; rvLegA = t === "10Y" ? "3Y" : t; rvLegB = "10Y"; rvFlipped = false;
      }
    }
    $$("#rvModeStrip button").forEach((b) => b.classList.toggle("active", b.dataset.rvmode === rvMode));
    renderRvPicker();
    renderRvAnalysis();
    renderRvScreener();
  });

  // Full Curves Controls
  $("#fullCurveSel").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-fc]");
    if (!b) return;
    $$("#fullCurveSel button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    fullCurveView = b.dataset.fc;
    renderFullCurves();
  });

  $("#curveLookbackStrip").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cd]");
    if (!b) return;
    const d = parseInt(b.dataset.cd, 10);
    if (curveCompareDays.has(d)) {
      curveCompareDays.delete(d);
      b.classList.remove("active");
    } else {
      curveCompareDays.add(d);
      b.classList.add("active");
    }
    renderFullCurves();
  });

  $("#curveCustomDate").addEventListener("change", (e) => {
    curveCustomDate = e.target.value || "";
    $("#curveCustomClear").hidden = !curveCustomDate;
    renderFullCurves();
  });

  $("#curveCustomClear").addEventListener("click", () => {
    curveCustomDate = "";
    $("#curveCustomDate").value = "";
    $("#curveCustomClear").hidden = true;
    renderFullCurves();
  });

  // RV Mode & Two-Click Picker Controls
  $("#rvModeStrip").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-rvmode]");
    if (!b) return;
    $$("#rvModeStrip button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    rvMode = b.dataset.rvmode;
    rvFlipped = false;
    renderRvPicker();
    renderRvAnalysis();
  });

  $("#rvPickerBar").addEventListener("click", (e) => {
    const clr = e.target.closest("#rvClearTenors");
    if (clr) {
      if (rvMode === "tenor") { rvLegA = null; rvLegB = null; }
      else if (rvMode === "fly") { rvFlyLegs = []; }
      rvFlipped = false;
      rvSelectedScreenerId = null;
      renderRvPicker();
      renderRvAnalysis();
      return;
    }
    const cb = e.target.closest("button[data-rvc]");
    if (cb) {
      rvCurve = cb.dataset.rvc;
      const tens = availableTenors(rvCurve);
      if (rvMode === "tenor") {
        if (rvLegA && !tens.includes(rvLegA)) rvLegA = null;
        if (rvLegB && !tens.includes(rvLegB)) rvLegB = null;
        if (!rvLegA && !rvLegB && tens.length >= 2) {
          rvLegA = tens.includes("2Y") ? "2Y" : tens[0];
          rvLegB = tens.includes("10Y") && rvLegA !== "10Y" ? "10Y" : tens[tens.length - 1];
        }
      } else if (rvMode === "fly") {
        rvFlyLegs = rvFlyLegs.filter((t) => tens.includes(t));
        if (rvFlyLegs.length === 0 && tens.length >= 3) {
          rvFlyLegs = [tens[0], tens[Math.floor(tens.length / 2)], tens[tens.length - 1]];
        }
      }
      rvFlipped = false;
      renderRvPicker();
      renderRvAnalysis();
      return;
    }
    const tb = e.target.closest("button[data-ten]");
    if (tb) {
      const t = tb.dataset.ten;
      if (rvMode === "tenor") {
        if (t === rvLegA) {
          rvLegA = null;
        } else if (t === rvLegB) {
          rvLegB = null;
        } else if (!rvLegA && !rvLegB) {
          rvLegA = t;
        } else if (!rvLegA) {
          rvLegA = t;
        } else if (!rvLegB) {
          rvLegB = t;
        } else {
          // Both A and B already selected: start a fresh selection from this tenor
          rvLegA = t;
          rvLegB = null;
        }
        // Keep natural curve order (short -> long) once both legs are chosen
        if (rvLegA && rvLegB && tenorNum(rvLegA) > tenorNum(rvLegB)) {
          const tmp = rvLegA; rvLegA = rvLegB; rvLegB = tmp;
        }
        rvFlipped = false;
      } else if (rvMode === "fly") {
        if (rvFlyLegs.includes(t)) {
          rvFlyLegs = rvFlyLegs.filter((x) => x !== t);
        } else if (rvFlyLegs.length < 3) {
          rvFlyLegs = [...rvFlyLegs, t].sort((a, b) => tenorNum(a) - tenorNum(b));
        } else {
          rvFlyLegs = [t];
        }
        rvFlipped = false;
      }
      rvSelectedScreenerId = null;
      renderRvPicker();
      renderRvAnalysis();
      return;
    }
    const xt = e.target.closest("button[data-xt]");
    if (xt) {
      rvXType = xt.dataset.xt;
      rvFlipped = false;
      renderRvPicker();
      renderRvAnalysis();
      return;
    }
    const xten = e.target.closest("button[data-xten]");
    if (xten) {
      rvXTenor = xten.dataset.xten;
      rvSelectedScreenerId = null;
      renderRvPicker();
      renderRvAnalysis();
    }
  });

  $("#rvFlipBtn").addEventListener("click", () => {
    rvFlipped = !rvFlipped;
    renderRvAnalysis();
  });

  $("#rvMaToggle").addEventListener("click", (e) => {
    rvShowMA = !rvShowMA;
    e.currentTarget.classList.toggle("active", rvShowMA);
    renderRvAnalysis();
  });

  $("#rvFilterStrip").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat]");
    if (!b) return;
    $$("#rvFilterStrip button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    rvCatFilter = b.dataset.cat;
    renderRvScreener();
  });

  $("#rvScreener thead").addEventListener("click", (e) => {
    const th = e.target.closest("th.sort");
    if (!th) return;
    const c = th.dataset.sort;
    if (rvSortCol === c) rvSortDir *= -1;
    else { rvSortCol = c; rvSortDir = c === "hl" ? 1 : -1; }
    renderRvScreener();
  });

  $("#rvScreener tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-spid]");
    if (!tr) return;
    const sp = getRvUniverse().find((x) => x.id === tr.dataset.spid);
    if (sp) loadSpreadIntoWorkbench(sp);
  });

  // Correlations Controls
  $("#corrMatrix").addEventListener("click", (e) => {
    const td = e.target.closest("td.cell");
    if (!td) return;
    corrY = td.dataset.y;
    corrX = td.dataset.x;
    renderCorrelations();
  });

  $("#corrSelA").addEventListener("change", (e) => { corrY = e.target.value; renderCorrelations(); });
  $("#corrSelB").addEventListener("change", (e) => { corrX = e.target.value; renderCorrelations(); });

  // Trade Ideas Filter
  $("#ideasFilterStrip").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-icat]");
    if (!b) return;
    $$("#ideasFilterStrip button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    ideasCatFilter = b.dataset.icat;
    renderIdeasView();
  });

  // Data & Refresh Modal
  const modal = $("#dataModal");
  $("#dataBtn").addEventListener("click", () => {
    try { $("#patInput").value = localStorage.getItem(LS_PAT) || ""; } catch {}
    $("#refreshMsg").textContent = "";
    modal.classList.add("open");
  });
  $("#modalCloseBtn").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.classList.remove("open"); });

  $("#reloadDataBtn").addEventListener("click", async () => {
    $("#refreshMsg").textContent = "Reloading…";
    await loadData(true);
    $("#refreshMsg").textContent = "Reloaded latest published JSON.";
  });

  $("#forgetPatBtn").addEventListener("click", () => {
    try { localStorage.removeItem(LS_PAT); } catch {}
    $("#patInput").value = "";
    $("#refreshMsg").textContent = "Token cleared.";
  });

  $("#dispatchWorkflowBtn").addEventListener("click", async () => {
    const tok = $("#patInput").value.trim();
    if (!tok) { $("#refreshMsg").textContent = "Paste a fine-grained PAT first."; return; }
    try { localStorage.setItem(LS_PAT, tok); } catch {}
    const msg = $("#refreshMsg");
    msg.textContent = "Dispatching live fetch workflow…";
    try {
      const resp = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
        body: JSON.stringify({ ref: "main" }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      msg.textContent = "Triggered! Waiting for GitHub Pages deploy (~90s)…";
      const prev = D?.generated;
      for (let i = 0; i < 36; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const r = await fetch("data/krw.json?t=" + Date.now());
        if (r.ok) {
          const j = await r.json();
          if (j.generated && j.generated !== prev) {
            D = j; buildData(); renderAll();
            msg.textContent = "Live data refreshed!";
            return;
          }
        }
        msg.textContent = `Refreshing & deploying… (${(i + 1) * 5}s)`;
      }
      msg.textContent = "Still deploying — click Reload Published JSON shortly.";
    } catch (e) {
      msg.textContent = `Error: ${e.message}`;
    }
  });

  $("#csvApplyBtn").addEventListener("click", () => {
    try {
      const txt = $("#csvInput").value;
      const parsed = parseCSV(txt);
      try { localStorage.setItem(LS_CSV, txt); } catch {}
      buildData();
      renderAll();
      $("#csvStatus").textContent = "Loaded: " + Object.keys(parsed).join(", ");
    } catch (e) {
      $("#csvStatus").textContent = e.message;
    }
  });

  $("#csvClearBtn").addEventListener("click", () => {
    try { localStorage.removeItem(LS_CSV); } catch {}
    $("#csvInput").value = "";
    buildData();
    renderAll();
    $("#csvStatus").textContent = "Cleared local CSV.";
  });

  // Boot
  window.addEventListener("hashchange", () => { initRouteFromHash(); if (D) renderAll(); });
  initRouteFromHash();
  loadData();
})();
