"""
trigger_alerts.py
-----------------
Pide a la web que compruebe las alertas de watchlist. Lo lanza update_all.yml al terminar los precios.

El token se deriva de la clave de servicio (HMAC), que la web también tiene: misma receta que
webapp/lib/cron-auth.js. La clave no se envía.
"""

import hashlib
import hmac
import os
import sys

import requests

URL = "https://www.everdiv.com/api/check-watchlist-alerts"


def cron_token(service_key: str) -> str:
    return hmac.new(service_key.strip().encode(), b"everdiv-cron", hashlib.sha256).hexdigest()


if __name__ == "__main__":
    token = cron_token(os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    res = requests.get(URL, headers={"Authorization": f"Bearer {token}"}, timeout=90)
    print(res.status_code, res.text[:300])
    sys.exit(0 if res.ok else 1)
