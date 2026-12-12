(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));

  const REPO = "jiawenlee297-sggg/krw-rates-desk";
  const WORKFLOW = "refresh.yml";
  const LS_CSV = "krw-desk-csv-v1";
  const LS_SAVED = "krw-desk-saved-spreads-v1";
  const LS_THEME = "krw-desk-theme-v1";
  const LS_PAT = "krw-desk-gh-pat-v1";

  let D = null;
  let S = {};
  let lbMode = 252; // number of trading days, 0 = all, 'custom' = date range
  let dateFrom = "";
  let dateTo = "";
  let curveMode = "ktb"; // ktb | vs_ust | spread
  let selectedSpread = null;
  let sortCol = "z";
  let sortDir = -1;
  let newsTag = "All";
  let newsQuery = "";
  let newsAll = false;
  let rvRows = [];

  const NAMES = {
    KTB1Y: "KTB 1Y", KTB2Y: "KTB 2Y", KTB3Y: "KTB 3Y", KTB5Y: "KTB 5Y",
    KTB10Y: "KTB 10Y", KTB20Y: "KTB 20Y", KTB30Y: "KTB 30Y",
    UST3M: "UST 3M", UST1Y: "UST 1Y", UST2Y: "UST 2Y", UST3Y: "UST 3Y",
    UST5Y: "UST 5Y", UST10Y: "UST 10Y", UST20Y: "UST 20Y", UST30Y: "UST 30Y",
    CD91: "CD 91D", CALL: "Call O/N", SOFR: "SOFR O/N", SOFR30: "SOFR 30D", SOFR90: "SOFR 90D",
    KTBF3Y: "KTBF 3Y", KTBF10Y: "KTBF 10Y",
    USDKRW: "USDKRW", KOSPI: "KOSPI", DXY: "DXY",
  };
  const nm = (k) => NAMES[k] || k.replace(/^(IRS|CCS)/, "$1 ");

  const LEVELS = [
    ["KTB1Y", "%"], ["KTB2Y", "%"], ["KTB3Y", "%"], ["KTB5Y", "%"],
    ["KTB10Y", "%"], ["KTB20Y", "%"], ["KTB30Y", "%"], ["CD91", "%"],
    ["KTBF3Y", "px"], ["KTBF10Y", "px"],
    ["UST2Y", "%"], ["UST5Y", "%"], ["UST10Y", "%"], ["UST30Y", "%"],
    ["SOFR", "%"], ["USDKRW", "fx"], ["KOSPI", "ix"], ["DXY", "fx"],
    ["IRS2Y", "%"], ["IRS5Y", "%"], ["IRS10Y", "%"],
    ["CCS2Y", "%"], ["CCS5Y", "%"], ["CCS10Y", "%"],
  ];

  const SPREADS = [
    { id: "ktb2s10s", g: "Curve", n: "KTB 2s10s", f: ["KTB10Y", "KTB2Y"], t: "curve", lo: "2Y", hi: "10Y", ins: "KTB" },
    { id: "ktb3s10s", g: "Curve", n: "KTB 3s10s", f: ["KTB10Y", "KTB3Y"], t: "curve", lo: "3Y", hi: "10Y", ins: "KTB" },
    { id: "ktb2s5s", g: "Curve", n: "KTB 2s5s", f: ["KTB5Y", "KTB2Y"], t: "curve", lo: "2Y", hi: "5Y", ins: "KTB" },
    { id: "ktb5s10s", g: "Curve", n: "KTB 5s10s", f: ["KTB10Y", "KTB5Y"], t: "curve", lo: "5Y", hi: "10Y", ins: "KTB" },
    { id: "ktb10s30s", g: "Curve", n: "KTB 10s30s", f: ["KTB30Y", "KTB10Y"], t: "curve", lo: "10Y", hi: "30Y", ins: "KTB" },
    { id: "ktb2510", g: "Fly", n: "KTB 2s5s10s fly", fly: ["KTB2Y", "KTB5Y", "KTB10Y"], t: "fly" },
    { id: "ktb3510", g: "Fly", n: "KTB 3s5s10s fly", fly: ["KTB3Y", "KTB5Y", "KTB10Y"], t: "fly" },
    { id: "krus2", g: "Cross-Mkt", n: "KTB 2Y − UST 2Y", f: ["KTB2Y", "UST2Y"], t: "xmkt", ten: "2Y" },
    { id: "krus5", g: "Cross-Mkt", n: "KTB 5Y − UST 5Y", f: ["KTB5Y", "UST5Y"], t: "xmkt", ten: "5Y" },
    { id: "krus10", g: "Cross-Mkt", n: "KTB 10Y − UST 10Y", f: ["KTB10Y", "UST10Y"], t: "xmkt", ten: "10Y" },
    { id: "krus30", g: "Cross-Mkt", n: "KTB 30Y − UST 30Y", f: ["KTB30Y", "UST30Y"], t: "xmkt", ten: "30Y" },
    { id: "carry3", g: "Carry", n: "KTB 3Y − CD 91D", f: ["KTB3Y", "CD91"], t: "carry" },
    { id: "irs2s10s", g: "Swaps", n: "IRS 2s10s", f: ["IRS10Y", "IRS2Y"], t: "curve", lo: "2Y", hi: "10Y", ins: "IRS" },
    { id: "ccs2s10s", g: "Swaps", n: "CCS 2s10s", f: ["CCS10Y", "CCS2Y"], t: "curve", lo: "2Y", hi: "10Y", ins: "CCS" },
    { id: "bs2", g: "Swaps", n: "Bond-swap 2Y (IRS−KTB)", f: ["IRS2Y", "KTB2Y"], t: "bs", ten: "2Y" },
    { id: "bs5", g: "Swaps", n: "Bond-swap 5Y (IRS−KTB)", f: ["IRS5Y", "KTB5Y"], t: "bs", ten: "5Y" },
    { id: "bs10", g: "Swaps", n: "Bond-swap 10Y (IRS−KTB)", f: ["IRS10Y", "KTB10Y"], t: "bs", ten: "10Y" },
    { id: "asw5", g: "Swaps", n: "Asset swap 5Y (KTB−CCS)", f: ["KTB5Y", "CCS5Y"], t: "asw", ten: "5Y" },
    { id: "asw10", g: "Swaps", n: "Asset swap 10Y (KTB−CCS)", f: ["KTB10Y", "CCS10Y"], t: "asw", ten: "10Y" },
    { id: "basis5", g: "Swaps", n: "Swap basis 5Y (IRS−CCS)", f: ["IRS5Y", "CCS5Y"], t: "basis", ten: "5Y" },
  ];

  const CORR_KEYS = [
    ["KTB3Y", "bp"], ["KTB10Y", "bp"], ["KTB30Y", "bp"],
    ["KTBF3Y", "pct"], ["KTBF10Y", "pct"],
    ["UST2Y", "bp"], ["UST10Y", "bp"],
    ["USDKRW", "pct"], ["KOSPI", "pct"], ["DXY", "pct"],
    ["IRS5Y", "bp"], ["CCS5Y", "bp"],
  ];

  // ---------- Window slicing
  function cutWindow(pts) {
    if (!pts || !pts.length) return [];
    if (lbMode === "custom") {
      return pts.filter(([d]) => (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo));
    }
    if (!lbMode || lbMode <= 0) return pts;
    return pts.slice(-lbMode);
  }

  function chartWindow(pts) {
    if (!pts || !pts.length) return [];
    if (lbMode === "custom") {
      return pts.filter(([d]) => (!dateFrom || d >= dateFrom));
    }
    if (!lbMode || lbMode <= 0) return pts;
    return pts.slice(-lbMode);
  }

  function windowLabel() {
    if (lbMode === "custom") return `${dateFrom || "start"} to ${dateTo || "latest"}`;
    const map = { 21: "1M", 63: "3M", 126: "6M", 252: "1Y", 504: "2Y", 0: "All" };
    return map[lbMode] || `${lbMode}D`;
  }

  // ---------- Series & Spread math
  const toMap = (pts) => new Map(pts);

  function computeSpread(legs) {
    // legs: [{ key, w }] -> bp (multiplied by 100)
    const active = legs.filter((l) => l.key && l.w !== 0 && S[l.key]?.data?.length);
    if (!active.length) return null;
    const maps = active.map((l) => ({ w: l.w, m: toMap(S[l.key].data) }));
    const baseDates = S[active[0].key].data.map((p) => p[0]);
    const out = [];
    for (const d of baseDates) {
      let ok = true;
      let sum = 0;
      for (const { w, m } of maps) {
        if (!m.has(d)) { ok = false; break; }
        sum += w * m.get(d);
      }
      if (ok) out.push([d, +(sum * 100).toFixed(2)]);
    }
    return out;
  }

  function spreadPts(sp) {
    if (sp.fly) {
      return computeSpread([
        { key: sp.fly[1], w: 2 },
        { key: sp.fly[0], w: -1 },
        { key: sp.fly[2], w: -1 },
      ]);
    }
    return computeSpread([
      { key: sp.f[0], w: 1 },
      { key: sp.f[1], w: -1 },
    ]);
  }

  function calcStats(pts) {
    const w0 = cutWindow(pts);
    const w = w0.length >= 10 ? w0 : pts.slice(-Math.min(pts.length, 20));
    const vals = w.map((p) => p[1]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(
      vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length - 1)
    );
    const last = pts[pts.length - 1][1];
    const z = sd ? (last - mean) / sd : 0;
    const pct = (vals.filter((x) => x <= last).length / vals.length) * 100;
    const back = (k) => (pts.length > k ? last - pts[pts.length - 1 - k][1] : null);
    let hits = 0, tot = 0;
    if (sd > 0) {
      for (let i = 0; i < vals.length - 20; i++) {
        const zi = (vals[i] - mean) / sd;
        if (Math.abs(zi) >= 2 && (i === 0 || Math.abs((vals[i - 1] - mean) / sd) < 2)) {
          tot++;
          for (let j = i + 1; j <= i + 20; j++) {
            if (Math.abs((vals[j] - mean) / sd) <= 1) { hits++; break; }
          }
        }
      }
    }
    const z5 = pts.length > 5 && sd ? (pts[pts.length - 6][1] - mean) / sd : z;
    return { w, m: mean, sd, last, z, pct, d1: back(1), d5: back(5), rev: tot ? hits / tot : null, tot, z5 };
  }

  const sigLevel = (z) => (Math.abs(z) >= 2 ? 2 : Math.abs(z) >= 1 ? 1 : 0);

  function buildIdea(sp, st) {
    const lvl = sigLevel(st.z);
    if (!lvl) return null;
    const wide = st.z > 0;
    const mom =
      Math.abs(st.z) > Math.abs(st.z5)
        ? "still extending over the last week — consider scaling in or waiting for a turn"
        : "already mean-reverting from the extreme over the last week";
    let trade = "";
    switch (sp.t) {
      case "curve":
        trade = wide
          ? `Flattener: receive/buy ${sp.ins} ${sp.hi}, pay/sell ${sp.lo} (DV01-neutral).`
          : `Steepener: pay/sell ${sp.ins} ${sp.hi}, receive/buy ${sp.lo} (DV01-neutral).`;
        break;
      case "fly":
        trade = wide
          ? "Belly cheap vs wings: receive/buy belly vs pay/sell 50/50 DV01 wings."
          : "Belly rich vs wings: pay/sell belly vs receive/buy 50/50 DV01 wings.";
        break;
      case "xmkt":
        trade = wide
          ? `KTB ${sp.ten} cheap vs UST ${sp.ten}: receive KTB vs pay UST (factor in KRW/USD FX hedge carry).`
          : `KTB ${sp.ten} rich vs UST ${sp.ten}: pay KTB vs receive UST (watch BOK–Fed divergence).`;
        break;
      case "carry":
        trade = wide
          ? "3Y carry over CD 91D is stretched wide: favours receiving 3Y / long KTBF 3Y."
          : "3Y carry over CD 91D is compressed: front-end carry trades are less attractive.";
        break;
      case "bs":
        trade = wide
          ? `Bond-swap wide: receive ${sp.ten} IRS, sell ${sp.ten} KTB.`
          : `Bond-swap tight: buy ${sp.ten} KTB, pay ${sp.ten} IRS.`;
        break;
      case "asw":
        trade = wide
          ? `Asset-swap pickup rich: buy ${sp.ten} KTB, pay ${sp.ten} CCS.`
          : `Asset-swap pickup thin: sell ${sp.ten} KTB, receive ${sp.ten} CCS.`;
        break;
      case "basis":
        trade = wide
          ? `IRS high vs CCS: receive ${sp.ten} IRS, pay ${sp.ten} CCS.`
          : `IRS low vs CCS: pay ${sp.ten} IRS, receive ${sp.ten} CCS.`;
        break;
    }
    return {
      lvl,
      trade,
      text: `${sp.n} is ${Math.abs(st.z).toFixed(1)} SD ${wide ? "wide" : "tight"} of its ${windowLabel()} mean (${st.last.toFixed(1)} vs ${st.m.toFixed(1)} bp), ${mom}.`,
      tgt: st.m,
      stop: st.m + Math.sign(st.z) * 3 * st.sd,
    };
  }

  // ---------- SVG Line Chart Engine
  function lineChart(el, lines, opt = {}) {
    el.innerHTML = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    el.appendChild(svg);
    const tip = document.createElement("div");
    tip.className = "tip";
    el.appendChild(tip);

    const draw = () => {
      const W = el.clientWidth || 560;
      const H = opt.h || 250;
      const L = 48, R = 12, T = 12, B = 24;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("height", H);

      const all = lines.flatMap((l) => l.pts);
      if (!all.length) {
        svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="13">${esc(opt.empty || "No data available")}</text>`;
        return;
      }

      const xs = opt.cat ? lines[0].pts.map((_, i) => i) : all.map((p) => Date.parse(p[0]));
      const vals = all.map((p) => p[1]);
      if (opt.bands) {
        vals.push(opt.bands.m + 2.2 * opt.bands.sd, opt.bands.m - 2.2 * opt.bands.sd);
      }
      let y0 = Math.min(...vals);
      let y1 = Math.max(...vals);
      const pad = (y1 - y0) * 0.08 || 1;
      y0 -= pad;
      y1 += pad;
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const X = (t) => L + ((W - L - R) * (t - x0)) / (x1 - x0 || 1);
      const Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
      const xv = (p, i) => (opt.cat ? i : Date.parse(p[0]));

      let h = "";
      const ticks = (n) => {
        const s = (y1 - y0) / n;
        const mag = 10 ** Math.floor(Math.log10(s));
        const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= s) || s;
        const out = [];
        for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) out.push(+v.toFixed(6));
        return out;
      };

      for (const v of ticks(5)) {
        const yy = Y(v).toFixed(1);
        h += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-width="1"/>`;
        h += `<text x="${L - 7}" y="${+yy + 4}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="var(--mute)">${opt.fmt ? opt.fmt(v) : v}</text>`;
      }

      if (opt.cat) {
        lines[0].pts.forEach((p, i) => {
          h += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="var(--mute)">${esc(p[0])}</text>`;
        });
      } else {
        const n = Math.max(2, Math.floor((W - L - R) / 95));
        for (let i = 0; i <= n; i++) {
          const t = x0 + ((x1 - x0) * i) / n;
          const d = new Date(t);
          const lbl = d.toLocaleDateString(undefined, {
            month: "short",
            year: "2-digit",
            ...(x1 - x0 < 1.2e10 ? { day: "numeric" } : {}),
          });
          const anc = i === 0 ? "start" : i === n ? "end" : "middle";
          h += `<text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="${anc}" font-size="11" font-family="var(--font-mono)" fill="var(--mute)">${lbl}</text>`;
        }
      }

      if (opt.bands) {
        const { m, sd } = opt.bands;
        h += `<rect x="${L}" width="${W - L - R}" y="${Y(m + 2 * sd)}" height="${Math.max(0, Y(m - 2 * sd) - Y(m + 2 * sd))}" fill="var(--band2)"/>`;
        h += `<rect x="${L}" width="${W - L - R}" y="${Y(m + sd)}" height="${Math.max(0, Y(m - sd) - Y(m + sd))}" fill="var(--band1)"/>`;
        for (const k of [2, -2]) {
          h += `<line x1="${L}" x2="${W - R}" y1="${Y(m + k * sd)}" y2="${Y(m + k * sd)}" stroke="var(--accent)" stroke-dasharray="4 3" stroke-width="1.2"/>`;
        }
        h += `<line x1="${L}" x2="${W - R}" y1="${Y(m)}" y2="${Y(m)}" stroke="var(--mute)" stroke-width="1.2"/>`;
      }

      if (opt.zero && y0 < 0 && y1 > 0) {
        h += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line-strong)" stroke-width="1.2"/>`;
      }

      for (const l of lines) {
        if (!l.pts.length) continue;
        const dPath = l.pts
          .map((p, i) => (i ? "L" : "M") + X(xv(p, i)).toFixed(1) + "," + Y(p[1]).toFixed(1))
          .join("");
        h += `<path d="${dPath}" fill="none" stroke="${l.c}" stroke-width="${l.w || 2}" ${l.dash ? 'stroke-dasharray="5 4"' : ""} stroke-linejoin="round"/>`;
        if (opt.cat) {
          l.pts.forEach((p, i) => {
            h += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.8" fill="${l.c}" stroke="var(--panel)" stroke-width="1.8"/>`;
          });
        } else {
          const lp = l.pts[l.pts.length - 1];
          h += `<circle cx="${X(xv(lp)).toFixed(1)}" cy="${Y(lp[1]).toFixed(1)}" r="3.8" fill="${l.c}" stroke="var(--panel)" stroke-width="1.8"/>`;
        }
      }

      h += `<line id="xh" y1="${T}" y2="${H - B}" stroke="var(--mute)" stroke-dasharray="2 2" stroke-width="1" visibility="hidden"/>`;
      h += `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" id="hit"/>`;
      svg.innerHTML = h;

      const hit = svg.querySelector("#hit");
      const xh = svg.querySelector("#xh");
      const base = lines[0].pts;
      hit.addEventListener("pointermove", (e) => {
        const r = svg.getBoundingClientRect();
        const px = ((e.clientX - r.left) * W) / r.width;
        let bi = 0, bd = 1e18;
        base.forEach((p, i) => {
          const d = Math.abs(X(xv(p, i)) - px);
          if (d < bd) { bd = d; bi = i; }
        });
        const p = base[bi];
        const xx = X(xv(p, bi));
        xh.setAttribute("x1", xx);
        xh.setAttribute("x2", xx);
        xh.setAttribute("visibility", "visible");
        const fmt = opt.fmt || ((v) => v.toFixed(2));
        const rowsHtml = lines
          .map((l) => {
            const q = opt.cat ? l.pts[bi] : l.pts.find((z) => z[0] === p[0]);
            return q ? `<div><span style="color:${l.c}">■</span> ${esc(l.n)}: <b>${fmt(q[1])}</b></div>` : "";
          })
          .join("");
        const zHtml = opt.bands
          ? `<div style="color:var(--mute);margin-top:2px">Z-score: <b>${((p[1] - opt.bands.m) / (opt.bands.sd || 1)).toFixed(2)}</b></div>`
          : "";
        tip.innerHTML = `<div style="color:var(--mute);margin-bottom:2px">${esc(p[0])}</div>${rowsHtml}${zHtml}`;
        tip.style.display = "block";
        const tx = xx * (r.width / W);
        tip.style.left = Math.min(Math.max(4, tx + 12), Math.max(4, r.width - tip.offsetWidth - 4)) + "px";
        tip.style.top = "10px";
      });
      hit.addEventListener("pointerleave", () => {
        tip.style.display = "none";
        xh.setAttribute("visibility", "hidden");
      });
    };

    if (el._ro) el._ro.disconnect();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    el._ro = ro;
  }

  function spark(pts) {
    if (!pts || pts.length < 2) return "";
    const v = pts.map((p) => p[1]);
    const a = Math.min(...v), b = Math.max(...v);
    const d = v
      .map((y, i) => (i ? "L" : "M") + ((i / (v.length - 1)) * 100).toFixed(1) + "," + (26 - ((y - a) / (b - a || 1)) * 24).toFixed(1))
      .join("");
    return `<svg viewBox="0 0 100 28" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="var(--blue)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }

  // ---------- Render: KPI Strip
  function renderKpis() {
    const items = [
      { k: "KTB3Y", label: "KTB 3Y", fmt: (v) => v.toFixed(3) + "%", dfmt: (d) => (d * 100).toFixed(1) + "bp" },
      { k: "KTB10Y", label: "KTB 10Y", fmt: (v) => v.toFixed(3) + "%", dfmt: (d) => (d * 100).toFixed(1) + "bp" },
      { spread: ["KTB10Y", "KTB3Y"], label: "KTB 3s10s", fmt: (v) => v.toFixed(1) + "bp", dfmt: (d) => d.toFixed(1) + "bp" },
      { spread: ["KTB10Y", "UST10Y"], label: "KTB10 − UST10", fmt: (v) => v.toFixed(1) + "bp", dfmt: (d) => d.toFixed(1) + "bp" },
      { k: "CD91", label: "CD 91D", fmt: (v) => v.toFixed(3) + "%", dfmt: (d) => (d * 100).toFixed(1) + "bp" },
      { k: "SOFR", label: "SOFR O/N", fmt: (v) => v.toFixed(3) + "%", dfmt: (d) => (d * 100).toFixed(1) + "bp" },
      { k: "USDKRW", label: "USDKRW", fmt: (v) => v.toFixed(2), dfmt: (d) => d.toFixed(2) },
      { k: "KOSPI", label: "KOSPI", fmt: (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 }), dfmt: (d, last) => ((d / (last - d)) * 100).toFixed(2) + "%" },
    ];

    $("#kpiStrip").innerHTML = items
      .map((it) => {
        let pts = null;
        if (it.spread) {
          pts = computeSpread([{ key: it.spread[0], w: 1 }, { key: it.spread[1], w: -1 }]);
        } else if (S[it.k]?.data?.length) {
          pts = S[it.k].data;
        }
        if (!pts || !pts.length) {
          return `<div class="kpi"><div class="kpi-top"><span>${it.label}</span><span class="tag missing">N/A</span></div><div class="kpi-val" style="color:var(--mute)">–</div><div class="kpi-sub">Awaiting source</div></div>`;
        }
        const last = pts[pts.length - 1][1];
        const d1 = pts.length > 1 ? last - pts[pts.length - 2][1] : 0;
        const d5 = pts.length > 5 ? last - pts[pts.length - 6][1] : 0;
        const cls1 = d1 > 0 ? "up" : d1 < 0 ? "dn" : "";
        const cls5 = d5 > 0 ? "up" : d5 < 0 ? "dn" : "";
        return `<div class="kpi">
          <div class="kpi-top"><span>${it.label}</span><span>${pts[pts.length - 1][0].slice(5)}</span></div>
          <div class="kpi-val">${it.fmt(last)}</div>
          <div class="kpi-sub"><span class="${cls1}">${d1 > 0 ? "+" : ""}${it.dfmt(d1, last)}</span> 1D · <span class="${cls5}">${d5 > 0 ? "+" : ""}${it.dfmt(d5, last)}</span> 1W</div>
        </div>`;
      })
      .join("");
  }

  // ---------- Render: Notices
  function renderNotices() {
    const out = [];
    if (!S.KTB3Y) out.push({ err: true, html: "<b>KTB benchmark yields did not load in the latest pull.</b> Use Refresh to trigger a new fetch." });
    if (!S.IRS5Y && !S.CCS5Y) out.push({ html: "<b>KRW IRS &amp; CCS curves</b> are not published by free public APIs. Paste or drop a Bloomberg/broker CSV under <b>Data &amp; Desk CSV</b> to activate bond-swap and asset-swap analytics." });
    if (S.KTBF3Y?.kind === "proxy") out.push({ html: "KTB 3Y and 10Y futures are <b>yield-implied 5% coupon notional proxies</b> priced off cash KTB yields — suitable for directional correlation, not cash-futures basis." });
    $("#notices").innerHTML = out.map((n) => `<div class="notice ${n.err ? "err" : ""}">${n.html}</div>`).join("");
  }

  // ---------- Render: Curves & Tiles
  function nearest(pts, days) {
    const target = Date.parse(pts[pts.length - 1][0]) - days * 864e5;
    for (let i = pts.length - 1; i >= 0; i--) {
      if (Date.parse(pts[i][0]) <= target) return pts[i][1];
    }
    return null;
  }

  function renderCurves() {
    const ktbTenors = ["1Y", "2Y", "3Y", "5Y", "10Y", "20Y", "30Y"];
    const activeKtb = ktbTenors.filter((t) => S["KTB" + t]);

    if (curveMode === "ktb") {
      $("#ktbCurveTitle").textContent = "KTB Yield Curve (%)";
      $("#ktbCurveMeta").textContent = "Today vs 1W, 1M, 3M ago";
      const offsets = [
        [0, "Today", "var(--blue)", false],
        [7, "1W ago", "var(--amber)", true],
        [30, "1M ago", "var(--teal)", true],
        [90, "3M ago", "var(--mute)", true],
      ];
      const lines = offsets.map(([d, n, c, dash]) => ({
        n, c, dash,
        pts: activeKtb
          .map((t) => [t, d ? nearest(S["KTB" + t].data, d) : S["KTB" + t].data.at(-1)[1]])
          .filter((p) => p[1] != null),
      })).filter((l) => l.pts.length >= 2);
      lineChart($("#ktbCurveChart"), lines, { cat: true, fmt: (v) => v.toFixed(2), h: 250, empty: "KTB curve unavailable" });
      $("#ktbCurveLeg").innerHTML = lines.map((l) => `<span style="--c:${l.c}">${esc(l.n)}</span>`).join("");
    } else if (curveMode === "vs_ust") {
      $("#ktbCurveTitle").textContent = "KTB vs US Treasury Curve (%)";
      $("#ktbCurveMeta").textContent = "Latest closes";
      const common = ktbTenors.filter((t) => S["KTB" + t] && S["UST" + t]);
      const lines = common.length >= 2 ? [
        { n: "KTB Today", c: "var(--blue)", pts: common.map((t) => [t, S["KTB" + t].data.at(-1)[1]]) },
        { n: "UST Today", c: "var(--accent)", pts: common.map((t) => [t, S["UST" + t].data.at(-1)[1]]) },
        { n: "KTB 1M ago", c: "var(--blue)", dash: true, pts: common.map((t) => [t, nearest(S["KTB" + t].data, 30)]).filter((p) => p[1] != null) },
        { n: "UST 1M ago", c: "var(--accent)", dash: true, pts: common.map((t) => [t, nearest(S["UST" + t].data, 30)]).filter((p) => p[1] != null) },
      ] : [];
      lineChart($("#ktbCurveChart"), lines, { cat: true, fmt: (v) => v.toFixed(2), h: 250, empty: "UST curve not loaded yet" });
      $("#ktbCurveLeg").innerHTML = lines.map((l) => `<span style="--c:${l.c}">${esc(l.n)}</span>`).join("");
    } else {
      $("#ktbCurveTitle").textContent = "KTB − UST Spread Curve (bp)";
      $("#ktbCurveMeta").textContent = "Today vs 1M ago";
      const common = ktbTenors.filter((t) => S["KTB" + t] && S["UST" + t]);
      const lines = common.length >= 2 ? [
        { n: "KTB − UST Today", c: "var(--teal)", pts: common.map((t) => [t, +((S["KTB" + t].data.at(-1)[1] - S["UST" + t].data.at(-1)[1]) * 100).toFixed(1)]) },
        { n: "1M ago", c: "var(--amber)", dash: true, pts: common.map((t) => { const a = nearest(S["KTB" + t].data, 30), b = nearest(S["UST" + t].data, 30); return a != null && b != null ? [t, +((a - b) * 100).toFixed(1)] : null; }).filter(Boolean) },
      ] : [];
      lineChart($("#ktbCurveChart"), lines, { cat: true, fmt: (v) => v.toFixed(0) + "bp", h: 250, zero: true, empty: "UST curve not loaded yet" });
      $("#ktbCurveLeg").innerHTML = lines.map((l) => `<span style="--c:${l.c}">${esc(l.n)}</span>`).join("");
    }

    // IRS & CCS curves
    const swapTenors = ["1Y", "2Y", "3Y", "5Y", "10Y"];
    const mkCurve = (pref, d) =>
      swapTenors
        .filter((t) => S[pref + t])
        .map((t) => [t, d ? nearest(S[pref + t].data, d) : S[pref + t].data.at(-1)[1]])
        .filter((p) => p[1] != null);

    const swapLines = [];
    const ir0 = mkCurve("IRS", 0), ir30 = mkCurve("IRS", 30);
    const cc0 = mkCurve("CCS", 0), cc30 = mkCurve("CCS", 30);
    if (ir0.length >= 2) swapLines.push({ n: "IRS Today", c: "var(--blue)", pts: ir0 });
    if (ir30.length >= 2) swapLines.push({ n: "IRS 1M ago", c: "var(--blue)", dash: true, pts: ir30 });
    if (cc0.length >= 2) swapLines.push({ n: "CCS Today", c: "var(--amber)", pts: cc0 });
    if (cc30.length >= 2) swapLines.push({ n: "CCS 1M ago", c: "var(--amber)", dash: true, pts: cc30 });

    if (swapLines.length) {
      const tens = [...new Set(swapLines.flatMap((l) => l.pts.map((p) => p[0])))];
      const aligned = swapLines.map((l) => ({
        ...l,
        pts: tens.map((t) => l.pts.find((p) => p[0] === t)).filter(Boolean),
      }));
      lineChart($("#swapCurveChart"), aligned, { cat: true, fmt: (v) => v.toFixed(2), h: 250 });
      $("#swapCurveLeg").innerHTML = aligned.map((l) => `<span style="--c:${l.c}">${esc(l.n)}</span>`).join("");
    } else {
      lineChart($("#swapCurveChart"), [], {
        empty: "Paste or drop IRS/CCS CSV under Data & Desk CSV to activate swap curves",
        h: 250,
      });
      $("#swapCurveLeg").innerHTML = "";
    }
  }

  function renderTiles() {
    $("#tiles").innerHTML = LEVELS.map(([k, u]) => {
      const s = S[k];
      if (!s) {
        if (/^(IRS|CCS)/.test(k)) return ""; // keep grid clean until desk CSV loaded
        return `<div class="tile"><div class="tile-k"><span>${esc(nm(k))}</span><span class="tag missing">missing</span></div><div class="tile-v" style="color:var(--mute)">–</div><div class="tile-d">Not in feed</div></div>`;
      }
      const p = s.data;
      const last = p[p.length - 1][1];
      const ch = (n) => (p.length > n ? last - p[p.length - 1 - n][1] : 0);
      const c1 = ch(1), c5 = ch(5);
      const fmtVal = u === "%" ? last.toFixed(3) : u === "ix" ? last.toLocaleString(undefined, { maximumFractionDigits: 0 }) : last.toFixed(2);
      const fmtD = (v) =>
        u === "%"
          ? (v * 100).toFixed(1) + "bp"
          : u === "fx" || u === "px"
          ? v.toFixed(2)
          : ((v / (last - v || 1)) * 100).toFixed(2) + "%";
      const badge = s.kind !== "live" ? `<span class="tag ${esc(s.kind)}">${esc(s.kind)}</span>` : "";
      return `<div class="tile">
        <div class="tile-k"><span>${esc(nm(k))}</span>${badge}</div>
        <div class="tile-v">${fmtVal}</div>
        <div class="tile-d"><span class="${c1 > 0 ? "up" : c1 < 0 ? "dn" : ""}">${c1 > 0 ? "+" : ""}${fmtD(c1)}</span> 1D · <span class="${c5 > 0 ? "up" : c5 < 0 ? "dn" : ""}">${c5 > 0 ? "+" : ""}${fmtD(c5)}</span> 1W</div>
        ${spark(p.slice(-63))}
      </div>`;
    }).join("");
  }

  // ---------- Render: RV Signals
  function renderSignals() {
    rvRows = SPREADS.map((sp) => {
      const pts = spreadPts(sp);
      if (!pts || pts.length < 25) return { sp, pts: null };
      return { sp, pts, st: calcStats(pts) };
    });

    const ok = rvRows.filter((r) => r.st);
    const miss = rvRows.filter((r) => !r.st);

    ok.sort((a, b) => {
      const av = sortCol === "z" ? Math.abs(a.st.z) : (a.st[sortCol] ?? -1e9);
      const bv = sortCol === "z" ? Math.abs(b.st.z) : (b.st[sortCol] ?? -1e9);
      return (av - bv) * sortDir;
    });

    if (!selectedSpread || !ok.find((r) => r.sp.id === selectedSpread)) {
      selectedSpread = ok[0]?.sp.id || null;
    }

    const fmtS = (v, d = 1) => (v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(d));
    const zbar = (z) => {
      const c = Math.max(-3, Math.min(3, z));
      const w = (Math.abs(c) / 3) * 50;
      const col = Math.abs(z) >= 2 ? "var(--accent)" : Math.abs(z) >= 1 ? "var(--amber)" : "var(--mute)";
      return `<span class="zbar"><b></b><i style="${c >= 0 ? "left:50%" : "right:50%"};width:${w}%;background:${col}"></i></span>`;
    };
    const sigHtml = (st) => {
      const l = sigLevel(st.z);
      return `<span class="sig s${l}">${l === 2 ? "▲ Strong" : l === 1 ? "● Watch" : "Neutral"}${l ? (st.z > 0 ? " · wide" : " · tight") : ""}</span>`;
    };

    $("#sigTable tbody").innerHTML =
      ok
        .map(
          ({ sp, st }) => `<tr class="click ${sp.id === selectedSpread ? "sel" : ""}" data-id="${sp.id}">
            <td><b>${esc(sp.n)}</b> <span class="tag" style="margin-left:4px">${esc(sp.g)}</span></td>
            <td class="mono">${st.last.toFixed(1)}</td>
            <td class="mono ${st.d1 > 0 ? "up" : st.d1 < 0 ? "dn" : ""}">${fmtS(st.d1)}</td>
            <td class="mono ${st.d5 > 0 ? "up" : st.d5 < 0 ? "dn" : ""}">${fmtS(st.d5)}</td>
            <td class="mono">${st.m.toFixed(1)}</td>
            <td class="mono">${st.sd.toFixed(1)}</td>
            <td class="mono"><b>${fmtS(st.z, 2)}</b></td>
            <td>${zbar(st.z)}</td>
            <td class="mono">${st.pct.toFixed(0)}%</td>
            <td class="mono">${st.rev == null ? "–" : Math.round(st.rev * 100) + "% (" + st.tot + ")"}</td>
            <td>${sigHtml(st)}</td>
          </tr>`
        )
        .join("") +
      miss
        .map(
          ({ sp }) => `<tr style="opacity:0.5">
            <td>${esc(sp.n)}</td>
            <td colspan="10" style="text-align:left;color:var(--mute)">Requires ${esc((sp.f || sp.fly).filter((k) => !S[k]).map(nm).join(", "))}</td>
          </tr>`
        )
        .join("");

    // Z-score snapshot
    const byAbsZ = [...ok].sort((a, b) => Math.abs(b.st.z) - Math.abs(a.st.z));
    $("#zSnap").innerHTML = byAbsZ.length
      ? byAbsZ
          .slice(0, 12)
          .map(({ sp, st }) => {
            const c = Math.max(-3, Math.min(3, st.z));
            const w = (Math.abs(c) / 3) * 50;
            const col = Math.abs(st.z) >= 2 ? "var(--accent)" : Math.abs(st.z) >= 1 ? "var(--amber)" : "var(--mute)";
            return `<div class="zrow ${sp.id === selectedSpread ? "sel" : ""}" data-id="${sp.id}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sp.n)}</span>
              <span class="ztrack">
                <span style="position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--mute)"></span>
                <span style="position:absolute;left:16.7%;top:0;bottom:0;width:1px;background:var(--accent);opacity:0.45"></span>
                <span style="position:absolute;left:83.3%;top:0;bottom:0;width:1px;background:var(--accent);opacity:0.45"></span>
                <span style="position:absolute;top:2px;bottom:2px;${c >= 0 ? "left:50%" : "right:50%"};width:${w}%;border-radius:2px;background:${col}"></span>
              </span>
              <b class="mono" style="text-align:right">${fmtS(st.z, 1)}</b>
            </div>`;
          })
          .join("") + '<p class="sec-sub" style="margin-top:8px">Red markers = ±2 SD · bars clipped at ±3 SD</p>'
      : '<p class="sec-sub">No spreads computed yet.</p>';

    const strong = byAbsZ.filter((r) => sigLevel(r.st.z) === 2);
    $("#rvHeadline").textContent = !byAbsZ.length
      ? "Relative Value Signals"
      : strong.length
      ? `${strong.length} Spread${strong.length > 1 ? "s" : ""} Beyond ±2 SD (${strong.slice(0, 2).map((r) => r.sp.n).join(", ")})`
      : `No Spread Beyond ±2 SD · Most Stretched: ${byAbsZ[0].sp.n} (${byAbsZ[0].st.z.toFixed(1)} SD)`;

    renderHeroSpread();
  }

  function renderHeroSpread() {
    const r = rvRows.find((x) => x.sp.id === selectedSpread);
    if (!r || !r.st) {
      lineChart($("#spreadChart"), [], { empty: "Select a spread from the table", h: 270 });
      $("#ideaBox").innerHTML = "";
      return;
    }
    const { sp, st } = r;
    $("#spreadTitle").textContent = sp.n;
    $("#spreadMeta").textContent = `${windowLabel()} · Last ${st.last.toFixed(1)} bp · Mean ${st.m.toFixed(1)} · SD ${st.sd.toFixed(1)} · Z ${st.z.toFixed(2)}`;
    lineChart($("#spreadChart"), [{ pts: chartWindow(r.pts), c: "var(--blue)", n: sp.n }], {
      bands: { m: st.m, sd: st.sd },
      fmt: (v) => v.toFixed(1),
      h: 270,
      zero: true,
    });
    const id = buildIdea(sp, st);
    $("#ideaBox").innerHTML = id
      ? `<div class="idea ${id.lvl === 1 ? "watch" : ""}">
          <p><b>${id.lvl === 2 ? "Strong Signal" : "Watch"}:</b> ${esc(id.text)}</p>
          <p><b>Desk Idea:</b> ${esc(id.trade)}</p>
          <p style="color:var(--mute)">Target mean: <b>${id.tgt.toFixed(1)} bp</b> · Stop (3 SD): <b>${id.stop.toFixed(1)} bp</b></p>
        </div>`
      : `<p class="sec-sub" style="margin-top:10px">Within ±1 SD of its ${windowLabel()} mean — no active mean-reversion signal.</p>`;
  }

  // ---------- Render: Spread Lab & Backtester
  function populateBuilderSelects() {
    const rateKeys = Object.keys(S).filter((k) => S[k]?.unit === "%").sort();
    const opts = rateKeys.map((k) => `<option value="${k}">${esc(nm(k))}</option>`).join("");
    const optEmpty = `<option value="">(none)</option>` + opts;

    const l1 = $("#leg1"), l2 = $("#leg2"), l3 = $("#leg3");
    const v1 = l1.value, v2 = l2.value, v3 = l3.value;
    l1.innerHTML = opts;
    l2.innerHTML = opts;
    l3.innerHTML = optEmpty;

    l1.value = rateKeys.includes(v1) ? v1 : (rateKeys.includes("KTB10Y") ? "KTB10Y" : rateKeys[0] || "");
    l2.value = rateKeys.includes(v2) ? v2 : (rateKeys.includes("KTB3Y") ? "KTB3Y" : rateKeys[1] || "");
    l3.value = rateKeys.includes(v3) ? v3 : "";

    renderSavedSelect();
  }

  function renderSavedSelect() {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(LS_SAVED) || "[]"); } catch {}
    $("#savedSpreads").innerHTML =
      `<option value="">Saved spreads (${saved.length})…</option>` +
      saved.map((s, i) => `<option value="${i}">${esc(s.label)}</option>`).join("");
  }

  function renderPairMatrix() {
    const pref = $("#matCurve").value;
    const metric = $("#matMetric").value;
    const tenors = ["1Y", "2Y", "3Y", "5Y", "10Y", "20Y", "30Y"].filter((t) => S[pref + t]);
    if (tenors.length < 2) {
      $("#pairMatrix").innerHTML = `<tr><td style="text-align:left;color:var(--mute)">No ${esc(pref)} curve loaded yet.</td></tr>`;
      return;
    }

    let html = `<thead><tr><th>${esc(pref)} (Row − Col)</th>${tenors.map((t) => `<th style="text-align:center">${t}</th>`).join("")}</tr></thead><tbody>`;
    for (const r of tenors) {
      html += `<tr><td><b>${r}</b></td>`;
      for (const c of tenors) {
        if (r === c) {
          html += `<td style="color:var(--mute)">—</td>`;
          continue;
        }
        const pts = computeSpread([{ key: pref + r, w: 1 }, { key: pref + c, w: -1 }]);
        if (!pts || pts.length < 20) {
          html += `<td>–</td>`;
          continue;
        }
        const st = calcStats(pts);
        let txt = "", bg = "transparent", fg = "";
        if (metric === "z") {
          txt = (st.z > 0 ? "+" : "") + st.z.toFixed(1);
          const a = Math.min(1, Math.abs(st.z) / 2.5);
          bg = st.z > 0 ? `rgba(224, 58, 47, ${a * 0.65})` : `rgba(59, 142, 234, ${a * 0.65})`;
          if (Math.abs(st.z) >= 1.5) fg = "color:#fff;font-weight:700";
        } else if (metric === "lvl") {
          txt = st.last.toFixed(0);
        } else if (metric === "pct") {
          txt = st.pct.toFixed(0) + "%";
          const a = Math.abs(st.pct - 50) / 50;
          bg = st.pct > 50 ? `rgba(224, 58, 47, ${a * 0.5})` : `rgba(59, 142, 234, ${a * 0.5})`;
        } else {
          txt = st.d5 == null ? "–" : (st.d5 > 0 ? "+" : "") + st.d5.toFixed(1);
          if (st.d5 != null) {
            const a = Math.min(1, Math.abs(st.d5) / 15);
            bg = st.d5 > 0 ? `rgba(224, 58, 47, ${a * 0.5})` : `rgba(59, 142, 234, ${a * 0.5})`;
          }
        }
        html += `<td class="cell" data-r="${pref + r}" data-c="${pref + c}" style="background:${bg};${fg}" title="${pref + r} − ${pref + c}: ${st.last.toFixed(1)} bp (Z ${st.z.toFixed(2)})">${txt}</td>`;
      }
      html += "</tr>";
    }
    $("#pairMatrix").innerHTML = html + "</tbody>";
  }

  function activeBuilderSeries() {
    const legs = [
      { key: $("#leg1").value, w: parseFloat($("#wt1").value) || 0 },
      { key: $("#leg2").value, w: parseFloat($("#wt2").value) || 0 },
      { key: $("#leg3").value, w: parseFloat($("#wt3").value) || 0 },
    ].filter((l) => l.key && l.w !== 0);
    const label = legs
      .map((l, i) => `${i > 0 && l.w > 0 ? "+" : ""}${l.w === 1 ? "" : l.w === -1 ? "−" : l.w + "×"}${nm(l.key)}`)
      .join(" ");
    return { legs, label, pts: computeSpread(legs) };
  }

  function renderLabAndBacktest() {
    const { label, pts } = activeBuilderSeries();
    if (!pts || pts.length < 25) {
      lineChart($("#labChart"), [], { empty: "Select valid legs to plot spread", h: 220 });
      $("#labMeta").textContent = "";
      $("#btStats").innerHTML = "";
      lineChart($("#btChart"), [], { empty: "Not enough data for backtest", h: 210 });
      return;
    }

    const st = calcStats(pts);
    lineChart($("#labChart"), [{ pts: chartWindow(pts), c: "var(--blue)", n: label }], {
      bands: { m: st.m, sd: st.sd },
      fmt: (v) => v.toFixed(1),
      h: 220,
      zero: true,
    });
    $("#labMeta").textContent = `${label} · Last ${st.last.toFixed(1)} bp · ${windowLabel()} Mean ${st.m.toFixed(1)} · SD ${st.sd.toFixed(1)} · Z ${st.z.toFixed(2)} · Pctile ${st.pct.toFixed(0)}%`;

    runBacktest(label, pts);
  }

  function runBacktest(label, pts) {
    const win = Math.max(20, parseInt($("#btWin").value, 10) || 60);
    const entryZ = Math.max(0.5, parseFloat($("#btEntry").value) || 2.0);
    const exitZ = Math.max(0, parseFloat($("#btExit").value) || 0.5);
    const stopZ = Math.max(entryZ + 0.25, parseFloat($("#btStop").value) || 3.5);
    const maxHold = Math.max(5, parseInt($("#btMaxHold").value, 10) || 30);
    const cost = Math.max(0, parseFloat($("#btCost").value) || 1.0);

    $("#btTitle").textContent = `Rolling Z-Score Mean-Reversion Backtest — ${label}`;

    if (pts.length <= win + 10) {
      $("#btStats").innerHTML = "";
      lineChart($("#btChart"), [], { empty: "Not enough history for rolling window", h: 210 });
      return;
    }

    let pos = 0; // +1 long spread, -1 short spread
    let entryPx = 0;
    let hold = 0;
    let cumPnl = 0;
    let peak = 0;
    let maxDd = 0;
    const trades = [];
    const eq = [];
    const dailyPnl = [];

    for (let i = win; i < pts.length; i++) {
      const slice = pts.slice(i - win, i);
      const mean = slice.reduce((a, b) => a + b[1], 0) / win;
      const sd = Math.sqrt(slice.reduce((a, b) => a + (b[1] - mean) ** 2, 0) / (win - 1)) || 1e-6;
      const [d, px] = pts[i];
      const z = (px - mean) / sd;
      const prevPx = pts[i - 1][1];

      let dayMove = 0;
      if (pos !== 0) {
        dayMove = pos * (px - prevPx);
        cumPnl += dayMove;
        hold++;
        const hitTarget = (pos === -1 && z <= exitZ) || (pos === 1 && z >= -exitZ);
        const hitStop = (pos === -1 && z >= stopZ) || (pos === 1 && z <= -stopZ);
        if (hitTarget || hitStop || hold >= maxHold || i === pts.length - 1) {
          cumPnl -= cost;
          dayMove -= cost;
          const tPnl = pos * (px - entryPx) - cost;
          trades.push({ pnl: tPnl, hold, reason: hitTarget ? "target" : hitStop ? "stop" : "time" });
          pos = 0;
          hold = 0;
        }
      } else {
        if (z >= entryZ) { pos = -1; entryPx = px; hold = 0; }
        else if (z <= -entryZ) { pos = 1; entryPx = px; hold = 0; }
      }

      dailyPnl.push(dayMove);
      if (cumPnl > peak) peak = cumPnl;
      const dd = peak - cumPnl;
      if (dd > maxDd) maxDd = dd;
      eq.push([d, +cumPnl.toFixed(2)]);
    }

    const wins = trades.filter((t) => t.pnl > 0).length;
    const winRate = trades.length ? (wins / trades.length) * 100 : 0;
    const avgTrade = trades.length ? trades.reduce((a, t) => a + t.pnl, 0) / trades.length : 0;
    const avgHold = trades.length ? trades.reduce((a, t) => a + t.hold, 0) / trades.length : 0;
    const dMean = dailyPnl.reduce((a, b) => a + b, 0) / dailyPnl.length;
    const dSd = Math.sqrt(dailyPnl.reduce((a, b) => a + (b - dMean) ** 2, 0) / Math.max(1, dailyPnl.length - 1));
    const sharpe = dSd ? (dMean / dSd) * Math.sqrt(252) : 0;

    $("#btStats").innerHTML = [
      ["Total P&L", `${cumPnl >= 0 ? "+" : ""}${cumPnl.toFixed(1)} bp`, cumPnl >= 0 ? "up" : "dn"],
      ["Trades", `${trades.length}`, ""],
      ["Win Rate", `${winRate.toFixed(0)}%`, winRate >= 55 ? "up" : ""],
      ["Avg Trade", `${avgTrade >= 0 ? "+" : ""}${avgTrade.toFixed(1)} bp`, avgTrade >= 0 ? "up" : "dn"],
      ["Avg Hold", `${avgHold.toFixed(1)} d`, ""],
      ["Max DD", `−${maxDd.toFixed(1)} bp`, "dn"],
      ["Ann. Sharpe", `${sharpe.toFixed(2)}`, sharpe >= 0.7 ? "up" : ""],
    ]
      .map(([l, v, c]) => `<div class="bt-stat"><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`)
      .join("");

    lineChart($("#btChart"), [{ pts: eq, c: cumPnl >= 0 ? "var(--teal)" : "var(--accent)", n: "Cumulative P&L (bp)" }], {
      fmt: (v) => v.toFixed(0) + "bp",
      h: 210,
      zero: true,
    });
  }

  // ---------- Render: Correlations
  function dailyChanges(k, kind) {
    const p = S[k].data;
    const out = new Map();
    for (let i = 1; i < p.length; i++) {
      out.set(p[i][0], kind === "pct" ? (p[i][1] / p[i - 1][1] - 1) * 100 : (p[i][1] - p[i - 1][1]) * 100);
    }
    return out;
  }

  function pearson(a, b) {
    const n = a.length;
    if (n < 10) return null;
    const ma = a.reduce((x, y) => x + y, 0) / n;
    const mb = b.reduce((x, y) => x + y, 0) / n;
    let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) {
      s += (a[i] - ma) * (b[i] - mb);
      sa += (a[i] - ma) ** 2;
      sb += (b[i] - mb) ** 2;
    }
    return sa && sb ? s / Math.sqrt(sa * sb) : null;
  }

  function alignedPairs(ka, kb) {
    const metaA = CORR_KEYS.find((c) => c[0] === ka);
    const metaB = CORR_KEYS.find((c) => c[0] === kb);
    if (!metaA || !metaB || !S[ka] || !S[kb]) return [];
    const A = dailyChanges(ka, metaA[1]);
    const B = dailyChanges(kb, metaB[1]);
    return [...A.keys()].filter((d) => B.has(d)).sort().map((d) => [d, A.get(d), B.get(d)]);
  }

  function renderCorr() {
    const ks = CORR_KEYS.map((c) => c[0]).filter((k) => S[k]);
    if (ks.length < 2) {
      $("#corrHeat").innerHTML = "<tr><td>Not enough series loaded.</td></tr>";
      return;
    }
    const color = (r) => {
      if (r == null) return "transparent";
      const a = Math.min(1, Math.abs(r));
      return r > 0 ? `rgba(224, 58, 47, ${a * 0.72})` : `rgba(59, 142, 234, ${a * 0.72})`;
    };

    let h = `<thead><tr><th></th>${ks.map((k) => `<th style="text-align:center">${esc(nm(k))}</th>`).join("")}</tr></thead><tbody>`;
    for (const a of ks) {
      h += `<tr><td><b>${esc(nm(a))}</b></td>`;
      for (const b of ks) {
        const p = cutWindow(alignedPairs(a, b));
        const r = a === b ? 1 : pearson(p.map((x) => x[1]), p.map((x) => x[2]));
        const strong = r != null && Math.abs(r) > 0.55 ? "color:#fff;font-weight:700" : "";
        h += `<td class="${a === b ? "" : "cell"}" data-a="${a}" data-b="${b}" style="background:${color(r)};${strong}" title="${esc(nm(a))} vs ${esc(nm(b))}: n=${p.length}">${r == null ? "–" : r.toFixed(2)}</td>`;
      }
      h += "</tr>";
    }
    $("#corrHeat").innerHTML = h + "</tbody>";

    const opts = ks.map((k) => `<option value="${k}">${esc(nm(k))}</option>`).join("");
    for (const [selId, def] of [
      ["#corrA", ks.includes("KTBF10Y") ? "KTBF10Y" : ks[0]],
      ["#corrB", ks.includes("UST10Y") ? "UST10Y" : ks[1]],
    ]) {
      const el = $(selId);
      const prev = el.value;
      el.innerHTML = opts;
      el.value = ks.includes(prev) ? prev : def;
    }
    renderRollingCorr();
  }

  function renderRollingCorr() {
    const a = $("#corrA").value;
    const b = $("#corrB").value;
    if (!a || !b || a === b) {
      lineChart($("#rollCorrChart"), [], { empty: "Pick two different series", h: 250 });
      return;
    }
    const p = alignedPairs(a, b);
    const out = [];
    for (let i = 60; i <= p.length; i++) {
      const w = p.slice(i - 60, i);
      const r = pearson(w.map((x) => x[1]), w.map((x) => x[2]));
      if (r != null) out.push([w[59][0], +r.toFixed(3)]);
    }
    lineChart($("#rollCorrChart"), [{ pts: chartWindow(out), c: "var(--blue)", n: `${nm(a)} vs ${nm(b)}` }], {
      fmt: (v) => v.toFixed(2),
      h: 250,
      zero: true,
      empty: "Not enough overlapping history",
    });
  }

  // ---------- Render: News
  function ago(t) {
    const m = (Date.now() - Date.parse(t)) / 6e4;
    if (m < 60) return Math.max(1, Math.round(m)) + "m ago";
    if (m < 1440) return Math.round(m / 60) + "h ago";
    return Math.round(m / 1440) + "d ago";
  }

  function renderNews() {
    const all = D?.news || [];
    const tags = ["All", ...new Set(all.map((n) => n.tag))];
    $("#newsChips").innerHTML = tags
      .map((t) => `<button class="chip" type="button" aria-pressed="${t === newsTag}" data-tag="${esc(t)}">${esc(t)}</button>`)
      .join("");

    const q = newsQuery.trim().toLowerCase();
    const filtered = all.filter(
      (n) =>
        (newsTag === "All" || n.tag === newsTag) &&
        (!q || n.title.toLowerCase().includes(q) || (n.source || "").toLowerCase().includes(q))
    );
    const shown = newsAll ? filtered : filtered.slice(0, 12);
    $("#newsMoreBtn").hidden = filtered.length <= 12;
    $("#newsMoreBtn").textContent = newsAll ? "Show fewer" : `Show all ${filtered.length} headlines`;

    $("#newsList").innerHTML = shown.length
      ? shown
          .map(
            (n) => `<a class="news-item" href="${esc(n.url)}" target="_blank" rel="noopener">
              <div class="news-title">${esc(n.title)}</div>
              <div class="news-meta"><span class="tag">${esc(n.tag)}</span><span>${esc(n.source || "Wire")}</span><span>·</span><span>${n.time ? esc(ago(n.time)) : ""}</span></div>
            </a>`
          )
          .join("")
      : '<p class="sec-sub">No matching headlines in this pull.</p>';
  }

  // ---------- Render: Sources & Log
  function renderSources() {
    const order = [
      "KTB1Y", "KTB2Y", "KTB3Y", "KTB5Y", "KTB10Y", "KTB20Y", "KTB30Y", "CD91",
      "KTBF3Y", "KTBF10Y",
      "UST3M", "UST1Y", "UST2Y", "UST3Y", "UST5Y", "UST10Y", "UST20Y", "UST30Y",
      "SOFR", "SOFR30", "SOFR90", "USDKRW", "KOSPI", "DXY",
      "IRS2Y", "IRS5Y", "IRS10Y", "CCS2Y", "CCS5Y", "CCS10Y",
    ];
    const extra = Object.keys(S).filter((k) => !order.includes(k));
    const liveCnt = Object.values(S).filter((s) => s.kind === "live").length;
    $("#srcSummary").textContent = `${liveCnt} live · ${Object.keys(S).length} total active`;

    $("#srcTable tbody").innerHTML = [...order, ...extra]
      .map((k) => {
        const s = S[k];
        return `<tr>
          <td><b>${esc(nm(k))}</b></td>
          <td><span class="tag ${s ? esc(s.kind) : "missing"}">${s ? esc(s.kind) : "missing"}</span></td>
          <td class="mono">${s ? esc(s.data.at(-1)[0]) : "–"}</td>
          <td class="mono">${s ? s.data.length : "–"}</td>
          <td style="text-align:left;white-space:normal;color:var(--ink-soft)">${
            s
              ? esc(s.source)
              : /^(IRS|CCS)/.test(k)
              ? "No free public feed — paste CSV on the right."
              : "Not loaded in latest fetch."
          }</td>
        </tr>`;
      })
      .join("");

    const logs = D?.log || [];
    $("#fetchLog").textContent = logs.length
      ? logs.map((l) => `${l.ok ? "[OK] " : "[ERR]"} ${l.source}: ${l.msg}`).join("\n")
      : "No log entries.";
  }

  // ---------- CSV Parsing & Data Build
  function parseCSV(txt) {
    const lines = txt.trim().split(/\r?\n/).map((l) => l.split(/[,\t]/).map((x) => x.trim()));
    if (lines.length < 2) throw new Error("CSV needs a header row and at least one data row");
    const hdr = lines[0];
    const di = hdr.findIndex((h) => /date/i.test(h));
    if (di < 0) throw new Error("Header must include a 'date' column");
    const out = {};
    hdr.forEach((h, i) => {
      if (i === di) return;
      const k = h.toUpperCase().replace(/\s+/g, "");
      if (!/^(IRS|CCS)\d+Y$|^CD91$/.test(k)) return;
      const pts = lines
        .slice(1)
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r[di] || "") && r[i] !== "" && !isNaN(+r[i]))
        .map((r) => [r[di], +r[i]])
        .sort((a, b) => (a[0] < b[0] ? -1 : 1));
      if (pts.length) {
        out[k] = {
          label: nm(k),
          unit: "%",
          source: "Desk CSV (browser localStorage)",
          kind: "manual",
          data: pts,
        };
      }
    });
    if (!Object.keys(out).length) throw new Error("No valid IRS/CCS/CD91 columns found");
    return out;
  }

  function buildSeries() {
    S = { ...(D?.series || {}) };
    try {
      const saved = localStorage.getItem(LS_CSV);
      if (saved) {
        Object.assign(S, parseCSV(saved));
        $("#csvPaste").value = saved;
      }
    } catch {}
    // Client-side futures proxy fallback
    const px = (y, n) => {
      const r = y / 200;
      let sum = 0;
      for (let i = 1; i <= 2 * n; i++) sum += 2.5 / (1 + r) ** i;
      return sum + 100 / (1 + r) ** (2 * n);
    };
    for (const [k, src, n] of [["KTBF3Y", "KTB3Y", 3], ["KTBF10Y", "KTB10Y", 10]]) {
      if (!S[k] && S[src]) {
        S[k] = {
          label: `${k} (yield-implied)`,
          unit: "price",
          kind: "proxy",
          source: `Proxy: 5% coupon ${n}Y notional priced off cash ${src}`,
          data: S[src].data.map(([d, v]) => [d, +px(v, n).toFixed(4)]),
        };
      }
    }
  }

  function renderAll() {
    renderKpis();
    renderNotices();
    renderCurves();
    renderTiles();
    renderSignals();
    populateBuilderSelects();
    renderPairMatrix();
    renderLabAndBacktest();
    renderCorr();
    renderNews();
    renderSources();
  }

  async function loadData(bust = false) {
    $("#asof").textContent = "Loading live market data…";
    try {
      const r = await fetch("data/krw.json" + (bust ? "?t=" + Date.now() : ""));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      D = await r.json();
      buildSeries();
      const gen = new Date(D.generated);
      const ageHrs = (Date.now() - gen.getTime()) / 36e5;
      $("#statusDot").className = "status-dot" + (ageHrs > 48 ? " stale" : "");
      $("#asof").textContent = `Updated ${gen.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · EOD public feeds`;
      renderAll();
    } catch (e) {
      $("#statusDot").className = "status-dot err";
      $("#asof").textContent = `Could not load data/krw.json (${e.message})`;
    }
  }

  // ---------- Theme
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $("#themeBtn").textContent = t === "light" ? "Dark" : "Light";
    try { localStorage.setItem(LS_THEME, t); } catch {}
  }

  const initTheme = (() => {
    try {
      const s = localStorage.getItem(LS_THEME);
      if (s === "light" || s === "dark") return s;
    } catch {}
    return "dark";
  })();
  applyTheme(initTheme);

  // ---------- Events
  $("#themeBtn").addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
  });

  $("#lbSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-lb]");
    if (!b) return;
    $$("#lbSeg button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    const v = b.dataset.lb;
    if (v === "custom") {
      lbMode = "custom";
      $("#customRange").classList.add("open");
      if (!$("#dateFrom").value) {
        const d = new Date();
        d.setFullYear(d.getFullYear() - 1);
        $("#dateFrom").value = d.toISOString().slice(0, 10);
        $("#dateTo").value = new Date().toISOString().slice(0, 10);
      }
      dateFrom = $("#dateFrom").value;
      dateTo = $("#dateTo").value;
    } else {
      lbMode = parseInt(v, 10);
      $("#customRange").classList.remove("open");
    }
    if (D) {
      renderSignals();
      renderPairMatrix();
      renderLabAndBacktest();
      renderCorr();
    }
  });

  for (const id of ["#dateFrom", "#dateTo"]) {
    $(id).addEventListener("change", () => {
      dateFrom = $("#dateFrom").value;
      dateTo = $("#dateTo").value;
      if (D && lbMode === "custom") {
        renderSignals();
        renderPairMatrix();
        renderLabAndBacktest();
        renderCorr();
      }
    });
  }

  $("#curveModeSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (!b) return;
    $$("#curveModeSeg button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    curveMode = b.dataset.mode;
    if (D) renderCurves();
  });

  $("#sigTable thead").addEventListener("click", (e) => {
    const th = e.target.closest("th.sort");
    if (!th) return;
    const col = th.dataset.sort;
    if (sortCol === col) sortDir *= -1;
    else { sortCol = col; sortDir = -1; }
    renderSignals();
  });

  $("#sigTable tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (!tr) return;
    selectedSpread = tr.dataset.id;
    renderSignals();
  });

  $("#zSnap").addEventListener("click", (e) => {
    const row = e.target.closest(".zrow[data-id]");
    if (!row) return;
    selectedSpread = row.dataset.id;
    renderSignals();
  });

  $("#matCurve").addEventListener("change", renderPairMatrix);
  $("#matMetric").addEventListener("change", renderPairMatrix);

  $("#pairMatrix").addEventListener("click", (e) => {
    const td = e.target.closest("td.cell");
    if (!td) return;
    $("#leg1").value = td.dataset.r;
    $("#wt1").value = 1;
    $("#leg2").value = td.dataset.c;
    $("#wt2").value = -1;
    $("#leg3").value = "";
    $("#wt3").value = 0;
    renderLabAndBacktest();
  });

  for (const id of ["#leg1", "#wt1", "#leg2", "#wt2", "#leg3", "#wt3"]) {
    $(id).addEventListener("change", renderLabAndBacktest);
  }

  $("#btRunBtn").addEventListener("click", renderLabAndBacktest);

  $("#saveSpreadBtn").addEventListener("click", () => {
    const { legs, label } = activeBuilderSeries();
    if (!legs.length) return;
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(LS_SAVED) || "[]"); } catch {}
    if (!saved.find((x) => x.label === label)) {
      saved.push({ label, legs });
      try { localStorage.setItem(LS_SAVED, JSON.stringify(saved)); } catch {}
      renderSavedSelect();
    }
  });

  $("#savedSpreads").addEventListener("change", (e) => {
    const idx = parseInt(e.target.value, 10);
    if (isNaN(idx)) return;
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(LS_SAVED) || "[]"); } catch {}
    const item = saved[idx];
    if (!item) return;
    const [a, b, c] = item.legs;
    $("#leg1").value = a?.key || ""; $("#wt1").value = a?.w ?? 0;
    $("#leg2").value = b?.key || ""; $("#wt2").value = b?.w ?? 0;
    $("#leg3").value = c?.key || ""; $("#wt3").value = c?.w ?? 0;
    renderLabAndBacktest();
  });

  $("#corrHeat").addEventListener("click", (e) => {
    const td = e.target.closest("td.cell");
    if (!td) return;
    $("#corrA").value = td.dataset.a;
    $("#corrB").value = td.dataset.b;
    renderRollingCorr();
  });

  $("#corrA").addEventListener("change", renderRollingCorr);
  $("#corrB").addEventListener("change", renderRollingCorr);

  $("#newsChips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tag]");
    if (!b) return;
    newsTag = b.dataset.tag;
    renderNews();
  });

  $("#newsSearch").addEventListener("input", (e) => {
    newsQuery = e.target.value;
    renderNews();
  });

  $("#newsMoreBtn").addEventListener("click", () => {
    newsAll = !newsAll;
    renderNews();
  });

  // Desk CSV apply / clear / drag-and-drop
  $("#csvApplyBtn").addEventListener("click", () => {
    try {
      const txt = $("#csvPaste").value;
      const parsed = parseCSV(txt);
      try { localStorage.setItem(LS_CSV, txt); } catch {}
      buildSeries();
      renderAll();
      $("#csvMsg").textContent = "Loaded: " + Object.keys(parsed).join(", ");
    } catch (e) {
      $("#csvMsg").textContent = e.message;
    }
  });

  $("#csvClearBtn").addEventListener("click", () => {
    try { localStorage.removeItem(LS_CSV); } catch {}
    $("#csvPaste").value = "";
    buildSeries();
    renderAll();
    $("#csvMsg").textContent = "Cleared local CSV";
  });

  const dz = $("#csvDrop");
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("drag");
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    file.text().then((t) => {
      $("#csvPaste").value = t;
      $("#csvApplyBtn").click();
    });
  });

  // Refresh modal & GitHub Actions workflow dispatch
  const modal = $("#refreshModal");
  $("#refreshBtn").addEventListener("click", () => {
    try { $("#ghPatInput").value = localStorage.getItem(LS_PAT) || ""; } catch {}
    $("#refreshStatus").textContent = "";
    modal.classList.add("open");
  });
  $("#modalCloseBtn").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.classList.remove("open"); });

  $("#reloadJsonBtn").addEventListener("click", async () => {
    $("#refreshStatus").textContent = "Reloading published data/krw.json…";
    await loadData(true);
    $("#refreshStatus").textContent = "Reloaded latest published data.";
  });

  $("#clearPatBtn").addEventListener("click", () => {
    try { localStorage.removeItem(LS_PAT); } catch {}
    $("#ghPatInput").value = "";
    $("#refreshStatus").textContent = "Cleared saved token from browser.";
  });

  $("#dispatchBtn").addEventListener("click", async () => {
    const tok = $("#ghPatInput").value.trim();
    if (!tok) {
      $("#refreshStatus").textContent = "Paste a fine-grained GitHub PAT with Actions: Read & Write first.";
      return;
    }
    try { localStorage.setItem(LS_PAT, tok); } catch {}
    const st = $("#refreshStatus");
    st.textContent = "Dispatching Refresh data workflow…";
    try {
      const headers = {
        Authorization: `Bearer ${tok}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      };
      const disp = await fetch(
        `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
        { method: "POST", headers, body: JSON.stringify({ ref: "main" }) }
      );
      if (!disp.ok) throw new Error(`GitHub API HTTP ${disp.status}`);
      st.textContent = "Workflow dispatched! Waiting for GitHub Actions to refresh & deploy (~2 min)…";
      const prevGen = D?.generated;
      for (let i = 0; i < 36; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const r = await fetch("data/krw.json?t=" + Date.now());
        if (r.ok) {
          const j = await r.json();
          if (j.generated && j.generated !== prevGen) {
            D = j;
            buildSeries();
            renderAll();
            st.textContent = `Live refresh complete! Updated ${new Date(j.generated).toLocaleString()}.`;
            return;
          }
        }
        st.textContent = `Workflow running & deploying… (${(i + 1) * 5}s)`;
      }
      st.textContent = "Workflow is still deploying on GitHub Pages. Click Reload Published Data in a minute.";
    } catch (e) {
      st.textContent = `Dispatch failed: ${e.message}`;
    }
  });

  // Boot
  loadData();
})();
