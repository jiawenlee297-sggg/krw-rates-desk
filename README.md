# KRW Rates. — Trading Desk Dashboard

Clean, institutional broadsheet dashboard for KRW rates trading — deployed on **GitHub Pages** and wired to live public interdealer & benchmark feeds via GitHub Actions.

**Live URL:** https://jiawenlee297-sggg.github.io/krw-rates-desk/

## Live Data Feeds (`scripts/fetch_data.py`)

Refreshed automatically on weekdays at **07:30 & 17:30 SGT** (08:30 & 18:30 KST), on pushes to `main`, and on demand:

- **KTB Yield Curve (`1Y–30Y`)**: Naver Finance / Refinitiv (3-year daily history; optional `ECOS_API_KEY` upgrades to BOK KOFIA closing yields).
- **KRW IRS Curve**: SMBS (Seoul Money Brokerage Services) public XML for 3-year daily `IRS 1Y, 3Y, 5Y` + BlueGamma public daily closes for `IRS 2Y, 4Y, 7Y, 10Y, 15Y`.
- **KRW CCS / CRS Curve**: SMBS public XML for 3-year daily `CCS 1Y, 3Y, 5Y`.
- **Money Market & Credit**: SMBS / KOFIA 3-year daily `CD 91D`, `CP 91D`, `MSB 1Y`, `MSB 2Y`, `Corp 3Y AA-`.
- **USD Benchmarks**: U.S. Treasury par curve (`UST 3M–30Y`) and NY Fed `SOFR` (O/N, 30D, 90D).
- **FX, Equities & Futures**: Yahoo Finance (`KOSPI`, `USDKRW`, `DXY`) + yield-implied `KTBF 3Y` & `KTBF 10Y` proxies.
- **Top Korea Stories**: Google News RSS (`BOK`, `Bonds`, `FX`, `Macro`).

## Desk Views

1. **Desk Brief**: Auto-synthesized market thesis, KOSPI/USDKRW/rates pulse strip, top Korea stories wire, unified KTB/IRS/CCS/Bond-Swap/Asset-Swap curve plate, and top 3 executable trade ideas.
2. **Curves**: Full KTB, IRS, CCS, Money Market, and US Treasury curve comparator (`Today / 1W / 1M / 3M` shifts & `KTB − UST` spread curve).
3. **Spreads & RV**: Click-any-two-tenors spread picker, 3-click butterfly builder, and Inter-Asset RV (`Bond-Swap IRS−KTB`, `Asset-Swap KTB−CCS`, `Swap Basis IRS−CCS`, `KTB−UST`, `Carry vs CD 91D`) with customisable lookback, Z-score, mean, ±1 SD, ±2 SD, OU half-life, 14D RSI, and 20D MA.
4. **Correlations**: Cross-asset daily-change heatmap (`KOSPI`, `USDKRW`, `KTBF 3Y/10Y`, `KTB`, `IRS`, `CCS`, `UST`, `SOFR`, `DXY`), rolling 60D correlation, and OLS hedge beta scatter plot.
5. **Trade Ideas**: Multi-factor executable trade tickets with Entry, Target/Exit, Stop-Loss, R:R, walk-forward backtest check, and concise point-form reasoning.
