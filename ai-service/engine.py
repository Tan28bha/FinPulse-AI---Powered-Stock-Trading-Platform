import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from config import Settings
from features import extract_features
from model import IsolationForestRiskModel
from rules import evaluate_rules
from storage import RiskStorage


class RiskAssessmentEngine:
    """Combines feature extraction, rule engine, Isolation Forest ML model, and persistence."""

    def __init__(self, settings: Settings, storage: RiskStorage, ml_model: IsolationForestRiskModel):
        self.settings = settings
        self.storage = storage
        self.ml_model = ml_model

    def assess_transaction(
        self,
        *,
        order_id: str,
        user_id: str,
        symbol: str,
        order_type: str,
        quantity: int,
        price: float,
        event_id: Optional[str] = None,
        event_timestamp: Optional[float] = None,
        reference_price: Optional[float] = None,
        avg_market_volume: Optional[float] = None,
        source: str = "API",
        persist: bool = True,
    ) -> Dict[str, Any]:
        """Run risk assessment. When persist=True, enforces strict eventId/orderId idempotency."""
        effective_event_id = event_id or f"order:{order_id}"

        if persist:
            existing = self.storage.get_assessment_by_event_or_order(effective_event_id, order_id)
            if existing is not None:
                return {**existing, "duplicate": True}

        ts = event_timestamp if event_timestamp is not None else time.time()
        features = extract_features(
            storage=self.storage,
            user_id=user_id,
            symbol=symbol.upper(),
            order_type=order_type.upper(),
            quantity=int(quantity),
            price=float(price),
            event_ts=ts,
            reference_price=reference_price,
            avg_market_volume=avg_market_volume,
        )

        rule_score, flags, reasons = evaluate_rules(features, self.settings)
        model_score, is_anomaly, ml_drivers = self.ml_model.predict(features)

        total_weight = max(1e-6, self.settings.rule_weight + self.settings.ml_weight)
        combined_score = (
            (self.settings.rule_weight * rule_score) + (self.settings.ml_weight * model_score)
        ) / total_weight
        # Escalate moderately if both ML and rules agree strongly
        if is_anomaly and rule_score >= 0.45:
            combined_score = max(combined_score, min(1.0, (combined_score + 0.12)))

        risk_score = round(min(1.0, max(0.0, combined_score)), 2)

        if is_anomaly and "ML_ISOLATION_FOREST_ANOMALY" not in flags:
            flags = [*flags, "ML_ISOLATION_FOREST_ANOMALY"]
            driver_str = ", ".join(ml_drivers) if ml_drivers else "multi-feature profile"
            reasons = [
                *reasons,
                f"Isolation Forest flagged anomalous pattern (score {model_score:.2f}; drivers: {driver_str}).",
            ]

        if risk_score >= self.settings.high_risk_threshold:
            risk_level = "HIGH"
            action = "FLAG_FOR_REVIEW"
        elif risk_score >= self.settings.medium_risk_threshold:
            risk_level = "MEDIUM"
            action = "MONITOR"
        else:
            risk_level = "LOW"
            action = "ALLOW"

        assessment: Dict[str, Any] = {
            "eventId": effective_event_id,
            "orderId": order_id,
            "userId": user_id,
            "symbol": symbol.upper(),
            "orderType": order_type.upper(),
            "quantity": int(quantity),
            "price": round(float(price), 2),
            "orderValue": round(float(price) * int(quantity), 2),
            "riskScore": risk_score,
            "ruleScore": round(rule_score, 2),
            "modelScore": round(model_score, 2),
            "riskLevel": risk_level,
            "action": action,
            "flags": flags,
            "reasons": reasons,
            "features": features,
            "source": source,
            "assessedAt": datetime.now(timezone.utc).isoformat(),
            "duplicate": False,
        }

        if persist:
            inserted = self.storage.save_assessment_and_history(assessment, ts)
            if not inserted:
                existing = self.storage.get_assessment_by_event_or_order(effective_event_id, order_id)
                if existing is not None:
                    return {**existing, "duplicate": True}

        return assessment

    @staticmethod
    def to_kafka_event(assessment: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "eventId": f"risk:{assessment['orderId']}",
            "sourceEventId": assessment["eventId"],
            "orderId": assessment["orderId"],
            "userId": assessment["userId"],
            "symbol": assessment["symbol"],
            "orderType": assessment["orderType"],
            "quantity": assessment["quantity"],
            "price": assessment["price"],
            "orderValue": assessment["orderValue"],
            "riskScore": assessment["riskScore"],
            "ruleScore": assessment["ruleScore"],
            "modelScore": assessment["modelScore"],
            "riskLevel": assessment["riskLevel"],
            "flags": assessment["flags"],
            "reasons": assessment["reasons"],
            "action": assessment["action"],
            "assessedAt": assessment["assessedAt"],
        }
