import unittest
from unittest.mock import patch

import numpy as np

import timesfm_forecasting


class FakeTimesFM:
    def forecast(self, horizon, inputs):
        points = np.tile(np.array([5.0, -2.0], dtype=np.float32), (1, 1))
        quantiles = np.zeros((1, horizon, 10), dtype=np.float32)
        quantiles[0, :2, 2] = [1.0, -5.0]
        quantiles[0, :2, 8] = [9.0, -3.0]
        return points[:, :horizon], quantiles


class TimesFMForecastingTests(unittest.TestCase):
    def test_forecast_clamps_negative_spending_and_returns_interval(self):
        with patch.object(timesfm_forecasting, "_get_model", return_value=FakeTimesFM()):
            forecast = timesfm_forecasting.forecast_daily_spending([1.0] * 14, 2)

        self.assertEqual(
            forecast,
            [
                {"amount": 5.0, "lower": 1.0, "upper": 9.0},
                {"amount": 0.0, "lower": 0.0, "upper": 0.0},
            ],
        )

    def test_rejects_invalid_horizon_and_history(self):
        with self.assertRaises(ValueError):
            timesfm_forecasting.forecast_daily_spending([1.0] * 14, 91)
        with self.assertRaises(ValueError):
            timesfm_forecasting.forecast_daily_spending([1.0] * 13, 1)
        with self.assertRaises(ValueError):
            timesfm_forecasting.forecast_daily_spending([1.0] * 13 + [-1.0], 1)


if __name__ == "__main__":
    unittest.main()
