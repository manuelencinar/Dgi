"""
price_plan.py
-------------
Decide QUÉ tickers hay que pedir en cada run de precios y en qué orden (lógica pura, sin red,
testeada en test_price_plan.py).

Por qué: la fuente corta tras ~1.400 peticiones seguidas. Pidiendo los 2.500 por orden alfabético
se perdía siempre el final (de la M a la Z y los índices). Ahora:
  - no se pide lo que ya tiene guardado su cierre definitivo (a las 22:00 Europa ya está),
  - primero lo más atrasado,
  - los tickers que llevan semanas sin servirse se prueban por turnos (1/5 cada día).
"""

import zlib
from datetime import date, datetime, timedelta, timezone

# Sufijos de bolsas americanas (cierran con Nueva York o antes). Sin sufijo = EE.UU.
AMERICAS = {"TO", "V", "NE", "CN", "MX", "SA", "SN", "BA"}
CLOSE_AMERICAS = (21, 15)   # UTC, peor caso (invierno)
CLOSE_REST     = (16, 45)   # UTC, peor caso (Europa en invierno); Asia cierra mucho antes
DEAD_ROTATION  = 5


def close_time(ticker: str) -> tuple[int, int]:
    if ticker.startswith("^"):
        return CLOSE_AMERICAS if ticker in ("^GSPC", "^NDX") else CLOSE_REST
    suffix = ticker.rsplit(".", 1)[1].upper() if "." in ticker else ""
    # BRK.B, BF.B: una clase de acción no es una bolsa
    return CLOSE_AMERICAS if suffix in AMERICAS or suffix in ("", "A", "B") else CLOSE_REST


def close_at(ticker: str, day: date) -> datetime:
    h, m = close_time(ticker)
    return datetime(day.year, day.month, day.day, h, m, tzinfo=timezone.utc)


def expected_close(ticker: str, now: datetime) -> date:
    """Fecha del último cierre que ya debería existir para ese mercado."""
    d = now.date()
    if d.weekday() >= 5 or now < close_at(ticker, d):
        d -= timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return d


def is_final(ticker: str, row, now: datetime) -> bool:
    """True si lo guardado es el último cierre esperado y se guardó DESPUÉS del cierre (no intradía)."""
    if not row:
        return False
    day, saved = row
    if day < expected_close(ticker, now):
        return False
    return saved is not None and saved >= close_at(ticker, day)


def plan(tickers: list[str], last: dict, now: datetime, first=()) -> dict:
    """
    last: {ticker: (fecha del último cierre guardado, cuándo se guardó)} de las últimas semanas.
    Devuelve {done, alive, dead, dead_today}: `alive` es lo que hay que pedir (y sobre lo que se mide
    la cobertura); `dead_today` se intenta al final sin contar para la cobertura.
    """
    tickers = list(dict.fromkeys(tickers))
    first_set = set(first)
    done, alive, dead = [], [], []
    for t in tickers:
        if is_final(t, last.get(t), now):
            done.append(t)
        elif t in last or t in first_set:
            alive.append(t)
        else:
            dead.append(t)
    alive.sort(key=lambda t: (t not in first_set, last[t][0] if t in last else date.min, t))
    turn = now.date().toordinal() % DEAD_ROTATION
    dead_today = [t for t in dead if zlib.crc32(t.encode()) % DEAD_ROTATION == turn]
    return {"done": done, "alive": alive, "dead": dead, "dead_today": dead_today}


def coverage(done, alive, got) -> float:
    """% de tickers que funcionan y tienen precio al día tras el run."""
    total = len(done) + len(alive)
    if not total:
        return 0.0
    return round(100 * (len(done) + sum(1 for t in alive if t in got)) / total, 1)
