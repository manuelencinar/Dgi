"""
fundamentals_plan.py
--------------------
Decide qué empresas hay que volver a descargar (lógica pura, sin red, testeada en
test_fundamentals_plan.py).

Las cuentas solo cambian cuando la empresa las publica: quien ya tiene su último periodo NO se vuelve
a mirar hasta que le toca el siguiente. El ritmo (trimestral / semestral / anual) se deduce de los
periodos que ya tenemos guardados de cada una.

Motivos para descargar (`reason`):
  nueva       no está en la BD
  incompleta  sin precio ni cuentas (se reintenta cada 30 días)
  resultados  ya ha pasado su fecha de presentación y no la hemos mirado desde entonces
  periodo     debería existir un periodo nuevo y aún no lo tenemos (cada 4 días; pasados 45, cada 21)
  revision    120 días sin mirarla (red de seguridad)
Un split o un cambio de dividendo se detecta en update_market.py (semanal), que pone `updated_at` a
1970 para que aquí salte `revision`.
"""

from datetime import date, datetime, timedelta

FORCE_REFRESH_AT = "1970-01-01T00:00:00+00:00"

RESULTS_LAG  = 2      # días tras la presentación hasta que los datos suelen estar disponibles
PUBLISH_LAG  = {91: 35, 182: 50, 365: 75}   # días del cierre del periodo a la publicación
RETRY_DAYS   = 4
RETRY_WINDOW = 45
SLOW_RETRY   = 21
STUB_RETRY   = 30
MAX_AGE      = 120


def _d(v) -> date | None:
    if not v:
        return None
    try:
        return date.fromisoformat(str(v)[:10])
    except ValueError:
        return None


def cadence(quarters: list, annuals: list) -> tuple[date | None, int]:
    """(último periodo que tenemos, días hasta el cierre del siguiente)."""
    q = sorted((d for d in map(_d, quarters or []) if d), reverse=True)
    a = max((d for d in map(_d, annuals or []) if d), default=None)
    # Sin trimestres, o con trimestres abandonados hace mucho: solo hay cuentas anuales
    if not q or (a and (a - q[0]).days > 100):
        return a, 365
    last = max(q[0], a) if a else q[0]
    if len(q) < 2:
        return last, 182
    return last, 91 if min((q[i] - q[i + 1]).days for i in range(len(q) - 1)) <= 135 else 182


def refresh_reason(row: dict | None, today: date) -> str | None:
    """None = está al día, no hay que mirarla."""
    if not row or not row.get("updated_at"):
        return "nueva"
    checked = _d(row["updated_at"]) or date.min
    since = (today - checked).days
    if since >= MAX_AGE:
        return "revision"

    last, days = cadence(row.get("q"), row.get("a"))
    if last is None or row.get("current_price") is None:
        return "incompleta" if since >= STUB_RETRY else None

    results = _d(row.get("next_earnings_date"))
    if results and results > last and checked < results + timedelta(days=RESULTS_LAG) <= today:
        return "resultados"

    expected = last + timedelta(days=days + PUBLISH_LAG[days])
    if today >= expected:
        wait = RETRY_DAYS if (today - expected).days <= RETRY_WINDOW else SLOW_RETRY
        if since >= wait:
            return "periodo"
    return None


def plan(tickers: list[str], rows: dict, today: date) -> list[tuple[str, str]]:
    """[(ticker, motivo)] de lo que toca hoy, lo que lleva más tiempo sin mirarse primero."""
    due = []
    for t in dict.fromkeys(tickers):
        r = refresh_reason(rows.get(t), today)
        if r:
            due.append((t, r))
    return sorted(due, key=lambda x: ((rows.get(x[0]) or {}).get("updated_at") or "", x[0]))


def needs_refresh_by_market_event(checked: datetime | date, splits: list, dividends: list) -> bool:
    """
    ¿Ha pasado algo en bolsa desde la última descarga que cambie los datos por acción?
    splits / dividends: [(fecha, valor)] en orden ascendente, del último año.
    Un split descuadra el dividendo y el BPA; un pago distinto del anterior es una subida o un recorte.
    """
    day = checked.date() if isinstance(checked, datetime) else checked
    if any(d > day for d, _ in splits):
        return True
    for (_, prev), (d, cur) in zip(dividends, dividends[1:]):
        if d > day and prev > 0 and abs(cur / prev - 1) > 0.01:
            return True
    return False
