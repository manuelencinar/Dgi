"""
market_metrics.py
-----------------
Lo que cambia con la cotización entre dos presentaciones de resultados (lógica pura, sin red,
testeada en test_market_metrics.py). Lo usa update_market.py cada semana.
"""

MIN_SESSIONS = 200


def price_levels(closes: list, highs: list, lows: list) -> dict:
    """MM200 y rango de 52 semanas, desde un año de sesiones en orden ascendente."""
    out = {}
    closes = [c for c in closes if c and c == c]
    highs  = [h for h in highs if h and h == h]
    lows   = [x for x in lows if x and x == x]
    if len(closes) >= MIN_SESSIONS:
        out["ma200"] = round(sum(closes[-MIN_SESSIONS:]) / MIN_SESSIONS, 4)
        if highs and lows:
            out["week52_high"] = round(max(highs), 4)
            out["week52_low"]  = round(min(lows), 4)
    return out


def rescaled_multiples(row: dict, close: float) -> dict:
    """
    PER, PER previsto, precio/valor contable y capitalización al precio de hoy.

    El beneficio no ha cambiado desde las últimas cuentas, así que PER = precio / BPA, y el resto se mueve
    en la misma proporción que el PER. El BPA puede venir en otra unidad (libras con precio en peniques):
    se elige la que casa con el PER guardado y, si ninguna casa (otra divisa), no se toca nada.
    """
    eps, pe = row.get("eps_trailing"), row.get("pe_trailing")
    if not eps or not pe or eps <= 0 or pe <= 0 or not close:
        return {}
    new = min((close / eps, close / eps / 100), key=lambda v: abs(v / pe - 1))
    k = new / pe
    if not 0.4 < k < 2.5:
        return {}
    out = {"pe_trailing": round(new, 4)}
    for f, nd in (("pe_forward", 4), ("price_to_book", 4), ("market_cap_m", 2)):
        if row.get(f):
            out[f] = round(row[f] * k, nd)
    return out
