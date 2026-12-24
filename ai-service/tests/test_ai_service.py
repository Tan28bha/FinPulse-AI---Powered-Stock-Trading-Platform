import os
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from config import Settings  # noqa: E402
from engine import RiskAssessmentEngine  # noqa: E402
from kafka_worker import KafkaRiskWorker  # noqa: E402
from model import IsolationForestRiskModel  # noqa: E402
from storage import RiskStorage  # noqa: E402


@pytest.fixture
def isolated_engine(tmp_path):
    cfg = Settings(
        db_path=str(tmp_path / "risk.db"),
        model_path=str(tmp_path / "model.joblib"),
        kafka_enabled=False,
    )
    storage = RiskStorage(cfg.db_path)
    model = IsolationForestRiskModel(cfg.model_path)
    engine = RiskAssessmentEngine(settings=cfg, storage=storage, ml_model=model)
    return cfg, storage, model, engine


def test_normal_order_scores_low_and_allows(isolated_engine):
    _, storage, _, engine = isolated_engine
    res = engine.assess_transaction(
        event_id="evt-1",
        order_id="ORD-001",
        user_id="USR-001",
        symbol="AAPL",
        order_type="BUY",
        quantity=5,
        price=185.0,
        reference_price=185.0,
        source="TEST",
        persist=True,
    )
    assert res["orderId"] == "ORD-001"
    assert res["userId"] == "USR-001"
    assert 0.0 <= res["riskScore"] < 0.40
    assert res["riskLevel"] == "LOW"
    assert res["action"] == "ALLOW"
    assert res["duplicate"] is False
    assert storage.get_assessment_by_event_or_order("evt-1", "ORD-001") is not None


def test_suspicious_order_triggers_high_risk_flags_and_frequency(isolated_engine):
    _, _, _, engine = isolated_engine
    base_ts = time.time()

    # Build normal baseline history for user
    for i in range(6):
        engine.assess_transaction(
            event_id=f"evt-base-{i}",
            order_id=f"ORD-BASE-{i}",
            user_id="USR-999",
            symbol="AAPL",
            order_type="BUY" if i % 2 == 0 else "SELL",
            quantity=3,
            price=185.0,
            event_timestamp=base_ts - 20 + i,
            reference_price=185.0,
            persist=True,
        )

    # Spike: huge value, huge quantity, rapid frequency, large price deviation
    spike = engine.assess_transaction(
        event_id="evt-spike-1",
        order_id="ORD-SPIKE-1",
        user_id="USR-999",
        symbol="AAPL",
        order_type="BUY",
        quantity=500,
        price=220.0,
        event_timestamp=base_ts,
        reference_price=185.0,
        persist=True,
    )

    assert spike["riskLevel"] == "HIGH"
    assert spike["riskScore"] >= 0.75
    assert spike["action"] == "FLAG_FOR_REVIEW"
    assert "UNUSUAL_ORDER_VALUE" in spike["flags"]
    assert "HIGH_TRADING_FREQUENCY" in spike["flags"]
    assert "PRICE_DEVIATION_ANOMALY" in spike["flags"]
    assert "VOLUME_ANOMALY" in spike["flags"]
    assert len(spike["reasons"]) >= 3


def test_idempotency_prevents_duplicate_processing(isolated_engine):
    cfg, storage, _, engine = isolated_engine
    worker = KafkaRiskWorker(settings=cfg, engine=engine)

    payload = {
        "eventId": "evt-dup-100",
        "orderId": "ORD-100",
        "userId": "USR-100",
        "symbol": "MSFT",
        "type": "BUY",
        "quantity": 4,
        "price": 410.0,
    }
    first = worker.handle_raw_message(payload, source="KAFKA")
    second = worker.handle_raw_message(payload, source="KAFKA")

    assert first is not None and first["duplicate"] is False
    assert second is not None and second["duplicate"] is True
    assert worker.processed_count == 1
    assert worker.duplicate_count == 1
    assert len(storage.list_assessments(user_id="USR-100")) == 1


def test_fastapi_endpoints_assess_and_retrieve(tmp_path, monkeypatch):
    monkeypatch.setenv("AI_DB_PATH", str(tmp_path / "api_risk.db"))
    monkeypatch.setenv("AI_MODEL_PATH", str(tmp_path / "api_model.joblib"))
    monkeypatch.setenv("AI_KAFKA_ENABLED", "false")

    # Reload main with isolated temp paths
    import importlib
    import config
    import main

    importlib.reload(config)
    importlib.reload(main)

    with TestClient(main.app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "UP"

        r_assess = client.post(
            "/api/v1/ai/assess-order",
            json={
                "eventId": "evt-api-1",
                "orderId": "ORD-API-1",
                "userId": "USR-API-1",
                "symbol": "TSLA",
                "type": "BUY",
                "quantity": 400,
                "price": 250.0,
                "referencePrice": 220.0,
            },
        )
        assert r_assess.status_code == 200
        body = r_assess.json()
        assert body["orderId"] == "ORD-API-1"
        assert body["riskLevel"] == "HIGH"
        assert body["action"] == "FLAG_FOR_REVIEW"

        r_get = client.get("/api/v1/ai/assessments/ORD-API-1")
        assert r_get.status_code == 200
        assert r_get.json()["orderId"] == "ORD-API-1"

        r_user = client.get("/api/v1/ai/assessments/user/USR-API-1")
        assert r_user.status_code == 200
        assert len(r_user.json()) == 1

        r_retrain = client.post("/api/v1/ai/model/retrain")
        assert r_retrain.status_code == 200
        assert r_retrain.json()["status"] == "RETRAINED"
