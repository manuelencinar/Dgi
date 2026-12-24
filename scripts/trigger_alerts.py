"""
trigger_alerts.py
-----------------
Pide a la web que recalcule las notas y compruebe las alertas de watchlist, en ese orden (la alerta de
zona de compra usa la nota). Lo lanza update_all.yml al terminar cada carga de datos.

El token se deriva de la clave de servicio (HMAC), que la web también tiene: misma receta que
webapp/lib/cron-auth.js. La clave no se envía.
"""

import hashlib
import hmac
import os
import sys

import requests

BASE = "https://www.everdiv.com/api"
STEPS = [("/cron/snapshot-scores", 310), ("/check-watchlist-alerts", 90)]


def cron_token(service_key: str) -> str:
    return hmac.new(service_key.strip().encode(), b"everdiv-cron", hashlib.sha256).hexdigest()


if __name__ == "__main__":
    token = cron_token(os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    ok = True
    for path, timeout in STEPS:
        # Si fallan las notas, las alertas se comprueban igual con las anteriores.
        try:
            res = requests.get(BASE + path, headers={"Authorization": f"Bearer {token}"}, timeout=timeout)
            print(path, res.status_code, res.text[:300])
            ok = ok and res.ok
        except requests.RequestException as e:
            print(path, type(e).__name__)
            ok = False
    sys.exit(0 if ok else 1)
