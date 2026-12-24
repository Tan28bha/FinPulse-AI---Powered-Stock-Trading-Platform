import math
from typing import Any, Dict, List, Optional

from storage import RiskStorage


FEATURE_COLUMNS = [
    "order_value",
    "order_quantity",
    "buy_sell_ratio",
    "side_flip_rate",
    "tx_count_1m",
    "tx_count_5m",
    "tx_count_1h",
    "tx_count_24h",
    "avg_historical_order_value",
    "value_deviation_ratio",
    "value_zscore",
    "price_deviation_pct",
    "volume_anomaly_ratio",
]


def extract_features(
    storage: RiskStorage,
    user_id: str,
    symbol: str,
    order_type: str,
    quantity: int,
    price: float,
    event_ts: float,
    reference_price: Optional[float] = None,
    avg_market_volume: Optional[float] = None,
) -> Dict[str, Any]:
    """Extract behavioral, frequency, historical deviation, price, and volume features."""
    order_value = round(float(price) * int(quantity), 4)
    side = order_type.upper()

    history_24h = storage.get_user_history(user_id, event_ts - 86400.0)
    symbol_history_24h = storage.get_symbol_recent_history(symbol, event_ts - 86400.0)

    tx_1m = sum(1 for h in history_24h if h["event_timestamp"] >= event_ts - 60.0)
    tx_5m = sum(1 for h in history_24h if h["event_timestamp"] >= event_ts - 300.0)
    tx_1h = sum(1 for h in history_24h if h["event_timestamp"] >= event_ts - 3600.0)
    tx_24h = len(history_24h)

    # Buy/sell frequency & side-flip cadence (wash-trading style oscillation)
    buy_count = sum(1 for h in history_24h if h["order_type"] == "BUY") + (1 if side == "BUY" else 0)
    sell_count = sum(1 for h in history_24h if h["order_type"] == "SELL") + (1 if side == "SELL" else 0)
    total_sides = max(1, buy_count + sell_count)
    buy_sell_ratio = round(buy_count / total_sides, 4)

    recent_10 = [side] + [h["order_type"] for h in history_24h[:9]]
    flips = sum(1 for i in range(len(recent_10) - 1) if recent_10[i] != recent_10[i + 1])
    side_flip_rate = round(flips / max(1, len(recent_10) - 1), 4) if len(recent_10) > 1 else 0.0

    # Average historical order value & deviation from historical behaviour
    hist_values: List[float] = [float(h["order_value"]) for h in history_24h]
    if hist_values:
        avg_hist_val = sum(hist_values) / len(hist_values)
        variance = sum((v - avg_hist_val) ** 2 for v in hist_values) / len(hist_values)
        std_val = math.sqrt(variance)
        value_deviation_ratio = order_value / max(avg_hist_val, 1.0)
        value_zscore = (order_value - avg_hist_val) / max(std_val, avg_hist_val * 0.25, 1.0)
    else:
        # Cold-start baseline ($2,500 typical retail ticket)
        avg_hist_val = 2500.0
        value_deviation_ratio = order_value / avg_hist_val
        value_zscore = (order_value - avg_hist_val) / 1500.0

    # Price deviation relative to reference/market price or recent symbol trades
    symbol_prices = [float(h["price"]) for h in symbol_history_24h]
    baseline_price = reference_price
    if baseline_price is None or baseline_price <= 0:
        baseline_price = (sum(symbol_prices) / len(symbol_prices)) if symbol_prices else price
    price_deviation_pct = abs(price - baseline_price) / max(baseline_price, 0.01) * 100.0

    # Trading volume anomaly relative to user's historical quantities & symbol baseline
    hist_qtys = [float(h["quantity"]) for h in history_24h]
    symbol_qtys = [float(h["quantity"]) for h in symbol_history_24h]
    baseline_qty_candidates = []
    if hist_qtys:
        baseline_qty_candidates.append(sum(hist_qtys) / len(hist_qtys))
    if symbol_qtys:
        baseline_qty_candidates.append(sum(symbol_qtys) / len(symbol_qtys))
    if avg_market_volume and avg_market_volume > 0:
        baseline_qty_candidates.append(avg_market_volume)
    baseline_qty = max(baseline_qty_candidates) if baseline_qty_candidates else 15.0
    volume_anomaly_ratio = quantity / max(baseline_qty, 1.0)

    return {
        "order_value": round(order_value, 2),
        "order_quantity": int(quantity),
        "buy_count_24h": buy_count,
        "sell_count_24h": sell_count,
        "buy_sell_ratio": round(buy_sell_ratio, 4),
        "side_flip_rate": round(side_flip_rate, 4),
        "tx_count_1m": tx_1m,
        "tx_count_5m": tx_5m,
        "tx_count_1h": tx_1h,
        "tx_count_24h": tx_24h,
        "avg_historical_order_value": round(avg_hist_val, 2),
        "value_deviation_ratio": round(value_deviation_ratio, 3),
        "value_zscore": round(value_zscore, 3),
        "price_deviation_pct": round(price_deviation_pct, 3),
        "volume_anomaly_ratio": round(volume_anomaly_ratio, 3),
        "has_user_history": len(history_24h) > 0,
    }
