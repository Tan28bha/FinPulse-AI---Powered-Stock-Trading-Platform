import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Ensure ai-service directory is on sys.path regardless of cwd
SERVICE_DIR = str(Path(__file__).resolve().parent)
if SERVICE_DIR not in sys.path:
    sys.path.insert(0, SERVICE_DIR)

from config import settings  # noqa: E402
from engine import RiskAssessmentEngine  # noqa: E402
from kafka_worker import KafkaRiskWorker  # noqa: E402
from model import IsolationForestRiskModel  # noqa: E402
from storage import RiskStorage  # noqa: E402


storage = RiskStorage(settings.db_path)
ml_model = IsolationForestRiskModel(settings.model_path)
engine = RiskAssessmentEngine(settings=settings, storage=storage, ml_model=ml_model)
kafka_worker = KafkaRiskWorker(settings=settings, engine=engine)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    kafka_worker.start()
    try:
        yield
    finally:
        kafka_worker.stop()


app = FastAPI(
    title="FinPulse AI Risk & Fraud Detection Service",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AssessOrderRequest(BaseModel):
    eventId: Optional[str] = None
    orderId: str
    userId: str
    symbol: str
    type: str = Field(default="BUY", description="BUY or SELL")
    quantity: int = Field(ge=1)
    price: float = Field(gt=0)
    referencePrice: Optional[float] = None
    avgMarketVolume: Optional[float] = None
    timestamp: Optional[float] = None


class OrderPreviewRequest(BaseModel):
    symbol: str
    type: str = "BUY"
    quantity: int = Field(ge=1)
    price: float = Field(gt=0)
    userId: Optional[str] = None
    cashBalance: float = 0.0
    currentHoldingQty: int = 0
    totalPortfolioValue: float = 0.0
    openPrice: Optional[float] = None
    highPrice: Optional[float] = None
    lowPrice: Optional[float] = None


class HoldingInput(BaseModel):
    symbol: str
    quantity: int
    currentValue: float
    invested: float
    pnlPercent: float = 0.0


class PortfolioInsightsRequest(BaseModel):
    cashBalance: float = 0.0
    totalInvested: float = 0.0
    currentValue: float = 0.0
    holdings: List[HoldingInput] = []


@app.get("/health")
@app.get("/actuator/health")
def health():
    return {
        "status": "UP",
        "service": "ai-service",
        "model": ml_model.info(),
        "kafka": {
            "enabled": settings.kafka_enabled,
            "connected": kafka_worker.connected,
            "processedEvents": kafka_worker.processed_count,
            "duplicateEventsSkipped": kafka_worker.duplicate_count,
            "lastError": kafka_worker.last_error,
        },
    }


@app.post("/api/v1/ai/assess-order")
def assess_order(req: AssessOrderRequest):
    """Idempotent risk assessment endpoint for Order Service and event pipelines.
    Never rejects or executes trades directly; returns advisory assessment to Order Service.
    """
    assessment = engine.assess_transaction(
        order_id=req.orderId,
        user_id=req.userId,
        symbol=req.symbol,
        order_type=req.type,
        quantity=req.quantity,
        price=req.price,
        event_id=req.eventId,
        event_timestamp=req.timestamp,
        reference_price=req.referencePrice,
        avg_market_volume=req.avgMarketVolume,
        source="ORDER_SERVICE",
        persist=True,
    )
    if not assessment.get("duplicate"):
        kafka_worker.publish_assessment(assessment)
    return assessment


@app.post("/api/v1/ai/analyze-order")
def analyze_order_preview(req: OrderPreviewRequest):
    """Non-persisting pre-trade risk preview for the Trading Terminal UI."""
    assessment = engine.assess_transaction(
        order_id=f"preview-{req.symbol}-{req.quantity}",
        user_id=req.userId or "preview-user",
        symbol=req.symbol,
        order_type=req.type,
        quantity=req.quantity,
        price=req.price,
        reference_price=req.openPrice,
        source="UI_PREVIEW",
        persist=False,
    )

    flags = list(assessment["flags"])
    reasons = list(assessment["reasons"])
    score = float(assessment["riskScore"])

    if req.type.upper() == "BUY" and req.cashBalance > 0:
        order_val = req.price * req.quantity
        cash_ratio = order_val / req.cashBalance
        if cash_ratio > 0.75:
            score = min(1.0, round(max(score, 0.65), 2))
            if "HIGH_CASH_UTILIZATION" not in flags:
                flags.append("HIGH_CASH_UTILIZATION")
                reasons.append(f"Uses {cash_ratio * 100:.0f}% of available buying power.")
    elif req.type.upper() == "SELL" and req.quantity > req.currentHoldingQty:
        score = min(1.0, round(max(score, 0.80), 2))
        if "INSUFFICIENT_HOLDINGS" not in flags:
            flags.append("INSUFFICIENT_HOLDINGS")
            reasons.append(
                f"Order quantity ({req.quantity}) exceeds held shares ({req.currentHoldingQty})."
            )

    risk_level = (
        "HIGH"
        if score >= settings.high_risk_threshold
        else "MEDIUM"
        if score >= settings.medium_risk_threshold
        else "LOW"
    )
    action = (
        "FLAG_FOR_REVIEW"
        if risk_level == "HIGH"
        else "MONITOR"
        if risk_level == "MEDIUM"
        else "ALLOW"
    )

    return {
        "symbol": assessment["symbol"],
        "riskScore": score,
        "ruleScore": assessment["ruleScore"],
        "modelScore": assessment["modelScore"],
        "riskLevel": risk_level,
        "action": action,
        "anomalyDetected": risk_level == "HIGH" or "ML_ISOLATION_FOREST_ANOMALY" in flags,
        "flags": flags,
        "reasons": reasons,
        "features": assessment["features"],
        "summary": (
            f"Risk score {score:.2f} ({risk_level}, {action}) for {req.type.upper()} "
            f"{req.quantity} {req.symbol} (${req.price * req.quantity:,.2f})."
        ),
    }


@app.get("/api/v1/ai/assessments")
def list_assessments(
    userId: Optional[str] = Query(default=None),
    riskLevel: Optional[str] = Query(default=None),
    symbol: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
):
    return storage.list_assessments(user_id=userId, risk_level=riskLevel, symbol=symbol, limit=limit)


@app.get("/api/v1/ai/assessments/{order_id}")
def get_assessment_by_order(order_id: str):
    item = storage.get_assessment_by_event_or_order(event_id=None, order_id=order_id)
    if item is None:
        raise HTTPException(status_code=404, detail=f"No risk assessment found for order {order_id}")
    return item


@app.get("/api/v1/ai/assessments/user/{user_id}")
def get_assessments_by_user(user_id: str, limit: int = Query(default=50, ge=1, le=500)):
    return storage.list_assessments(user_id=user_id, limit=limit)


@app.get("/api/v1/ai/model/info")
def get_model_info():
    return ml_model.info()


@app.post("/api/v1/ai/model/retrain")
def retrain_model():
    stored_features = storage.get_training_feature_rows()
    info = ml_model.train(extra_feature_dicts=stored_features)
    return {
        "status": "RETRAINED",
        "historicalSamplesIncluded": len(stored_features),
        "model": info,
    }


@app.post("/api/v1/ai/portfolio-insights")
def portfolio_insights(req: PortfolioInsightsRequest):
    holdings = req.holdings
    total_holdings_val = sum(max(0.0, h.currentValue) for h in holdings)
    total_equity = total_holdings_val + max(0.0, req.cashBalance)

    if not holdings or total_holdings_val <= 0:
        return {
            "diversificationScore": 0,
            "concentrationRisk": "NONE",
            "topHoldingSymbol": None,
            "topHoldingWeightPct": 0.0,
            "insights": ["No active equity positions yet. Cash reserve is 100% of account equity."],
            "recommendations": ["Allocate across 3–5 uncorrelated tickers to reduce single-stock risk."],
        }

    weights = [
        (h.symbol, (h.currentValue / total_holdings_val) * 100.0, h.pnlPercent)
        for h in holdings
    ]
    weights.sort(key=lambda item: item[1], reverse=True)
    top_symbol, top_weight, _ = weights[0]

    hhi = sum((w / 100.0) ** 2 for _, w, _ in weights)
    diversification_score = int(round((1.0 - hhi) * 100)) if len(weights) > 1 else 15

    if top_weight >= 60.0:
        conc_risk = "HIGH"
    elif top_weight >= 35.0:
        conc_risk = "MEDIUM"
    else:
        conc_risk = "LOW"

    cash_pct = (req.cashBalance / total_equity) * 100.0 if total_equity > 0 else 0.0
    insights = [
        f"Largest position is {top_symbol} at {top_weight:.1f}% of invested holdings.",
        f"Cash buffer stands at {cash_pct:.1f}% of total account equity (${req.cashBalance:,.2f}).",
    ]
    recommendations = []
    if len(weights) < 3:
        recommendations.append("Consider adding positions in additional symbols to improve diversification.")
    if top_weight >= 50.0:
        recommendations.append(f"Trim or hedge {top_symbol} exposure below 40% to mitigate single-name drawdown.")
    if cash_pct < 10.0:
        recommendations.append("Cash reserve is below 10%; keep dry powder available for volatility dips.")
    if not recommendations:
        recommendations.append("Portfolio allocation and cash buffer are well balanced.")

    return {
        "diversificationScore": diversification_score,
        "concentrationRisk": conc_risk,
        "topHoldingSymbol": top_symbol,
        "topHoldingWeightPct": round(top_weight, 2),
        "insights": insights,
        "recommendations": recommendations,
    }
