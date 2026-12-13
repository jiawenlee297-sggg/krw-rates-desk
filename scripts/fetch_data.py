"""Fetch live public KRW & SGD rates, IRS/OIS/CCS curves, money markets, UST, SOFR, FX/equities, and news.

All primary feeds are free and require no API keys:
  KRW:
  - Naver Finance (Refinitiv): KTB 1Y, 2Y, 3Y, 5Y, 10Y, 20Y, 30Y daily yields (3Y history)
  - SMBS (Seoul Money Brokerage Services):
      * Public XML: 3Y daily history for IRS 1Y/3Y/5Y, CCS/CRS 1Y/3Y/5Y, CD91, CP91, MSB1Y/2Y, Corp 3Y AA-
      * Public daily curve pages: Full 10-tenor IRS & CCS/CRS curves (1Y-20Y), incrementally backfilled.
  - Yahoo Finance: USDKRW, KOSPI, DXY
  SGD:
  - MAS (Monetary Authority of Singapore):
      * BenchmarkPricesAndYields CSV: 3Y daily SGS yields (6M, 1Y T-Bills; 2Y, 5Y, 10Y, 15Y, 20Y, 30Y, 50Y)
      * DomesticInterestRates CSV: 3Y daily SORA O/N and 1M/3M/6M Compounded SORA
  - BlueGamma: Live daily SGD SORA OIS swap curve (6M, 1Y, 2Y, 3Y, 4Y, 5Y, 7Y, 10Y, 15Y, 20Y, 30Y; 1Y+ history)
  - Yahoo Finance: USDSGD, STI (^STI)
  Global & News:
  - US Treasury: Daily Par Yield Curve (3M, 1Y, 2Y, 3Y, 5Y, 7Y, 10Y, 20Y, 30Y)
  - NY Fed: SOFR overnight and 30D/90D compounded averages
  - Google News RSS: Korea (BOK/KTB/FX/Macro) & Singapore (MAS/SGS/SORA/FX/Macro) headlines

Optional enhancements:
  - ECOS_API_KEY secret: Bank of Korea ECOS (KOFIA official closing yields + CD91 + Call O/N)
  - data/manual/irs_ccs.csv: desk-supplied overrides (e.g. KRW 30Y IRS/CCS, SGD CCS)
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
import csv
import datetime as dt
import email.utils
import html
import io
import json
import os
import re
import time
import traceback
import urllib.parse
import xml.etree.ElementTree as ET
import requests

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "data", "krw.json")
MANUAL = os.path.join(ROOT, "data", "manual", "irs_ccs.csv")
UA = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}
TODAY = dt.date.today()
START = TODAY - dt.timedelta(days=int(os.environ.get("HISTORY_DAYS", "1100")))
SMBS_CURVE_DAYS = int(os.environ.get("SMBS_CURVE_DAYS", "260"))
SMBS_TENORS = ["1Y", "2Y", "3Y", "4Y", "5Y", "7Y", "10Y", "12Y", "15Y", "20Y"]

log = []
series = {}
prev_series = {}


def load_previous():
    global prev_series
    if os.path.exists(OUT):
        try:
            with open(OUT) as f:
                prev_series = json.load(f).get("series", {})
        except Exception:
            prev_series = {}


def note(src, ok, msg):
    log.append({"source": src, "ok": ok, "msg": str(msg)[:400]})
    print(("OK  " if ok else "ERR ") + src + ": " + str(msg)[:400], flush=True)


def put(key, label, unit, source, kind, pts, merge_prev=False, min_pts=5):
    cleaned = {}
    start_iso = START.isoformat()
    if merge_prev and key in prev_series:
        prev_src = prev_series[key].get("source", "")
        # Only merge history from compatible sources (avoid mixing BlueGamma into SMBS)
        if not ("BlueGamma" in prev_src and "SMBS" in source):
            for d, v in prev_series[key].get("data", []):
                if d and v is not None and d >= start_iso:
                    cleaned[d] = float(v)
    for d, v in pts:
        if d and v is not None and d >= start_iso:
            cleaned[d] = float(v)
    ordered = sorted(cleaned.items())
    if len(ordered) < min_pts:
        raise ValueError(f"only {len(ordered)} points")
    series[key] = {
        "label": label,
        "unit": unit,
        "source": source,
        "kind": kind,
        "data": [[d, round(v, 4)] for d, v in ordered],
    }
    note(f"{key} <- {source}", True, f"{len(ordered)} pts, last {ordered[-1]}")


def attempt(name, fn):
    try:
        fn()
    except Exception as e:
        note(name, False, f"{type(e).__name__}: {e}")
        traceback.print_exc()


def num(x):
    x = (x or "").strip().replace(",", "").replace("%", "")
    try:
        return float(x)
    except ValueError:
        return None


def norm_smbs_date(s):
    s = (s or "").strip()
    m = re.match(r"^(\d{4})[./-](\d{2})[./-](\d{2})$", s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    m2 = re.match(r"^(\d{2})[./-](\d{2})[./-](\d{2})$", s)
    if m2:
        yy = int(m2.group(1))
        century = 2000 if yy < 80 else 1900
        return f"{century + yy}-{m2.group(2)}-{m2.group(3)}"
    return None


def get_with_retry(url, params=None, headers=None, timeout=30, retries=3):
    last_err = None
    for i in range(retries):
        try:
            r = requests.get(url, params=params, headers=headers or UA, timeout=timeout)
            r.raise_for_status()
            return r
        except Exception as e:
            last_err = e
            time.sleep(0.5 * (i + 1))
    raise last_err


# ---------------------------------------------------------------- SMBS Public XML (IRS 1/3/5Y, CCS 1/3/5Y, CD91, MSB, Corp)
def parse_smbs_multiseries_xml(url, prefix, source_label):
    r = get_with_retry(url, timeout=30)
    txt = r.text
    cats = [norm_smbs_date(m) for m in re.findall(r"<category[^>]*label=['\"]([^'\"]+)['\"]", txt)]
    datasets = re.findall(r"<dataset\s+[^>]*seriesName=['\"]([^'\"]+)['\"][^>]*>([\s\S]*?)</dataset>", txt)
    if not cats or not datasets:
        raise ValueError(f"unexpected SMBS XML ({len(cats)} cats, {len(datasets)} datasets)")
    for sname, body in datasets:
        m_ten = re.match(r"^(\d+Y)", sname.strip(), re.I)
        if not m_ten:
            continue
        tenor = m_ten.group(1).upper()
        vals = re.findall(r"<set[^>]*value=['\"]([^'\"]*)['\"]", body)
        pts = []
        for d, vs in zip(cats, vals):
            v = num(vs)
            if d and v is not None and v != 0:
                pts.append((d, v))
        key = f"{prefix}{tenor}"
        attempt(
            f"smbs {key}",
            lambda key=key, tenor=tenor, pts=pts: put(
                key, f"{prefix} {tenor}", "%", source_label, "live", pts
            ),
        )
    return [c for c in cats if c]


def decode_smbs_table(raw_html):
    def rep(m):
        s = re.sub(r"%_[A-Za-z]", "%", m.group(1))
        return urllib.parse.unquote(s)

    dec = re.sub(
        r"<script[^>]*>\s*d\d*\(\s*['\"]([^'\"]+)['\"]\s*\)\s*;?\s*</script>",
        rep,
        raw_html,
        flags=re.I,
    )
    m = re.search(r'<table[^>]*summary="Tenure/Receive/Mid/Pay"[^>]*>([\s\S]*?)</table>', dec, re.I)
    if not m:
        return {}
    rows = []
    for row in re.findall(r"<tr[^>]*>([\s\S]*?)</tr>", m.group(1), re.I):
        cells = [
            re.sub(r"<[^>]+>", "", c).strip()
            for c in re.findall(r"<t[hd][^>]*>([\s\S]*?)</t[hd]>", row, re.I)
        ]
        if cells:
            rows.append(cells)
    if len(rows) < 3:
        return {}
    hdr = rows[0]
    mid_row = next((r for r in rows[1:] if r and r[0].lower() == "mid"), None)
    if not mid_row:
        return {}
    out = {}
    for ten, val in zip(hdr[1:], mid_row[1:]):
        t = ten.strip().upper()
        v = num(val)
        if t in SMBS_TENORS and v is not None and v != 0:
            out[t] = v
    return out


def fetch_smbs_full_curve(endpoint, prefix, source_label, trading_dates):
    """Fetch full 10-tenor SMBS curve (1Y..20Y) for dates not yet cached in prev_series."""
    url = f"http://www.smbs.biz/Eng/Exchange/{endpoint}"
    # Check which dates already exist in prev_series for the 10Y tenor (from SMBS)
    ref_key = f"{prefix}10Y"
    cached_dates = set()
    if ref_key in prev_series and "SMBS" in prev_series[ref_key].get("source", ""):
        cached_dates = {d for d, _ in prev_series[ref_key].get("data", [])}

    target_dates = sorted(set(trading_dates))[-SMBS_CURVE_DAYS:]
    # Always refresh the latest 3 business days + any uncached dates in the last SMBS_CURVE_DAYS
    recent_cut = set(target_dates[-3:]) if target_dates else set()
    to_fetch = [d for d in target_dates if d not in cached_dates or d in recent_cut]
    note(f"smbs {prefix} full-curve", True, f"fetching {len(to_fetch)} of {len(target_dates)} trading days")

    acc = {t: [] for t in SMBS_TENORS}

    def fetch_day(d):
        y, mo, da = d.split("-")
        payload = {
            "StrSch_Year": y, "StrSch_Month": mo, "StrSch_Day": da,
            "StrSchFull3": f"{y}.{mo}.{da}",
            "StrSch_sYear": y, "StrSch_sMonth": mo, "StrSch_sDay": da,
            "StrSch_eYear": y, "StrSch_eMonth": mo, "StrSch_eDay": da,
        }
        for i in range(3):
            try:
                r = requests.post(url, data=payload, headers=UA, timeout=20)
                r.raise_for_status()
                return d, decode_smbs_table(r.text)
            except Exception:
                time.sleep(0.4 * (i + 1))
        return d, {}

    # Always fetch the latest published table via synchronous GET first so today's date is never missed
    try:
        r0 = get_with_retry(url, timeout=20)
        latest_vals = decode_smbs_table(r0.text)
        latest_date = target_dates[-1] if target_dates else TODAY.isoformat()
        for t, v in latest_vals.items():
            acc[t].append((latest_date, v))
    except Exception as e:
        note(f"smbs {prefix} latest GET", False, e)

    if to_fetch:
        with ThreadPoolExecutor(max_workers=3) as ex:
            futs = [ex.submit(fetch_day, d) for d in to_fetch]
            for fut in as_completed(futs):
                d, vals = fut.result()
                for t, v in vals.items():
                    acc[t].append((d, v))

    # Merge into series: for 1Y/3Y/5Y preserve 3Y XML history and patch latest days;
    # for 2Y/4Y/7Y/10Y/12Y/15Y/20Y merge with prev_series SMBS cache.
    for t in SMBS_TENORS:
        key = f"{prefix}{t}"
        pts = acc[t]
        if key in series:
            # Merge any newer points onto the 3Y XML series
            existing = dict(series[key]["data"])
            for d, v in pts:
                existing[d] = v
            pts_all = sorted(existing.items())
            series[key]["data"] = [[d, round(float(v), 4)] for d, v in pts_all]
        else:
            attempt(
                f"smbs {key}",
                lambda key=key, t=t, pts=pts: put(
                    key, f"{prefix} {t}", "%", source_label, "live", pts, merge_prev=True, min_pts=5
                ),
            )


def smbs_all():
    span = f"{START:%Y-%m-%d}_{TODAY:%Y-%m-%d}"
    irs_dates = []
    crs_dates = []

    def run_irs_xml():
        nonlocal irs_dates
        irs_dates = parse_smbs_multiseries_xml(
            f"http://www.smbs.biz/Exchange/IRS_xml.jsp?arr_value={span}",
            "IRS",
            "SMBS (Seoul Money Brokerage, KRW IRS Mid)",
        )

    def run_crs_xml():
        nonlocal crs_dates
        crs_dates = parse_smbs_multiseries_xml(
            f"http://www.smbs.biz/Exchange/CRS_xml.jsp?arr_value={span}",
            "CCS",
            "SMBS (Seoul Money Brokerage, KRW CRS/CCS Mid)",
        )

    attempt("smbs IRS_xml", run_irs_xml)
    attempt("smbs CRS_xml", run_crs_xml)

    if irs_dates:
        attempt(
            "smbs IRS full curve",
            lambda: fetch_smbs_full_curve(
                "IRS.jsp", "IRS", "SMBS (Seoul Money Brokerage, KRW IRS Mid)", irs_dates
            ),
        )
    if crs_dates:
        attempt(
            "smbs CRS full curve",
            lambda: fetch_smbs_full_curve(
                "CRS.jsp", "CCS", "SMBS (Seoul Money Brokerage, KRW CRS/CCS Mid)", crs_dates
            ),
        )

    bond_targets = [
        ("cd", "CD91", "CD 91D"),
        ("cp", "CP91", "CP 91D"),
        ("t1y", "MSB1Y", "MSB 1Y"),
        ("t2y", "MSB2Y", "MSB 2Y"),
        ("c3y", "CORP3Y", "Corp 3Y AA-"),
    ]
    for code, key, label in bond_targets:
        def fetch_one(code=code, key=key, label=label):
            u = f"http://www.smbs.biz/Bond/BondMajor_xml.jsp?arr_value={span}_{code}"
            r = get_with_retry(u, timeout=30)
            pts = []
            for tag in re.findall(r"<set\s+[^>]+>", r.text):
                ml = re.search(r"label=['\"]([^'\"]+)['\"]", tag)
                mv = re.search(r"value=['\"]([^'\"]+)['\"]", tag)
                if ml and mv:
                    d = norm_smbs_date(ml.group(1))
                    v = num(mv.group(1))
                    if d and v is not None and v > 0:
                        pts.append((d, v))
            put(key, label, "%", f"SMBS / KOFIA ({code})", "live", pts)

        attempt(f"smbs {key}", fetch_one)


# ---------------------------------------------------------------- Yahoo Finance
def yahoo(symbol):
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}"
    p = {
        "period1": int(time.mktime(START.timetuple())),
        "period2": int(time.time()),
        "interval": "1d",
    }
    r = get_with_retry(url, params=p, timeout=30)
    res = r.json()["chart"]["result"][0]
    ts = res["timestamp"]
    cl = res["indicators"]["quote"][0]["close"]
    tz = res["meta"].get("gmtoffset", 0)
    return [
        (dt.datetime.fromtimestamp(t + tz, tz=dt.timezone.utc).date().isoformat(), c)
        for t, c in zip(ts, cl)
        if c is not None
    ]


def yahoo_all():
    targets = [
        ("USDKRW", "KRW=X", "USDKRW", "KRW"),
        ("KOSPI", "^KS11", "KOSPI", "index"),
        ("USDSGD", "SGD=X", "USDSGD", "SGD"),
        ("STI", "^STI", "STI", "index"),
        ("DXY", "DX-Y.NYB", "US Dollar Index (DXY)", "index"),
    ]
    for key, sym, label, unit in targets:
        attempt(
            f"yahoo {sym}",
            lambda key=key, sym=sym, label=label, unit=unit: put(
                key, label, unit, f"Yahoo Finance ({sym})", "live", yahoo(sym)
            ),
        )


# ---------------------------------------------------------------- US Treasury Par Curve
def treasury():
    cols = {
        "3 Mo": "UST3M", "1 Yr": "UST1Y", "2 Yr": "UST2Y", "3 Yr": "UST3Y",
        "5 Yr": "UST5Y", "7 Yr": "UST7Y", "10 Yr": "UST10Y", "20 Yr": "UST20Y", "30 Yr": "UST30Y",
    }
    acc = {k: [] for k in cols.values()}
    for y in range(START.year, TODAY.year + 1):
        u = (
            f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
            f"daily-treasury-rates.csv/{y}/all"
            f"?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv"
        )
        r = get_with_retry(u, timeout=60)
        for row in csv.DictReader(io.StringIO(r.text)):
            parts = (row.get("Date") or "").split("/")
            if len(parts) != 3:
                continue
            m, d_, yy = parts
            d = f"{yy}-{m.zfill(2)}-{d_.zfill(2)}"
            for c, k in cols.items():
                v = num(row.get(c))
                if v is not None:
                    acc[k].append((d, v))
    for k, pts in acc.items():
        if pts:
            attempt(
                f"ust {k}",
                lambda k=k, pts=pts: put(
                    k, k.replace("UST", "UST "), "%", "US Treasury par yield curve", "live", pts
                ),
            )
    if "UST10Y" not in series:
        attempt(
            "yahoo ^TNX",
            lambda: put("UST10Y", "UST 10Y", "%", "Yahoo Finance (^TNX)", "live", yahoo("^TNX")),
        )


# ---------------------------------------------------------------- NY Fed SOFR
def nyfed():
    base = "https://markets.newyorkfed.org/api/rates/secured"
    p = {"startDate": START.isoformat(), "endDate": TODAY.isoformat()}
    rows = get_with_retry(f"{base}/sofr/search.json", params=p, timeout=60).json()["refRates"]
    put(
        "SOFR", "SOFR O/N", "%", "NY Fed (SOFR)", "live",
        [(row["effectiveDate"], row["percentRate"]) for row in rows],
    )
    rows2 = get_with_retry(f"{base}/sofrai/search.json", params=p, timeout=60).json()["refRates"]
    for fld, key, lab in [("average30day", "SOFR30", "SOFR 30D Avg"), ("average90day", "SOFR90", "SOFR 90D Avg")]:
        attempt(
            f"nyfed {key}",
            lambda fld=fld, key=key, lab=lab: put(
                key, lab, "%", "NY Fed (SOFR averages)", "live",
                [(row["effectiveDate"], row.get(fld)) for row in rows2],
            ),
        )


# ---------------------------------------------------------------- Bank of Korea ECOS (optional key)
ECOS_NAMES = {
    "KTB1Y": ("국고채(1년)", "KTB 1Y"), "KTB2Y": ("국고채(2년)", "KTB 2Y"),
    "KTB3Y": ("국고채(3년)", "KTB 3Y"), "KTB5Y": ("국고채(5년)", "KTB 5Y"),
    "KTB10Y": ("국고채(10년)", "KTB 10Y"), "KTB20Y": ("국고채(20년)", "KTB 20Y"),
    "KTB30Y": ("국고채(30년)", "KTB 30Y"), "CD91": ("CD(91일)", "CD 91D"),
    "CALL": ("콜금리(1일,전체거래)", "Call O/N"),
}


def ecos():
    key = os.environ.get("ECOS_API_KEY", "").strip()
    if not key:
        raise RuntimeError("no ECOS_API_KEY secret set (optional; KTB/CD91 load from Naver & SMBS)")
    base = "https://ecos.bok.or.kr/api"
    items = get_with_retry(f"{base}/StatisticItemList/{key}/json/kr/1/200/817Y002", timeout=60).json()
    if "StatisticItemList" not in items:
        raise RuntimeError(f"ECOS item list error: {items}")
    codes = {}
    for row in items["StatisticItemList"]["row"]:
        nm = re.sub(r"\s", "", row.get("ITEM_NAME", ""))
        for k, (want, _) in ECOS_NAMES.items():
            if nm == want and row.get("CYCLE") == "D":
                codes[k] = row["ITEM_CODE"]
    note("ecos item codes", True, codes)
    for k, item in codes.items():
        def one(k=k, item=item):
            url = f"{base}/StatisticSearch/{key}/json/kr/1/5000/817Y002/D/{START:%Y%m%d}/{TODAY:%Y%m%d}/{item}"
            rows = get_with_retry(url, timeout=60).json()["StatisticSearch"]["row"]
            pts = [
                (f"{r['TIME'][:4]}-{r['TIME'][4:6]}-{r['TIME'][6:]}", float(r["DATA_VALUE"]))
                for r in rows if r.get("DATA_VALUE") not in (None, "")
            ]
            put(k, ECOS_NAMES[k][1], "%", "Bank of Korea ECOS (KOFIA closing yields)", "live", pts)

        attempt(f"ecos {k}", one)


# ---------------------------------------------------------------- Naver Finance (KTB curve, no key)
NAVER_BONDS = {
    "KTB1Y": ("KR1YT=RR", "KTB 1Y"), "KTB2Y": ("KR2YT=RR", "KTB 2Y"),
    "KTB3Y": ("KR3YT=RR", "KTB 3Y"), "KTB5Y": ("KR5YT=RR", "KTB 5Y"),
    "KTB10Y": ("KR10YT=RR", "KTB 10Y"), "KTB20Y": ("KR20YT=RR", "KTB 20Y"),
    "KTB30Y": ("KR30YT=RR", "KTB 30Y"),
}


def naver_bond(code, pages=40):
    pts = []
    for p in range(1, pages + 1):
        r = get_with_retry(
            "https://m.stock.naver.com/front-api/marketIndex/prices",
            params={"category": "bond", "reutersCode": code, "page": p, "pageSize": 60},
            timeout=20,
        )
        rows = r.json().get("result") or []
        if not rows:
            break
        for row in rows:
            d = str(row.get("localTradedAt", ""))[:10]
            v = num(str(row.get("closePrice", "")))
            if d and v is not None:
                pts.append((d, v))
        if pts and pts[-1][0] < START.isoformat():
            break
    return pts


def naver_all():
    for k, (code, label) in NAVER_BONDS.items():
        if k in series:
            continue
        attempt(
            f"naver {code}",
            lambda k=k, code=code, label=label: put(
                k, label, "%", f"Naver Finance ({code}, Refinitiv)", "live", naver_bond(code)
            ),
        )


# ---------------------------------------------------------------- Yield-implied KTB futures proxies
def futures_proxy():
    def px(y, n):
        r = y / 200.0
        return sum(2.5 / (1 + r) ** i for i in range(1, 2 * n + 1)) + 100 / (1 + r) ** (2 * n)

    for k, src, n, label in [("KTBF3Y", "KTB3Y", 3, "KTB 3Y futures"), ("KTBF10Y", "KTB10Y", 10, "KTB 10Y futures")]:
        if k in series or src not in series:
            continue
        attempt(
            f"proxy {k}",
            lambda k=k, src=src, n=n, label=label: put(
                k, label + " (yield-implied)", "price",
                f"Proxy: 5% coupon {n}Y notional priced off cash {src}", "proxy",
                [(d, px(v, n)) for d, v in series[src]["data"]],
            ),
        )


# ---------------------------------------------------------------- MAS Official SGS Benchmark Yields & SORA (Singapore)
MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def parse_mas_csv_rows(text):
    """Parse MAS WebForms CSV with carried-forward Year, Mon, Day in columns 0..2."""
    header = None
    rows_out = []
    cur_y, cur_m = None, None
    for row in csv.reader(io.StringIO(text)):
        if not row:
            continue
        joined = ",".join(row)
        if header is None:
            if len(row) >= 4 and (
                "Average Buying Rates" in joined or "SORA" in joined
            ):
                header = [c.strip() for c in row]
            continue
        if len(row) < 4:
            continue
        y_s, m_s, d_s = row[0].strip(), row[1].strip(), row[2].strip()
        if y_s.isdigit() and len(y_s) == 4:
            cur_y = int(y_s)
        if m_s and m_s[:3].lower() in MONTHS:
            cur_m = MONTHS[m_s[:3].lower()]
        if not (cur_y and cur_m and d_s.isdigit()):
            continue
        day = int(d_s)
        if not (1 <= day <= 31):
            continue
        iso = f"{cur_y:04d}-{cur_m:02d}-{day:02d}"
        rows_out.append((iso, row))
    return header or [], rows_out


def mas_sgs():
    s = requests.Session()
    s.headers.update(UA)
    u = "https://eservices.mas.gov.sg/statistics/fdanet/BenchmarkPricesAndYields.aspx"
    g = s.get(u, timeout=30)
    g.raise_for_status()
    cbs = re.findall(r'<input[^>]+type="checkbox"[^>]+name="([^"]+)"', g.text, re.I)
    hidden = dict(re.findall(r'<input[^>]+type="hidden"[^>]+name="([^"]+)"[^>]*value="([^"]*)"', g.text, re.I))
    form = dict(hidden)
    form.update({
        "ctl00$ContentPlaceHolder1$StartYearDropDownList": str(START.year),
        "ctl00$ContentPlaceHolder1$StartMonthDropDownList": str(START.month),
        "ctl00$ContentPlaceHolder1$EndYearDropDownList": str(TODAY.year),
        "ctl00$ContentPlaceHolder1$EndMonthDropDownList": str(TODAY.month),
        "ctl00$ContentPlaceHolder1$FrequencyDropDownList": "D",
        "ctl00$ContentPlaceHolder1$DownloadButton": "Download",
    })
    for cb in cbs:
        if "Yield" in cb:
            form[cb] = "on"
    p = s.post(u, data=form, timeout=45)
    p.raise_for_status()
    header, rows = parse_mas_csv_rows(p.text)
    if not header or not rows:
        raise RuntimeError(f"MAS SGS CSV parse empty (len={len(p.text)})")

    col_map = [
        ("6-Month T-Bill Yield", "SGS6M", "SGS 6M T-Bill", "MAS (SGS Benchmark T-Bill Yields)"),
        ("1-Year T-Bill Yield", "SGS1Y", "SGS 1Y T-Bill", "MAS (SGS Benchmark T-Bill Yields)"),
        ("2-Year Bond Yield", "SGS2Y", "SGS 2Y", "MAS (SGS Benchmark Bond Yields)"),
        ("5-Year Bond Yield", "SGS5Y", "SGS 5Y", "MAS (SGS Benchmark Bond Yields)"),
        ("7-Year Bond Yield", "SGS7Y", "SGS 7Y", "MAS (SGS Benchmark Bond Yields)"),
        ("10-Year Bond Yield", "SGS10Y", "SGS 10Y", "MAS (SGS Benchmark Bond Yields)"),
        ("15-Year Bond Yield", "SGS15Y", "SGS 15Y", "MAS (SGS Benchmark Bond Yields)"),
        ("20-Year Bond Yield", "SGS20Y", "SGS 20Y", "MAS (SGS Benchmark Bond Yields)"),
        ("30-Year Bond Yield", "SGS30Y", "SGS 30Y", "MAS (SGS Benchmark Bond Yields)"),
        ("50-Year Bond Yield", "SGS50Y", "SGS 50Y", "MAS (SGS Benchmark Bond Yields)"),
    ]
    for substr, key, label, src in col_map:
        idx = next((i for i, h in enumerate(header) if substr in h), None)
        if idx is None:
            continue
        pts = []
        for d, row in rows:
            if idx < len(row):
                v = num(row[idx])
                if v is not None and v > 0:
                    pts.append((d, v))
        if len(pts) >= 5:
            attempt(
                f"mas {key}",
                lambda key=key, label=label, src=src, pts=pts: put(
                    key, label, "%", src, "live", pts, merge_prev=True
                ),
            )


def mas_sora():
    s = requests.Session()
    s.headers.update(UA)
    u = "https://eservices.mas.gov.sg/statistics/dir/DomesticInterestRates.aspx"
    g = s.get(u, timeout=30)
    g.raise_for_status()
    hidden = dict(re.findall(r'<input[^>]+type="hidden"[^>]+name="([^"]+)"[^>]*value="([^"]*)"', g.text, re.I))
    # Discover checkbox indices dynamically by label
    want_labels = {
        "SORA": ("SORA", "SORA O/N"),
        "1-month Compounded SORA": ("SORA1M", "SORA 1M Comp"),
        "3-month Compounded SORA": ("SORA3M", "SORA 3M Comp"),
        "6-month Compounded SORA": ("SORA6M", "SORA 6M Comp"),
    }
    labels = re.findall(r'<label for="([^"]+)"[^>]*>([^<]+)</label>', g.text)
    form = dict(hidden)
    form.update({
        "ctl00$ContentPlaceHolder1$StartYearDropDownList": str(START.year),
        "ctl00$ContentPlaceHolder1$StartMonthDropDownList": str(START.month),
        "ctl00$ContentPlaceHolder1$EndYearDropDownList": str(TODAY.year),
        "ctl00$ContentPlaceHolder1$EndMonthDropDownList": str(TODAY.month),
        "ctl00$ContentPlaceHolder1$Button2": "Download",
    })
    matched_cb = 0
    for for_id, lbl in labels:
        lbl_c = lbl.strip()
        if lbl_c in want_labels:
            m = re.search(r"ColumnsCheckBoxList_(\d+)$", for_id)
            if m:
                form[f"ctl00$ContentPlaceHolder1$ColumnsCheckBoxList${m.group(1)}"] = "on"
                matched_cb += 1
    if not matched_cb:
        for idx in (13, 15, 16, 17):
            form[f"ctl00$ContentPlaceHolder1$ColumnsCheckBoxList${idx}"] = "on"
    p = s.post(u, data=form, timeout=45)
    p.raise_for_status()
    header, rows = parse_mas_csv_rows(p.text)
    if not header or not rows:
        raise RuntimeError(f"MAS SORA CSV parse empty (len={len(p.text)})")

    sora_cols = [
        ("SORA", "SORA", "SORA O/N"),
        ("Compound SORA - 1 month", "SORA1M", "SORA 1M Comp"),
        ("Compound SORA - 3 month", "SORA3M", "SORA 3M Comp"),
        ("Compound SORA - 6 month", "SORA6M", "SORA 6M Comp"),
    ]
    for col_name, key, label in sora_cols:
        idx = next((i for i, h in enumerate(header) if h.strip() == col_name), None)
        if idx is None:
            continue
        pts = []
        for d, row in rows:
            if idx < len(row):
                v = num(row[idx])
                if v is not None and v >= 0:
                    pts.append((d, v))
        if len(pts) >= 5:
            attempt(
                f"mas {key}",
                lambda key=key, label=label, pts=pts: put(
                    key, label, "%", "MAS (Domestic Interest Rates)", "live", pts, merge_prev=True
                ),
            )


# ---------------------------------------------------------------- BlueGamma SGD SORA OIS Curve (6M-30Y)
BG_SGD_TENORS = [
    ("6M", "6-month"),
    ("1Y", "1-year"),
    ("2Y", "2-year"),
    ("3Y", "3-year"),
    ("4Y", "4-year"),
    ("5Y", "5-year"),
    ("7Y", "7-year"),
    ("10Y", "10-year"),
    ("15Y", "15-year"),
    ("20Y", "20-year"),
    ("30Y", "30-year"),
]


def parse_bluegamma_initial_data(html_text):
    # Next.js RSC payload embeds: \"initialData\":[[dates...],[rates...]]
    m = re.search(r'\\?"initialData\\?":\[\[(.*?)\],\[([0-9.,eE+\-\s]+)\]\]', html_text)
    if not m:
        return []
    dates_raw = re.findall(r'(\d{4}-\d{2}-\d{2})', m.group(1))
    vals_raw = [num(x) for x in m.group(2).split(",")]
    pts = []
    for d, v in zip(dates_raw, vals_raw):
        if d and v is not None and v > 0:
            pts.append((d, v))
    return pts


def bluegamma_sgd_ois():
    def fetch_one(ten, slug):
        u = f"https://www.bluegamma.io/swap-rates/sgd-swap-rates/{slug}-sora-swap-rate"
        r = get_with_retry(u, timeout=25)
        return ten, parse_bluegamma_initial_data(r.text)

    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(fetch_one, ten, slug) for ten, slug in BG_SGD_TENORS]
        for fut in as_completed(futs):
            try:
                ten, pts = fut.result()
                key = f"SGOIS{ten}"
                attempt(
                    f"bluegamma {key}",
                    lambda key=key, ten=ten, pts=pts: put(
                        key, f"SORA OIS {ten}", "%",
                        "BlueGamma (SGD SORA OIS Mid)", "live", pts, merge_prev=True, min_pts=5
                    ),
                )
            except Exception as e:
                note("bluegamma sgd ois", False, e)


# ---------------------------------------------------------------- Optional Manual IRS / CCS CSV
def manual():
    if not os.path.exists(MANUAL):
        raise RuntimeError("no data/manual/irs_ccs.csv (optional; SMBS & BlueGamma live curves loaded)")
    with open(MANUAL, newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise RuntimeError("manual file has no rows")
    cols = [c for c in rows[0] if c.lower() != "date"]
    for c in cols:
        pts = [(r["date"], num(r.get(c))) for r in rows if num(r.get(c)) is not None]
        k = c.upper()
        lbl = k.replace("SGDCCS", "SGD CCS ").replace("SGOIS", "SORA OIS ").replace("IRS", "IRS ").replace("CCS", "CCS ")
        attempt(
            f"manual {k}",
            lambda k=k, lbl=lbl, pts=pts: put(
                k, lbl, "%",
                "Desk CSV (data/manual/irs_ccs.csv)", "manual", pts, merge_prev=True,
            ),
        )


# ---------------------------------------------------------------- Korea & Singapore Rates / Macro News
NEWS_QUERIES_KRW = [
    ("BOK", '"Bank of Korea" rate OR policy OR governor'),
    ("Bonds", 'Korea treasury bond yields OR KTB OR "Korean bonds"'),
    ("FX", 'Korean won OR USDKRW OR "won dollar"'),
    ("Macro", "South Korea inflation OR exports OR GDP OR CPI"),
]
KOREA_RE = re.compile(r"korea|korean|\bwon\b|krw|\bbok\b|kospi|seoul|ktb", re.I)

NEWS_QUERIES_SGD = [
    ("MAS", '"Monetary Authority of Singapore" OR "MAS" monetary policy OR S$NEER'),
    ("Bonds", '"Singapore" bond yields OR "SGS" OR "SORA" OR "T-bill" auction'),
    ("FX", '"Singapore dollar" OR USDSGD OR "SGD" forex OR exchange rate'),
    ("Macro", 'Singapore inflation OR GDP OR exports OR CPI OR "Straits Times Index"'),
]
SG_RE = re.compile(r"singapore|singaporean|\bsgd\b|\bmas\b|sora|usdsgd|s\$neer|straits times|t-bill|\bsgs\b", re.I)
NEWS_NOISE_RE = re.compile(
    r"stock price, news|interactive stock chart|charts, data and news|quote and history|"
    r"\bconvert\b.*\bto\b|\busdt\b|\bbybit\b|\bbinance\b|exchange rate calculator|currency converter",
    re.I,
)


def fetch_news(queries, rx, prefix):
    items, seen = [], set()
    for tag, q in queries:
        try:
            r = get_with_retry(
                "https://news.google.com/rss/search",
                params={"q": q + " when:7d", "hl": "en-US", "gl": "US", "ceid": "US:en"},
                timeout=20,
            )
            root = ET.fromstring(r.content)
            n = 0
            for it in root.iter("item"):
                title = html.unescape(it.findtext("title") or "")
                src = it.findtext("source") or ""
                if src and title.endswith(" - " + src):
                    title = title[: -len(src) - 3]
                if not rx.search(title) or NEWS_NOISE_RE.search(title):
                    continue
                key = re.sub(r"\W", "", title.lower())[:60]
                if key in seen:
                    continue
                seen.add(key)
                pub = it.findtext("pubDate")
                ts = email.utils.parsedate_to_datetime(pub).isoformat() if pub else None
                items.append(
                    {"tag": tag, "title": title, "source": src, "url": it.findtext("link"), "time": ts}
                )
                n += 1
                if n >= 12:
                    break
            note(f"news {prefix}:{tag}", True, f"{n} items")
        except Exception as e:
            note(f"news {prefix}:{tag}", False, e)
    items.sort(key=lambda x: x["time"] or "", reverse=True)
    return items[:40]


if __name__ == "__main__":
    load_previous()
    yahoo_all()
    attempt("treasury", treasury)
    attempt("nyfed", nyfed)
    attempt("ecos", ecos)
    naver_all()
    smbs_all()
    futures_proxy()
    attempt("mas_sgs", mas_sgs)
    attempt("mas_sora", mas_sora)
    attempt("bluegamma_sgd_ois", bluegamma_sgd_ois)
    attempt("manual", manual)
    out = {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "series": series,
        "news": fetch_news(NEWS_QUERIES_KRW, KOREA_RE, "krw"),
        "news_sgd": fetch_news(NEWS_QUERIES_SGD, SG_RE, "sgd"),
        "log": log,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("wrote", OUT, os.path.getsize(OUT), "bytes; series:", sorted(series))
