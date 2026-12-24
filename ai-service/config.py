import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List


BASE_DIR = Path(__file__).resolve().parent


@dataclass
class Settings:
    kafka_bootstrap_servers: str = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
    kafka_consumer_group: str = os.getenv("KAFKA_CONSUMER_GROUP", "ai-risk-service-group")
    kafka_order_created_topics: List[str] = field(
        default_factory=lambda: [
            t.strip()
            for t in os.getenv("KAFKA_ORDER_CREATED_TOPICS", "order.created,order-created").split(",")
            if t.strip()
        ]
    )
    kafka_risk_assessed_topic: str = os.getenv("KAFKA_RISK_ASSESSED_TOPIC", "order.risk.assessed")
    kafka_enabled: bool = os.getenv("AI_KAFKA_ENABLED", "true").lower() == "true"

    db_path: str = os.getenv("AI_DB_PATH", str(BASE_DIR / "data" / "ai_risk.db"))
    model_path: str = os.getenv("AI_MODEL_PATH", str(BASE_DIR / "artifacts" / "isolation_forest.joblib"))

    # Configurable combination weights (normalized in engine)
    rule_weight: float = float(os.getenv("AI_RULE_WEIGHT", "0.55"))
    ml_weight: float = float(os.getenv("AI_ML_WEIGHT", "0.45"))

    # Risk level thresholds on 0.0 - 1.0 scale
    medium_risk_threshold: float = float(os.getenv("AI_MEDIUM_THRESHOLD", "0.40"))
    high_risk_threshold: float = float(os.getenv("AI_HIGH_THRESHOLD", "0.75"))

    # Rule thresholds
    max_normal_order_value: float = float(os.getenv("AI_MAX_NORMAL_ORDER_VALUE", "25000.0"))
    extreme_order_value: float = float(os.getenv("AI_EXTREME_ORDER_VALUE", "75000.0"))
    max_normal_quantity: int = int(os.getenv("AI_MAX_NORMAL_QTY", "100"))
    extreme_quantity: int = int(os.getenv("AI_EXTREME_QTY", "300"))
    freq_1m_threshold: int = int(os.getenv("AI_FREQ_1M_THRESHOLD", "4"))
    freq_5m_threshold: int = int(os.getenv("AI_FREQ_5M_THRESHOLD", "10"))
    freq_1h_threshold: int = int(os.getenv("AI_FREQ_1H_THRESHOLD", "25"))
    value_deviation_ratio_threshold: float = float(os.getenv("AI_VALUE_DEV_RATIO", "3.0"))
    price_deviation_pct_threshold: float = float(os.getenv("AI_PRICE_DEV_PCT", "5.0"))
    volume_anomaly_ratio_threshold: float = float(os.getenv("AI_VOLUME_ANOMALY_RATIO", "3.5"))


settings = Settings()
