"""Fetch live public KRW rates, US Treasury, SOFR, FX/equity, and Korea macro news into data/krw.json.

Sources (all free, no API key required):
  - Naver Finance (Refinitiv): KTB 1Y, 2Y, 3Y, 5Y, 10Y, 20Y, 30Y daily yields
  - US Treasury: Daily Par Yield Curve (3M, 1Y, 2Y, 3Y, 5Y, 10Y, 20Y, 30Y)
  - NY Fed: SOFR overnight and 30D/90D averages
  - Yahoo Finance: USDKRW, KOSPI, DXY (plus UST10 fallback)
  - Google News RSS: Korea FX, BOK, KTB/Bonds, Macro headlines

Optional enhancements:
  - ECOS_API_KEY env var / GitHub secret: Bank of Korea ECOS (KOFIA KTB curve, CD 91D, Call rate)
  - data/manual/irs_ccs.csv: desk-supplied KRW IRS and CCS history
"""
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
log = []
series = {}


def note(src, ok, msg):
    log.append({"source": src, "ok": ok, "msg": str(msg)[:400]})
    print(("OK  " if ok else "ERR ") + src + ": " + str(msg)[:400], flush=True)


def put(key, label, unit, source, kind, pts):
    cleaned = {}
    start_iso = START.isoformat()
    for d, v in pts:
        if d and v is not None and d >= start_iso:
            cleaned[d] = float(v)
    ordered = sorted(cleaned.items())
    if len(ordered) < 5:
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
    x = (x or "").strip().replace(",", "")
    try:
        return float(x)
    except ValueError:
        return None


# ---------------------------------------------------------------- Yahoo Finance
def yahoo(symbol):
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}"
    p = {
        "period1": int(time.mktime(START.timetuple())),
        "period2": int(time.time()),
        "interval": "1d",
    }
    r = requests.get(url, params=p, headers=UA, timeout=30)
    r.raise_for_status()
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
        "3 Mo": "UST3M",
        "1 Yr": "UST1Y",
        "2 Yr": "UST2Y",
        "3 Yr": "UST3Y",
        "5 Yr": "UST5Y",
        "10 Yr": "UST10Y",
        "20 Yr": "UST20Y",
        "30 Yr": "UST30Y",
    }
    acc = {k: [] for k in cols.values()}
    for y in range(START.year, TODAY.year + 1):
        u = (
            f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
            f"daily-treasury-rates.csv/{y}/all"
            f"?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv"
        )
        r = requests.get(u, headers=UA, timeout=60)
        r.raise_for_status()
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
    r = requests.get(f"{base}/sofr/search.json", params=p, headers=UA, timeout=60)
    r.raise_for_status()
    rows = r.json()["refRates"]
    put(
        "SOFR",
        "SOFR (overnight)",
        "%",
        "NY Fed (SOFR)",
        "live",
        [(row["effectiveDate"], row["percentRate"]) for row in rows],
    )
    r2 = requests.get(f"{base}/sofrai/search.json", params=p, headers=UA, timeout=60)
    r2.raise_for_status()
    rows2 = r2.json()["refRates"]
    for fld, key, lab in [
        ("average30day", "SOFR30", "SOFR 30D avg"),
        ("average90day", "SOFR90", "SOFR 90D avg"),
    ]:
        attempt(
            f"nyfed {key}",
            lambda fld=fld, key=key, lab=lab: put(
                key,
                lab,
                "%",
                "NY Fed (SOFR averages)",
                "live",
                [(row["effectiveDate"], row.get(fld)) for row in rows2],
            ),
        )


# ---------------------------------------------------------------- Bank of Korea ECOS (optional key)
ECOS_NAMES = {
    "KTB1Y": ("국고채(1년)", "KTB 1Y"),
    "KTB2Y": ("국고채(2년)", "KTB 2Y"),
    "KTB3Y": ("국고채(3년)", "KTB 3Y"),
    "KTB5Y": ("국고채(5년)", "KTB 5Y"),
    "KTB10Y": ("국고채(10년)", "KTB 10Y"),
    "KTB20Y": ("국고채(20년)", "KTB 20Y"),
    "KTB30Y": ("국고채(30년)", "KTB 30Y"),
    "CD91": ("CD(91일)", "CD 91D"),
    "CALL": ("콜금리(1일,전체거래)", "Call O/N"),
}


def ecos():
    key = os.environ.get("ECOS_API_KEY", "").strip()
    if not key:
        raise RuntimeError("no ECOS_API_KEY secret set (optional; KTB curve falls back to Naver)")
    base = "https://ecos.bok.or.kr/api"
    items = requests.get(f"{base}/StatisticItemList/{key}/json/kr/1/200/817Y002", timeout=60).json()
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
            rows = requests.get(url, timeout=60).json()["StatisticSearch"]["row"]
            pts = [
                (f"{r['TIME'][:4]}-{r['TIME'][4:6]}-{r['TIME'][6:]}", float(r["DATA_VALUE"]))
                for r in rows
                if r.get("DATA_VALUE") not in (None, "")
            ]
            put(k, ECOS_NAMES[k][1], "%", "Bank of Korea ECOS (KOFIA closing yields)", "live", pts)

        attempt(f"ecos {k}", one)


