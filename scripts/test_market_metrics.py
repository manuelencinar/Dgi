"""python -m unittest discover -s scripts -p "test_*.py" """
import unittest
from market_metrics import price_levels, rescaled_multiples


class MarketMetrics(unittest.TestCase):
    def test_media_y_rango(self):
        closes = [10.0] * 50 + [20.0] * 200
        out = price_levels(closes, [c + 1 for c in closes], [c - 1 for c in closes])
        self.assertEqual(out, {"ma200": 20.0, "week52_high": 21.0, "week52_low": 9.0})

    def test_sin_un_año_de_datos_no_se_inventa(self):
        self.assertEqual(price_levels([10.0] * 150, [11.0] * 150, [9.0] * 150), {})

    def test_multiplos_al_precio_de_hoy(self):
        row = {"eps_trailing": 5, "pe_trailing": 20, "pe_forward": 18, "price_to_book": 4, "market_cap_m": 1000}
        self.assertEqual(rescaled_multiples(row, 110),
                         {"pe_trailing": 22.0, "pe_forward": 19.8, "price_to_book": 4.4, "market_cap_m": 1100.0})

    def test_repetirlo_no_acumula(self):
        row = {"eps_trailing": 5, "pe_trailing": 20, "market_cap_m": 1000}
        row.update(rescaled_multiples(row, 110))
        self.assertEqual(rescaled_multiples(row, 110), {"pe_trailing": 22.0, "market_cap_m": 1100.0})

    def test_londres_en_peniques(self):
        self.assertEqual(rescaled_multiples({"eps_trailing": 0.5, "pe_trailing": 10}, 550), {"pe_trailing": 11.0})

    def test_otra_divisa_o_perdidas_no_se_tocan(self):
        self.assertEqual(rescaled_multiples({"eps_trailing": 100, "pe_trailing": 15}, 40), {})
        self.assertEqual(rescaled_multiples({"eps_trailing": -1, "pe_trailing": None}, 40), {})


if __name__ == "__main__":
    unittest.main()
