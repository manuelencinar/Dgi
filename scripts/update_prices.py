"""
update_prices.py
----------------
Descarga precios de cierre diarios de todas las empresas, ETFs y fondos
usando yfinance por lotes; qué se pide en cada run lo decide price_plan.py.

También actualiza current_price en company_fundamentals y funds.

Uso:
  python update_prices.py              # Descarga precios de hoy
  python update_prices.py --days 5     # Últimos 5 días
  python update_prices.py --dry-run    # Sin subir a Supabase
"""

import os, sys, json, time, logging, argparse
from datetime import datetime, date, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
load_dotenv(".env.local")

import yfinance as yf
import pandas as pd

import price_plan

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s"
)
log = logging.getLogger(__name__)

# ── Configuración ──────────────────────────────────────────────────────────
SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

# Pares de divisas contra EUR
FX_PAIRS = [
    "USD","GBP","JPY","CHF","CAD","AUD","SEK","DKK",
    "NOK","HKD","CNY","SGD","NZD","MXN","BRL","KRW",
    "TWD","INR","ZAR","SAR","AED","PLN","CZK","HUF"
]

# Índices de referencia (benchmark). NO están en company_fundamentals/funds, así
# que hay que añadirlos a mano a la descarga o dejarían de actualizarse en
# daily_prices (los usa el overlay de benchmark del fondo y la comparación
# "Rentabilidad total vs S&P 500" de la cartera).
BENCHMARK_TICKERS = ["^GSPC", "^STOXX", "URTH", "^NDX", "^FTSE", "^GDAXI", "^N225"]


# ══════════════════════════════════════════════════════════════════════════
# SUPABASE helpers
# ══════════════════════════════════════════════════════════════════════════
def get_client():
    from supabase import create_client
    return create_client(SUPABASE_URL, SUPABASE_KEY)

def _select_all(client, table: str, column: str, page: int = 1000) -> list[str]:
    """
    Lee una columna entera paginando. PostgREST corta en 1000 filas por
    respuesta: sin paginar, company_fundamentals (2500+ empresas) devolvía solo
    las 1000 primeras y el resto del universo NUNCA recibía precio diario.
    """
    out, start = [], 0
    while True:
        r = client.table(table).select(column).order(column).range(start, start + page - 1).execute()
        rows = r.data or []
        out.extend(row[column] for row in rows)
        if len(rows) < page:
            return out
        start += page

def get_all_tickers() -> list[str]:
    """Obtiene todos los tickers de company_fundamentals y funds."""
    try:
        client = get_client()
        stocks = _select_all(client, "company_fundamentals", "ticker")
        funds  = _select_all(client, "funds", "ticker")
        all_tickers = sorted(set(stocks + funds))
        log.info(f"Tickers: {len(stocks)} empresas + {len(funds)} ETFs/fondos = {len(all_tickers)} total")
        return all_tickers
    except Exception as e:
        log.error(f"Error obteniendo tickers: {e}")
        return []

def get_last_prices(client, weeks: int = 6) -> dict:
    """{ticker: (fecha del último cierre, cuándo se guardó)} de las últimas semanas."""
    out, start = {}, 0
    since = (date.today() - timedelta(weeks=weeks)).isoformat()
    while True:
        rows = (client.table("daily_prices").select("ticker,date,updated_at").gte("date", since)
                .order("date", desc=True).order("ticker").range(start, start + 999).execute()).data or []
        for r in rows:
            if r["ticker"] not in out:   # orden descendente: la primera es la más reciente
                saved = r.get("updated_at")
                if saved:
                    saved = pd.Timestamp(saved)
                    saved = (saved.tz_localize("UTC") if saved.tzinfo is None else saved.tz_convert("UTC")).to_pydatetime()
                out[r["ticker"]] = (date.fromisoformat(r["date"]), saved or None)
        if len(rows) < 1000:
            return out
        start += 1000

def get_fx_tickers() -> list[str]:
    """Genera los tickers de yfinance para los pares de divisa."""
    return [f"{currency}EUR=X" for currency in FX_PAIRS]