# ---------------------------------------------------------------- Naver Finance (no key)
NAVER_BONDS = {
    "KTB1Y": ("KR1YT=RR", "KTB 1Y"),
    "KTB2Y": ("KR2YT=RR", "KTB 2Y"),
    "KTB3Y": ("KR3YT=RR", "KTB 3Y"),
    "KTB5Y": ("KR5YT=RR", "KTB 5Y"),
    "KTB10Y": ("KR10YT=RR", "KTB 10Y"),
    "KTB20Y": ("KR20YT=RR", "KTB 20Y"),
    "KTB30Y": ("KR30YT=RR", "KTB 30Y"),
}


def naver_bond(code, pages=40):
    pts = []
    for p in range(1, pages + 1):
        r = requests.get(
            "https://m.stock.naver.com/front-api/marketIndex/prices",
            params={"category": "bond", "reutersCode": code, "page": p, "pageSize": 60},
            headers=UA,
            timeout=20,
        )
        r.raise_for_status()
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


def naver_cd91(pages=40):
    """Fetch CD 91D from Naver Finance marketIndex (IRR_CD91) without an API key."""
    pts = []
    for p in range(1, pages + 1):
        r = requests.get(
            "https://m.stock.naver.com/front-api/marketIndex/prices",
            params={"category": "bond", "reutersCode": "IRR_CD91", "page": p, "pageSize": 60},
            headers=UA,
            timeout=20,
        )
        r.raise_for_status()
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
    if "CD91" not in series:
        attempt(
            "naver IRR_CD91",
            lambda: put("CD91", "CD 91D", "%", "Naver Finance (IRR_CD91, KOFIA)", "live", naver_cd91()),
        )


# ---------------------------------------------------------------- Yield-implied KTB futures proxies
def futures_proxy():
    """5% coupon semi-annual notional bond priced off cash KTB3Y / KTB10Y yields."""
    def px(y, n):
        r = y / 200.0
        return sum(2.5 / (1 + r) ** i for i in range(1, 2 * n + 1)) + 100 / (1 + r) ** (2 * n)

    for k, src, n, label in [
        ("KTBF3Y", "KTB3Y", 3, "KTB 3Y futures"),
        ("KTBF10Y", "KTB10Y", 10, "KTB 10Y futures"),
    ]:
        if k in series or src not in series:
            continue
        attempt(
            f"proxy {k}",
            lambda k=k, src=src, n=n, label=label: put(
                k,
                label + " (yield-implied)",
                "price",
                f"Proxy: 5% coupon {n}Y notional priced off cash {src}",
                "proxy",
                [(d, px(v, n)) for d, v in series[src]["data"]],
            ),
        )


# ---------------------------------------------------------------- Manual IRS / CCS CSV
def manual():
    if not os.path.exists(MANUAL):
        raise RuntimeError("no data/manual/irs_ccs.csv (optional; paste CSV in UI)")
    with open(MANUAL, newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise RuntimeError("manual file has no rows")
    cols = [c for c in rows[0] if c.lower() != "date"]
    for c in cols:
        pts = [(r["date"], num(r.get(c))) for r in rows if num(r.get(c)) is not None]
        attempt(
            f"manual {c}",
            lambda c=c, pts=pts: put(
                c.upper(),
                c.upper().replace("IRS", "IRS ").replace("CCS", "CCS "),
                "%",
                "Desk CSV (data/manual/irs_ccs.csv)",
                "manual",
                pts,
            ),
        )


# ---------------------------------------------------------------- Korea Rates & Macro News
NEWS_QUERIES = [
    ("BOK", '"Bank of Korea" rate OR policy OR governor'),
    ("Bonds", 'Korea treasury bond yields OR KTB OR "Korean bonds"'),
    ("FX", 'Korean won OR USDKRW OR "won dollar"'),
    ("Macro", "South Korea inflation OR exports OR GDP OR CPI"),
]
KOREA = re.compile(r"korea|korean|\bwon\b|krw|\bbok\b|kospi|seoul|ktb", re.I)


def news():
    items, seen = [], set()
    for tag, q in NEWS_QUERIES:
        try:
            r = requests.get(
                "https://news.google.com/rss/search",
                params={"q": q + " when:7d", "hl": "en-US", "gl": "US", "ceid": "US:en"},
                headers=UA,
                timeout=20,
            )
            r.raise_for_status()
            root = ET.fromstring(r.content)
            n = 0
            for it in root.iter("item"):
                title = html.unescape(it.findtext("title") or "")
                src = it.findtext("source") or ""
                if src and title.endswith(" - " + src):
                    title = title[: -len(src) - 3]
                if not KOREA.search(title):
                    continue
                key = re.sub(r"\W", "", title.lower())[:60]
                if key in seen:
                    continue
                seen.add(key)
                pub = it.findtext("pubDate")
                ts = email.utils.parsedate_to_datetime(pub).isoformat() if pub else None
                items.append(
                    {
                        "tag": tag,
                        "title": title,
                        "source": src,
                        "url": it.findtext("link"),
                        "time": ts,
                    }
                )
                n += 1
                if n >= 12:
                    break
            note(f"news {tag}", True, f"{n} items")
        except Exception as e:
            note(f"news {tag}", False, e)
    items.sort(key=lambda x: x["time"] or "", reverse=True)
    return items[:40]


if __name__ == "__main__":
    yahoo_all()
    attempt("treasury", treasury)
    attempt("nyfed", nyfed)
    attempt("ecos", ecos)
    naver_all()
    futures_proxy()
    attempt("manual", manual)
    out = {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "series": series,
        "news": news(),
        "log": log,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("wrote", OUT, os.path.getsize(OUT), "bytes; series:", sorted(series))
