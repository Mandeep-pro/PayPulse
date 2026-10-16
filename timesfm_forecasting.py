"""Lazy, CPU-safe integration with Google's TimesFM 2.5 model."""

import logging
import threading

logger = logging.getLogger(__name__)

MODEL_NAME = "Google TimesFM 2.5 (200M, PyTorch)"
MODEL_CHECKPOINT = "google/timesfm-2.5-200m-pytorch"
MAX_FORECAST_DAYS = 90

_model = None
_model_lock = threading.Lock()
_inference_lock = threading.Lock()


class TimesFMUnavailableError(RuntimeError):
    """Raised when TimesFM or its pretrained model cannot be loaded."""


class TimesFMForecastError(RuntimeError):
    """Raised when TimesFM cannot produce a valid forecast."""


def _get_model():
    global _model

    if _model is not None:
        return _model

    with _model_lock:
        if _model is not None:
            return _model

        try:
            import timesfm
            import torch
        except ImportError as error:
            raise TimesFMUnavailableError(
                "TimesFM dependencies are missing. Install them with "
                "`python -m pip install -r requirements.txt` and restart PayPulse."
            ) from error

        model_class = getattr(timesfm, "TimesFM_2p5_200M_torch", None)
        if model_class is None:
            raise TimesFMUnavailableError(
                "The installed TimesFM package does not include TimesFM 2.5. "
                "Upgrade it with `python -m pip install --upgrade "
                "'timesfm[torch]>=3.0.2'`."
            )

        try:
            torch.set_num_threads(max(1, min(torch.get_num_threads(), 4)))
            torch.set_float32_matmul_precision("high")
            model = model_class.from_pretrained(MODEL_CHECKPOINT)
            model.compile(
                timesfm.ForecastConfig(
                    max_context=512,
                    max_horizon=128,
                    normalize_inputs=True,
                    use_continuous_quantile_head=True,
                    force_flip_invariance=True,
                    infer_is_positive=True,
                    fix_quantile_crossing=True,
                    per_core_batch_size=1,
                )
            )
        except Exception as error:
            logger.exception("Could not load the TimesFM 2.5 model")
            raise TimesFMUnavailableError(
                "TimesFM 2.5 could not be loaded. Check your internet connection "
                "and available memory, then retry the forecast."
            ) from error

        _model = model
        return _model


def forecast_daily_spending(history, horizon):
    """Forecast daily expenses and return point and 80% interval estimates."""
    try:
        import numpy as np
    except ImportError as error:
        raise TimesFMUnavailableError(
            "TimesFM dependencies are missing. Install them with "
            "`python -m pip install -r requirements.txt` and restart PayPulse."
        ) from error

    if not 1 <= horizon <= MAX_FORECAST_DAYS:
        raise ValueError(f"Forecast horizon must be between 1 and {MAX_FORECAST_DAYS} days.")
    if len(history) < 14 or any(not np.isfinite(value) or value < 0 for value in history):
        raise ValueError("Forecast history must contain at least 14 finite, non-negative values.")

    model = _get_model()
    try:
        with _inference_lock:
            point_forecasts, quantile_forecasts = model.forecast(
                horizon=horizon,
                inputs=[np.asarray(history, dtype=np.float32)],
            )

        points = np.asarray(point_forecasts[0, :horizon], dtype=np.float64)
        quantiles = np.asarray(quantile_forecasts[0, :horizon], dtype=np.float64)
        if quantiles.ndim != 2 or quantiles.shape[1] < 9:
            raise ValueError("TimesFM returned an unexpected quantile output shape.")
        if points.shape != (horizon,) or quantiles.shape[0] != horizon:
            raise ValueError("TimesFM returned an incomplete forecast.")

        if not np.all(np.isfinite(points)) or not np.all(np.isfinite(quantiles[:, [2, 8]])):
            raise ValueError("TimesFM returned non-finite forecast values.")

        points = np.maximum(0.0, points)
        lower = np.minimum(np.maximum(0.0, quantiles[:, 2]), points)
        upper = np.maximum(points, np.maximum(0.0, quantiles[:, 8]))

        return [
            {
                "amount": round(float(point), 2),
                "lower": round(float(low), 2),
                "upper": round(float(high), 2),
            }
            for point, low, high in zip(points, lower, upper)
        ]
    except TimesFMUnavailableError:
        raise
    except Exception as error:
        logger.exception("TimesFM failed to forecast daily spending")
        raise TimesFMForecastError(
            "TimesFM could not calculate this forecast. Please retry."
        ) from error
