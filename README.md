# KRW Rates Desk

Live KRW rates trading desk dashboard deployed on **GitHub Pages**, automatically refreshed via GitHub Actions.

**Live URL:** https://jiawenlee297-sggg.github.io/krw-rates-desk/

## Live Data Pipeline (`scripts/fetch_data.py`)

Runs on weekdays at **07:30 and 17:30 SGT** (08:30 and 18:30 KST), on code pushes to `main`, and on demand via the **Refresh** button or GitHub Actions tab.

- **KTB Benchmark Curve (`KTB1Y`–`KTB30Y`) & `CD91`**: Naver Finance / Refinitiv & KOFIA (no API key required), or Bank of Korea ECOS if an optional `ECOS_API_KEY` repository secret is configured.
- **US Treasury Par Curve (`UST3M`–`UST30Y`)**: U.S. Treasury daily par yield curve CSV.
- **USD Funding (`SOFR`, `SOFR30`, `SOFR90`)**: Federal Reserve Bank of New York API.
- **FX & Macro (`USDKRW`, `KOSPI`, `DXY`)**: Yahoo Finance.
- **KTB Futures Proxies (`KTBF3Y`, `KTBF10Y`)**: Yield-implied 5% coupon notional bond prices from cash KTB yields.
- **Korea Macro & Rates Wire**: Google News RSS filtered for BOK, KTB/Bonds, FX, and Korea macro.
- **Optional Desk Swaps (`IRS` / `CCS`)**: Paste or drag-and-drop CSV directly in the browser (stored in `localStorage` only) or commit `data/manual/irs_ccs.csv`.

## Features

- **Yield Curves & Levels**: KTB shifts (Today / 1W / 1M / 3M), KTB vs UST overlay, and KTB − UST spread curve.
- **Relative Value Signals**: Z-score ranking, ±1/±2 SD spread charts, 20D historical reversion rates, and desk trade ideas.
- **Spread Lab & Backtester**: Interactive curve pair matrix, 2/3-leg custom spread/fly builder, and rolling z-score mean-reversion backtester with equity curve.
- **Cross-Asset Correlation**: Daily change heatmap + interactive 60-day rolling correlation chart.
