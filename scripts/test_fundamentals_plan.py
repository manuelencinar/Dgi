"""python -m unittest discover -s scripts -p "test_*.py" """
import unittest
from datetime import date
from fundamentals_plan import FORCE_REFRESH_AT, cadence, needs_refresh_by_market_event, plan, refresh_reason

Q = ["2026-09-30", "2026-06-30", "2026-03-31", "2025-12-31"]
A = ["2025-12-31", "2024-12-31"]
HOY = date(2026, 12, 24)


def row(**k):
    return {"updated_at": "2026-12-01T06:00:00+00:00", "current_price": 10, "q": Q, "a": A,
            "next_earnings_date": None, **k}


class FundamentalsPlan(unittest.TestCase):
    def test_ritmo_de_cada_empresa(self):
        self.assertEqual(cadence(Q, A), (date(2026, 9, 30), 91))
        self.assertEqual(cadence(["2026-06-30", "2025-12-31"], A), (date(2026, 6, 30), 182))
        self.assertEqual(cadence([], A), (date(2025, 12, 31), 365))
        self.assertEqual(cadence(["2024-12-31"], A), (date(2025, 12, 31), 365))   # trimestres abandonados
        self.assertEqual(cadence([], []), (None, 365))

    def test_con_el_trimestre_al_dia_no_se_mira_hasta_el_siguiente(self):
        self.assertIsNone(refresh_reason(row(), HOY))
        self.assertIsNone(refresh_reason(row(updated_at="2026-11-01T06:00:00+00:00"), date(2027, 1, 31)))
        self.assertEqual(refresh_reason(row(), date(2027, 2, 5)), "periodo")

    def test_se_mira_una_vez_tras_presentar_resultados(self):
        r = row(next_earnings_date="2026-12-20")
        self.assertIsNone(refresh_reason(r, date(2026, 12, 21)))
        self.assertEqual(refresh_reason(r, date(2026, 12, 22)), "resultados")
        self.assertIsNone(refresh_reason({**r, "updated_at": "2026-12-22T06:00:00+00:00"}, HOY))

    def test_fecha_de_resultados_vieja_no_cuenta(self):
        self.assertIsNone(refresh_reason(row(next_earnings_date="2025-08-01"), HOY))

    def test_periodo_que_no_llega_se_reintenta_cada_vez_menos(self):
        r = row(q=["2026-08-31", "2026-05-31"], a=[])       # se espera desde el 4-ene-2027
        self.assertIsNone(refresh_reason({**r, "updated_at": "2027-01-04T05:00:00+00:00"}, date(2027, 1, 6)))
        self.assertEqual(refresh_reason({**r, "updated_at": "2027-01-04T05:00:00+00:00"}, date(2027, 1, 8)), "periodo")
        self.assertIsNone(refresh_reason({**r, "updated_at": "2027-03-01T05:00:00+00:00"}, date(2027, 3, 10)))
        self.assertEqual(refresh_reason({**r, "updated_at": "2027-03-01T05:00:00+00:00"}, date(2027, 3, 22)), "periodo")

    def test_nuevas_incompletas_y_forzadas(self):
        self.assertEqual(refresh_reason(None, HOY), "nueva")
        self.assertIsNone(refresh_reason(row(q=[], a=[]), HOY))
        self.assertEqual(refresh_reason(row(q=[], a=[], updated_at="2026-11-01"), HOY), "incompleta")
        self.assertEqual(refresh_reason(row(updated_at=FORCE_REFRESH_AT), HOY), "revision")

    def test_plan_primero_lo_mas_antiguo(self):
        rows = {"A": row(), "B": row(updated_at="2026-08-01"), "C": row(updated_at="2026-07-01")}
        self.assertEqual(plan(["A", "B", "C", "N"], rows, HOY),
                         [("N", "nueva"), ("C", "revision"), ("B", "revision")])

    def test_split_o_cambio_de_dividendo(self):
        d = date(2026, 12, 1)
        divs = [(date(2026, 6, 1), 0.5), (date(2026, 9, 1), 0.5), (date(2026, 12, 10), 0.5)]
        self.assertFalse(needs_refresh_by_market_event(d, [], divs))
        self.assertTrue(needs_refresh_by_market_event(d, [], divs[:2] + [(date(2026, 12, 10), 0.55)]))
        self.assertFalse(needs_refresh_by_market_event(date(2026, 12, 15), [], divs[:2] + [(date(2026, 12, 10), 0.55)]))
        self.assertTrue(needs_refresh_by_market_event(d, [(date(2026, 12, 5), 4.0)], []))


if __name__ == "__main__":
    unittest.main()