# ══════════════════════════════════════════════════════════════════════════
# DESCARGA MASIVA DE PRECIOS
# ══════════════════════════════════════════════════════════════════════════
def _parse_batch(raw, batch) -> dict:
    """Extrae {ticker: {fecha: cierre}} de un DataFrame de yf.download (group_by='ticker')."""
    out = {}
    if raw is None or raw.empty:
        return out
    cols = raw.columns.get_level_values(0) if getattr(raw.columns, "nlevels", 1) > 1 else None
    for ticker in batch:
        try:
            if cols is None:
                close_series = raw["Close"] if len(batch) == 1 else None
            elif ticker in cols:
                close_series = raw[ticker]["Close"]
            else:
                continue
            if close_series is None:
                continue
            ticker_data = {}
            for dt, price in close_series.items():
                if price == price and price > 0:  # skip NaN
                    date_str = str(dt.date()) if hasattr(dt, 'date') else str(dt)[:10]
                    ticker_data[date_str] = round(float(price), 4)
            if ticker_data:
                out[ticker] = ticker_data
        except Exception:
            pass
    return out


def _download_batch(batch: list[str], rng: dict, threads: int, parse=None) -> dict:
    """Un lote. Nunca lanza: si falla devuelve lo que haya."""
    try:
        if parse:
            return parse(yf.download(batch, group_by="ticker", progress=False, threads=threads, **rng), batch)
        if len(batch) == 1:
            hist = yf.Ticker(batch[0]).history(**rng)
            if hist is None or hist.empty:
                return {}
            d = {str(dt.date()): round(float(px), 4) for dt, px in hist["Close"].items() if px == px and px > 0}
            return {batch[0]: d} if d else {}
        raw = yf.download(batch, group_by="ticker", auto_adjust=True, progress=False, threads=threads, **rng)
        return _parse_batch(raw, batch)
    except Exception as e:
        log.warning(f"  Error en lote: {e}")
        return {}


BATCH_SIZE    = 60
THREADS       = 3
BATCH_PAUSE   = 3.0
COOLDOWNS     = [180, 300, 480, 600]   # segundos de espera cuando Yahoo nos frena; el último se repite
THROTTLED_AT  = 0.4                    # lote de tickers que SÍ funcionan con menos de este ratio = frenados


