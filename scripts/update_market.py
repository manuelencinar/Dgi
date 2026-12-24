"""
update_market.py
----------------
Repaso semanal ligero: una petición por empresa con su último año de cotización.

Las cuentas solo se descargan cuando la empresa publica (update_fundamentals.py), pero entre medias
cambian la MM200, el rango de 52 semanas y los múltiplos (PER, precio/valor contable, capitalización).
Además, si ha habido un split o un dividendo distinto, marca la empresa para que se vuelva a descargar
entera en el siguiente run de fundamentales.

Uso:
  python update_market.py             # todas
  python update_market.py --limit 50  # prueba
  python update_market.py --dry-run   # sin escribir
"""

import argparse
import sys
import time
from datetime import date

import market_metrics
from fundamentals_plan import FORCE_REFRESH_AT, needs_refresh_by_market_event
from update_prices import MIN_COVERAGE, download_prices_bulk, get_client, log

COLS = ("ticker,updated_at,current_price,eps_trailing,pe_trailing,pe_forward,"
        "price_to_book,market_cap_m,manual_fields")


def load_rows(client) -> dict:
    out, start = {}, 0
    while True:
        rows = (client.table("company_fundamentals").select(COLS).not_.is_("current_price", "null")
                .order("ticker").range(start, start + 999).execute()).data or []
        out.update((r["ticker"], r) for r in rows)
        if len(rows) < 1000:
            return out
        start += 1000


def parse_year(raw, batch) -> dict:
    """{ticker: {close, high, low, splits, dividends}} de un yf.download con actions=True."""
    out = {}
    if raw is None or raw.empty:
        return out
    have = set(raw.columns.get_level_values(0))
    for t in batch:
        if t not in have:
            continue
        df = raw[t].dropna(subset=["Close"])
        if df.empty:
            continue
        def events(col):
            s = df[col] if col in df else None
            return [] if s is None else [(d.date(), float(v)) for d, v in s.items() if v == v and v > 0]
        out[t] = {"close": df["Close"].tolist(), "high": df["High"].tolist(), "low": df["Low"].tolist(),
                  "splits": events("Stock Splits"), "dividends": events("Dividends")}
    return out


def patch_for(row: dict, year: dict) -> dict:
    patch = market_metrics.price_levels(year["close"], year["high"], year["low"])
    checked = date.fromisoformat(row["updated_at"][:10]) if row.get("updated_at") else date.min
    if needs_refresh_by_market_event(checked, year["splits"], year["dividends"]):
        patch["updated_at"] = FORCE_REFRESH_AT
    else:
        patch.update(market_metrics.rescaled_multiples(row, year["close"][-1]))
    manual = row.get("manual_fields") or {}
    return {k: v for k, v in patch.items() if manual.get(k) is not True}


def main() -> int:
    parser = argparse.ArgumentParser(description="Repaso semanal de cotización → company_fundamentals")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    start = time.time()
    client = get_client()
    rows = load_rows(client)
    tickers = list(rows)[:args.limit]
    data = download_prices_bulk(tickers, budget_s=150 * 60, parse=parse_year,
                                rng={"period": "1y", "actions": True, "auto_adjust": False})

    ok = fail = 0
    flagged = []
    for t, year in data.items():
        patch = patch_for(rows[t], year)
        if not patch:
            continue
        if "updated_at" in patch:
            flagged.append(t)
        if args.dry_run:
            log.info(f"{t}: {patch}")
            ok += 1
            continue
        try:
            client.table("company_fundamentals").update(patch).eq("ticker", t).execute()
            ok += 1
        except Exception as e:
            fail += 1
            log.warning(f"{t}: {e}")

    cov = round(100 * len(data) / len(tickers), 1) if tickers else 0.0
    bad = cov < MIN_COVERAGE or fail > 20
    log.info(f"Cobertura {cov}% · {ok} actualizadas · {fail} fallidas · {len(flagged)} a revisar: {flagged[:30]}")
    if not args.dry_run:
        client.table("admin_logs").insert({
            "event_type": "market_update",
            "description": f"Cobertura {cov}% · {ok} actualizadas · {len(flagged)} con split o cambio de dividendo",
            "details": {"coverage": cov, "updated": ok, "failed": fail, "flagged": flagged[:200],
                        "missing": [t for t in tickers if t not in data][:100],
                        "duration_seconds": round(time.time() - start)},
            "status": "error" if bad else "ok",
        }).execute()
    return 2 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
