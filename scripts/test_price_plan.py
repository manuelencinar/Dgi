"""python -m unittest discover -s scripts -p "test_*.py" """
import unittest
from datetime import date, datetime, timezone
from price_plan import coverage, expected_close, is_final, plan


def utc(y, m, d, h=0, mi=0):
    return datetime(y, m, d, h, mi, tzinfo=timezone.utc)


class PricePlan(unittest.TestCase):
    def test_cierre_esperado_por_mercado(self):
        now = utc(2026, 12, 23, 17, 0)   # miércoles: Europa cerrada, EE.UU. abierto
        self.assertEqual(expected_close("ITX.MC", now), date(2026, 12, 23))
        self.assertEqual(expected_close("AAPL", now), date(2026, 12, 22))
        self.assertEqual(expected_close("BRK.B", now), date(2026, 12, 22))
        self.assertEqual(expected_close("RY.TO", now), date(2026, 12, 22))

    def test_fin_de_semana_y_lunes(self):
        self.assertEqual(expected_close("AAPL", utc(2026, 12, 20, 12)), date(2026, 12, 18))
        self.assertEqual(expected_close("AAPL", utc(2026, 12, 21, 12)), date(2026, 12, 18))

    def test_un_precio_intradia_no_es_definitivo(self):
        now = utc(2026, 12, 23, 22, 0)
        d = date(2026, 12, 23)
        self.assertFalse(is_final("AAPL", (d, utc(2026, 12, 23, 18)), now))
        self.assertTrue(is_final("AAPL", (d, utc(2026, 12, 23, 21, 30)), now))
        self.assertFalse(is_final("AAPL", (d, None), now))

    def test_plan_ordena_por_atraso_y_aparta_los_muertos(self):
        now = utc(2026, 12, 23, 22, 0)
        last = {
            "ITX.MC": (date(2026, 12, 23), utc(2026, 12, 23, 17)),
            "AAPL": (date(2026, 12, 22), utc(2026, 12, 22, 22)),
            "ZTS": (date(2026, 12, 10), utc(2026, 12, 10, 22)),
        }
        p = plan(["AAPL", "ITX.MC", "ZTS", "MUERTO", "^GSPC"], last, now, first=["^GSPC"])
        self.assertEqual(p["done"], ["ITX.MC"])
        self.assertEqual(p["alive"], ["^GSPC", "ZTS", "AAPL"])
        self.assertEqual(p["dead"], ["MUERTO"])

    def test_los_muertos_se_prueban_todos_en_cinco_dias(self):
        dead = [f"X{i}" for i in range(200)]
        seen = []
        for d in range(5):
            seen += plan(dead, {}, utc(2026, 12, 14 + d, 22))["dead_today"]
        self.assertEqual(sorted(seen), sorted(dead))

    def test_cobertura(self):
        self.assertEqual(coverage(["A"], ["B", "C", "D"], {"B": 1}), 50.0)
        self.assertEqual(coverage([], [], {}), 0.0)


if __name__ == "__main__":
    unittest.main()