def download_prices_bulk(tickers: list[str], days: int = 2, since: str | None = None,
                         extra: list[str] = (), budget_s: int = 75 * 60,
                         rng: dict | None = None, parse=None) -> dict:
    """
    Descarga precios de cierre. Devuelve {ticker: {date_str: price}}.

    Con `rng` + `parse` (update_market.py) descarga otro periodo y devuelve lo que extraiga `parse`.

    `tickers` son los que se sabe que Yahoo sirve; `extra`, los dudosos (al final, un solo intento).
    Yahoo corta tras ~1.400 peticiones: cuando un lote vuelve casi vacío es que nos ha frenado, así que
    se ESPERA y se repite ese mismo lote en vez de seguir pidiendo (que alarga el bloqueo).
    """
    tickers = list(dict.fromkeys(tickers))
    if not tickers and not extra:
        return {}
    if rng:
        pass
    elif since:
        log.info(f"Modo recuperación: desde {since} hasta hoy")
        rng = {"start": since, "end": (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")}
    else:
        rng = {"period": f"{max(days + 2, 5)}d"}   # margen para fines de semana

    deadline = time.monotonic() + budget_s
    log.info(f"Descargando precios de {len(tickers)} tickers (+{len(extra)} dudosos)...")
    got, cooldowns, retries, i = {}, 0, 0, 0
    while i < len(tickers):
        batch = tickers[i:i + BATCH_SIZE]
        todo = [t for t in batch if t not in got]
        res = _download_batch(todo, rng, THREADS, parse)
        got.update(res)
        if len(todo) >= 10 and len(res) < THROTTLED_AT * len(todo) and retries < len(COOLDOWNS):
            wait = COOLDOWNS[retries]
            if time.monotonic() + wait > deadline:
                log.warning("  Sin tiempo para seguir esperando: se deja aquí")
                break
            cooldowns += 1
            retries += 1
            log.warning(f"  Frenados en {i}/{len(tickers)} ({len(res)}/{len(todo)} del lote). Espera de {wait}s")
            time.sleep(wait)
            continue
        retries = 0
        i += BATCH_SIZE
        if (i // BATCH_SIZE) % 5 == 0:
            log.info(f"  {min(i, len(tickers))}/{len(tickers)} pedidos · {len(got)} con precio")
        if time.monotonic() > deadline:
            log.warning("  Tiempo agotado")
            break
        time.sleep(BATCH_PAUSE)

    # Repaso de los sueltos que faltan y, después, los dudosos.
    for label, rest in (("Repaso", [t for t in tickers if t not in got]), ("Dudosos", list(extra))):
        if not rest or time.monotonic() > deadline:
            continue
        log.info(f"{label}: {len(rest)} tickers")
        for j in range(0, len(rest), 30):
            if time.monotonic() > deadline:
                break
            got.update(_download_batch(rest[j:j + 30], rng, 2, parse))
            time.sleep(BATCH_PAUSE)

    log.info(f"✓ Precios obtenidos: {sum(1 for t in tickers if t in got)}/{len(tickers)} tickers, {cooldowns} esperas")
    return got


def download_fx_rates(days: int = 2, since: str | None = None) -> dict:
    """
    Descarga tipos de cambio vs EUR.
    Devuelve dict: {currency: {date_str: rate}}
    """
    fx_tickers = get_fx_tickers()
    log.info(f"Descargando {len(fx_tickers)} tipos de cambio...")

    # Presupuesto corto: si nos frenan aquí, no se come el tiempo de los precios
    raw_data = download_prices_bulk(fx_tickers, days=days, since=since, budget_s=5 * 60)

    # Mapear de "USDEUR=X" a "USD"
    result = {}
    for fx_ticker, date_data in raw_data.items():
        currency = fx_ticker.replace("EUR=X", "")
        result[currency] = date_data

    log.info(f"✓ Tipos de cambio obtenidos para {len(result)} divisas")
    return result


# ══════════════════════════════════════════════════════════════════════════
# SUBIDA A SUPABASE
# ══════════════════════════════════════════════════════════════════════════
def upsert_daily_prices(ticker_prices: dict, dry_run: bool = False) -> tuple[int, int]:
    """
    Sube precios diarios a la tabla daily_prices.
    Devuelve (insertados, fallidos).
    """
    if dry_run:
        total = sum(len(v) for v in ticker_prices.values())
        log.info(f"[DRY RUN] Se insertarían {total} registros de precios")
        return total, 0

    client = get_client()
    ok, fail = 0, 0

    # Preparar registros en lotes
    records = []
    for ticker, date_prices in ticker_prices.items():
        for date_str, price in date_prices.items():
            records.append({
                "ticker": ticker,
                "date": date_str,
                "close_price": price,
                "updated_at": datetime.now(timezone.utc).isoformat()
            })

    # Insertar en lotes de 1000
    batch_size = 1000
    for i in range(0, len(records), batch_size):
        batch = records[i:i + batch_size]
        try:
            client.table("daily_prices").upsert(
                batch,
                on_conflict="ticker,date"
            ).execute()
            ok += len(batch)
        except Exception as e:
            log.error(f"Error insertando lote de precios: {e}")
            fail += len(batch)

    return ok, fail


def upsert_exchange_rates(fx_data: dict, dry_run: bool = False) -> tuple[int, int]:
    """
    Sube tipos de cambio a la tabla exchange_rates.
    Devuelve (insertados, fallidos).
    """
    if dry_run:
        total = sum(len(v) for v in fx_data.values())
        log.info(f"[DRY RUN] Se insertarían {total} registros de tipos de cambio")
        return total, 0

    client = get_client()
    ok, fail = 0, 0

    records = []
    for currency, date_rates in fx_data.items():
        for date_str, rate in date_rates.items():
            records.append({
                "base_currency": currency,
                "quote_currency": "EUR",
                "rate": rate,
                "date": date_str,
            })
        # También guardar el inverso EUR → currency para facilitar consultas
        for date_str, rate in date_rates.items():
            if rate and rate > 0:
                records.append({
                    "base_currency": "EUR",
                    "quote_currency": currency,
                    "rate": round(1 / rate, 6),
                    "date": date_str,
                })

    batch_size = 1000
    for i in range(0, len(records), batch_size):
        batch = records[i:i + batch_size]
        try:
            client.table("exchange_rates").upsert(
                batch,
                on_conflict="base_currency,quote_currency,date"
            ).execute()
            ok += len(batch)
        except Exception as e:
            log.error(f"Error insertando tipos de cambio: {e}")
            fail += len(batch)

    return ok, fail


def update_current_prices(ticker_prices: dict, dry_run: bool = False):
    """
    Actualiza current_price en company_fundamentals y funds
    con el precio de cierre más reciente.
    """
    if dry_run:
        log.info(f"[DRY RUN] Se actualizarían current_price para {len(ticker_prices)} tickers")
        return

    client = get_client()
    ok, fail = 0, 0

    for ticker, date_prices in ticker_prices.items():
        if not date_prices:
            continue
        # Precio más reciente
        latest_date = max(date_prices.keys())
        latest_price = date_prices[latest_date]

        try:
            # Intentar en company_fundamentals primero. NO tocar updated_at: es la fecha de los
            # FUNDAMENTALES (fundamentals_plan la usa para decidir a quién le toca).
            r = client.table("company_fundamentals")\
                .update({"current_price": latest_price})\
                .eq("ticker", ticker).execute()

            if not r.data:
                # Si no está en company_fundamentals intentar en funds
                client.table("funds")\
                    .update({"current_price": latest_price,
                            "updated_at": datetime.now(timezone.utc).isoformat()})\
                    .eq("ticker", ticker).execute()
            ok += 1
        except Exception as e:
            log.warning(f"Error actualizando precio de {ticker}: {e}")
            fail += 1

    log.info(f"✓ current_price actualizado: {ok} OK, {fail} fallidos")


MIN_COVERAGE  = 90   # % por debajo del cual el job falla
GOOD_COVERAGE = 97


def log_run_result(records_ok: int, records_fail: int, fx_ok: int, duration_seconds: float,
                   stats: dict | None = None, dry_run: bool = False):
    """Registra el resultado del run en admin_logs."""
    if dry_run or not SUPABASE_URL:
        return
    cov = (stats or {}).get("coverage")
    status = "ok"
    if cov is not None and cov < MIN_COVERAGE:
        status = "error"
    elif records_fail or (cov is not None and cov < GOOD_COVERAGE):
        status = "partial"
    try:
        client = get_client()
        client.table("admin_logs").insert({
            "event_type": "prices_update",
            "description": ((f"Cobertura {cov}% ({stats['up_to_date']}/{stats['alive_total']} empresas al día), "
                             if cov is not None else "")
                          + f"{records_ok} registros, {records_fail} fallidos, "
                          f"{fx_ok} tipos de cambio, {duration_seconds:.0f}s"),
            "details": {
                **(stats or {}),
                "records_ok": records_ok,
                "records_fail": records_fail,
                "fx_records_ok": fx_ok,
                "duration_seconds": duration_seconds,
            },
            "status": status,
            "created_at": datetime.now(timezone.utc).isoformat()
        }).execute()
    except Exception as e:
        log.warning(f"No se pudo registrar en admin_logs: {e}")


# ══════════════════════════════════════════════════════════════════════════
# SQL para crear las tablas necesarias
# ══════════════════════════════════════════════════════════════════════════
SQL_SETUP = """
-- Tabla de precios diarios
create table if not exists daily_prices (
  id          uuid default gen_random_uuid() primary key,
  ticker      text not null,
  date        date not null,
  close_price numeric not null,
  updated_at  timestamptz default now(),
  unique(ticker, date)
);
create index if not exists idx_daily_prices_ticker_date
  on daily_prices(ticker, date desc);
create index if not exists idx_daily_prices_date
  on daily_prices(date desc);

-- RLS: lectura pública, escritura solo service_role
alter table daily_prices enable row level security;
create policy if not exists "daily_prices: lectura publica"
  on daily_prices for select using (true);

-- Borrar precios de más de 5 años automáticamente (opcional)
-- create or replace function cleanup_old_prices() returns void as $$
--   delete from daily_prices where date < now() - interval '5 years';
-- $$ language sql;
"""


# ══════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════
def main() -> int:
    parser = argparse.ArgumentParser(
        description="Actualiza precios diarios y tipos de cambio en Supabase")
    parser.add_argument("--days",    type=int, default=2,
                        help="Días hacia atrás a descargar (default 2)")
    parser.add_argument("--history", action="store_true",
                        help="Carga histórica completa — descarga 3 años de precios")
    parser.add_argument("--since",   type=str, default=None,
                        help="Recupera precios y FX desde esta fecha (YYYY-MM-DD) hasta hoy (tras una parada)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Sin subir a Supabase")
    parser.add_argument("--setup",   action="store_true",
                        help="Mostrar SQL para crear las tablas")
    parser.add_argument("--fx-only", action="store_true",
                        help="Solo actualizar tipos de cambio")
    parser.add_argument("--prices-only", action="store_true",
                        help="Solo actualizar precios de acciones")
    args = parser.parse_args()

    if args.setup:
        print(SQL_SETUP)
        return 0

    start = datetime.now()
    log.info(f"{'='*60}")
    log.info(f"update_prices.py — {start.strftime('%Y-%m-%d %H:%M')}")
    log.info(f"Modo: {'DRY RUN' if args.dry_run else 'PRODUCCIÓN'}")
    log.info(f"{'='*60}")

    prices_ok = prices_fail = fx_ok = 0
    stats = None

    # ── Tipos de cambio ────────────────────────────────────────────────────
    if not args.prices_only:
        fx_data = download_fx_rates(days=args.days, since=args.since)
        if fx_data:
            fx_ok, fx_fail = upsert_exchange_rates(fx_data, dry_run=args.dry_run)
            log.info(f"Tipos de cambio: {fx_ok} registros insertados")
            if args.dry_run:
                # Mostrar muestra
                for currency, dates in list(fx_data.items())[:3]:
                    latest = max(dates.keys())
                    print(f"  {currency}/EUR [{latest}]: {dates[latest]}")

    # ── Precios de acciones, ETFs y fondos ────────────────────────────────
    if not args.fx_only:
        if not SUPABASE_URL and not args.dry_run:
            log.error("SUPABASE_URL no configurado")
            return 1

        tickers = get_all_tickers() if not args.dry_run else [
            "AAPL", "MSFT", "ITX.MC", "ASML.AS", "MUV2.DE",
            "MC.PA", "ULVR.L", "SCHD", "VHYL.L"
        ]

        if not tickers:
            log.error("No hay tickers para procesar")
            return 1

        # Añadir los índices de referencia (no viven en las tablas de tickers)
        tickers = list(dict.fromkeys(tickers + BENCHMARK_TICKERS))

        # Excluir tickers de divisas si están mezclados
        tickers = [t for t in tickers if "=X" not in t]

        done, extra, dead = [], [], []
        if not args.dry_run and not args.since:
            p = price_plan.plan(tickers, get_last_prices(get_client()),
                                datetime.now(timezone.utc), first=BENCHMARK_TICKERS)
            done, tickers, extra, dead = p["done"], p["alive"], p["dead_today"], p["dead"]
            log.info(f"Plan: {len(done)} ya al día · {len(tickers)} por pedir · "
                     f"{len(dead)} sin servicio (hoy se prueban {len(extra)})")

        price_data = download_prices_bulk(tickers, days=args.days, since=args.since, extra=extra)

        if not args.dry_run and not args.since:
            missing = [t for t in tickers if t not in price_data]
            stats = {
                "coverage": price_plan.coverage(done, tickers, price_data),
                "up_to_date": len(done) + len(tickers) - len(missing),
                "alive_total": len(done) + len(tickers),
                "not_served": len(dead) - sum(1 for t in dead if t in price_data),
                "missing": missing[:100],
            }

        if price_data:
            prices_ok, prices_fail = upsert_daily_prices(
                price_data, dry_run=args.dry_run)
            log.info(f"Precios: {prices_ok} registros insertados, "
                    f"{prices_fail} fallidos")

            # Actualizar current_price en las tablas principales
            update_current_prices(price_data, dry_run=args.dry_run)

            if args.dry_run:
                print(f"\nMuestra de precios obtenidos:")
                for ticker, dates in list(price_data.items())[:5]:
                    latest = max(dates.keys())
                    print(f"  {ticker} [{latest}]: {dates[latest]}")

                missing = [t for t in tickers if t not in price_data]
                if missing:
                    print(f"\nSin datos ({len(missing)}): {missing[:10]}")

    # ── Resumen final ──────────────────────────────────────────────────────
    duration = (datetime.now() - start).total_seconds()
    log.info(f"\n{'='*60}")
    log.info(f"COMPLETADO en {duration:.0f}s")
    log.info(f"  Precios: {prices_ok} insertados, {prices_fail} fallidos")
    log.info(f"  Divisas: {fx_ok} registros")
    log.info(f"{'='*60}")

    if stats:
        log.info(f"  Cobertura: {stats['coverage']}%")
    log_run_result(prices_ok, prices_fail, fx_ok, duration, stats, dry_run=args.dry_run)

    # Lo descargado ya está guardado; el job sale en rojo para que nadie lo dé por completo.
    if stats and stats["coverage"] < MIN_COVERAGE:
        log.error(f"Cobertura {stats['coverage']}% < {MIN_COVERAGE}%. Faltan: {stats['missing'][:20]}")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
