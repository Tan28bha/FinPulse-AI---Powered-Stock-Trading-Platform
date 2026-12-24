from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from features import FEATURE_COLUMNS


class IsolationForestRiskModel:
    """Isolation Forest anomaly detector trained on normal + synthetic suspicious trading profiles."""

    def __init__(self, model_path: str):
        self.model_path = model_path
        self.scaler: StandardScaler
        self.model: IsolationForest
        self.feature_means: Dict[str, float] = {}
        self.feature_stds: Dict[str, float] = {}
        self.training_samples: int = 0
        self.load_or_train()

    def _vectorize(self, features: Dict[str, Any]) -> np.ndarray:
        return np.array([[float(features.get(col, 0.0)) for col in FEATURE_COLUMNS]], dtype=float)

    def _generate_synthetic_dataset(self, n_normal: int = 1200, n_anomalies: int = 80) -> np.ndarray:
        rng = np.random.default_rng(42)

        # Normal retail/institutional baseline transactions
        normal_qty = rng.integers(1, 35, size=n_normal)
        normal_price = rng.uniform(50.0, 500.0, size=n_normal)
        normal_val = normal_qty * normal_price
        normal_avg_val = normal_val * rng.uniform(0.75, 1.35, size=n_normal)
        normal_val_ratio = normal_val / np.maximum(normal_avg_val, 1.0)
        normal_z = (normal_val - normal_avg_val) / np.maximum(normal_avg_val * 0.35, 1.0)
        normal_1m = rng.poisson(0.3, size=n_normal)
        normal_5m = normal_1m + rng.poisson(0.6, size=n_normal)
        normal_1h = normal_5m + rng.poisson(1.8, size=n_normal)
        normal_24h = normal_1h + rng.poisson(4.0, size=n_normal)
        normal_bs_ratio = rng.uniform(0.25, 0.75, size=n_normal)
        normal_flip = rng.uniform(0.0, 0.4, size=n_normal)
        normal_price_dev = rng.exponential(0.6, size=n_normal)
        normal_vol_ratio = rng.uniform(0.4, 1.8, size=n_normal)

        normal_matrix = np.column_stack(
            [
                normal_val,
                normal_qty,
                normal_bs_ratio,
                normal_flip,
                normal_1m,
                normal_5m,
                normal_1h,
                normal_24h,
                normal_avg_val,
                normal_val_ratio,
                normal_z,
                normal_price_dev,
                normal_vol_ratio,
            ]
        )

        # Synthetic anomalous spikes (bursty HFT spoofing, wash flips, whale spikes)
        anom_qty = rng.integers(120, 900, size=n_anomalies)
        anom_price = rng.uniform(120.0, 550.0, size=n_anomalies)
        anom_val = anom_qty * anom_price
        anom_avg_val = rng.uniform(1500.0, 6000.0, size=n_anomalies)
        anom_val_ratio = anom_val / anom_avg_val
        anom_z = (anom_val - anom_avg_val) / 1500.0
        anom_1m = rng.integers(4, 15, size=n_anomalies)
        anom_5m = anom_1m + rng.integers(5, 25, size=n_anomalies)
        anom_1h = anom_5m + rng.integers(10, 40, size=n_anomalies)
        anom_24h = anom_1h + rng.integers(10, 60, size=n_anomalies)
        anom_bs_ratio = rng.choice([0.05, 0.5, 0.95], size=n_anomalies)
        anom_flip = rng.uniform(0.65, 1.0, size=n_anomalies)
        anom_price_dev = rng.uniform(4.0, 18.0, size=n_anomalies)
        anom_vol_ratio = rng.uniform(4.0, 18.0, size=n_anomalies)

        anom_matrix = np.column_stack(
            [
                anom_val,
                anom_qty,
                anom_bs_ratio,
                anom_flip,
                anom_1m,
                anom_5m,
                anom_1h,
                anom_24h,
                anom_avg_val,
                anom_val_ratio,
                anom_z,
                anom_price_dev,
                anom_vol_ratio,
            ]
        )

        return np.vstack([normal_matrix, anom_matrix])

    def train(self, extra_feature_dicts: List[Dict[str, Any]] | None = None) -> Dict[str, Any]:
        X = self._generate_synthetic_dataset()
        if extra_feature_dicts:
            extra_rows = np.vstack([self._vectorize(f) for f in extra_feature_dicts])
            X = np.vstack([X, extra_rows])

        self.scaler = StandardScaler()
        X_scaled = self.scaler.fit_transform(X)

        self.model = IsolationForest(
            n_estimators=150,
            contamination=0.06,
            random_state=42,
            n_jobs=-1,
        )
        self.model.fit(X_scaled)
        self.training_samples = int(X.shape[0])

        self.feature_means = {
            col: float(self.scaler.mean_[idx]) for idx, col in enumerate(FEATURE_COLUMNS)
        }
        self.feature_stds = {
            col: float(max(self.scaler.scale_[idx], 1e-6)) for idx, col in enumerate(FEATURE_COLUMNS)
        }

        Path(self.model_path).parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(
            {
                "scaler": self.scaler,
                "model": self.model,
                "training_samples": self.training_samples,
                "feature_means": self.feature_means,
                "feature_stds": self.feature_stds,
            },
            self.model_path,
        )
        return self.info()

    def load_or_train(self) -> None:
        path = Path(self.model_path)
        if path.exists():
            try:
                bundle = joblib.load(path)
                self.scaler = bundle["scaler"]
                self.model = bundle["model"]
                self.training_samples = int(bundle.get("training_samples", 0))
                self.feature_means = bundle.get("feature_means", {})
                self.feature_stds = bundle.get("feature_stds", {})
                return
            except Exception:
                pass
        self.train()

    def predict(self, features: Dict[str, Any]) -> Tuple[float, bool, List[str]]:
        """Score a feature dict.
        Returns (normalized_model_score in [0.0, 1.0], is_anomaly, top_anomaly_drivers).
        """
        vec = self._vectorize(features)
        scaled = self.scaler.transform(vec)

        # IsolationForest.decision_function: positive = normal, negative = anomalous
        decision = float(self.model.decision_function(scaled)[0])
        is_anomaly = int(self.model.predict(scaled)[0]) == -1

        # Smooth logistic mapping: decision=-0.20 -> ~0.92, decision=0.0 -> ~0.62, decision=+0.15 -> ~0.18
        model_score = 1.0 / (1.0 + float(np.exp(10.0 * (decision - 0.03))))
        model_score = round(min(1.0, max(0.0, model_score)), 4)

        # Identify most unusual features for model explainability
        z_contributions = []
        for idx, col in enumerate(FEATURE_COLUMNS):
            z = abs(float(scaled[0, idx]))
            if z >= 1.8:
                z_contributions.append((z, col))
        z_contributions.sort(reverse=True)
        drivers = [col for _, col in z_contributions[:3]]

        return model_score, is_anomaly, drivers

    def info(self) -> Dict[str, Any]:
        return {
            "algorithm": "IsolationForest",
            "nEstimators": self.model.n_estimators,
            "contamination": self.model.contamination,
            "trainingSamples": self.training_samples,
            "featureColumns": FEATURE_COLUMNS,
            "modelPath": self.model_path,
        }
