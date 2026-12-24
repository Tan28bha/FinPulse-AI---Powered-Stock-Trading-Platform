from typing import Any, Dict, List, Tuple

from config import Settings


def evaluate_rules(features: Dict[str, Any], cfg: Settings) -> Tuple[float, List[str], List[str]]:
    """Deterministic, explainable risk rules.
    Returns (rule_score in [0.0, 1.0], flags, reasons).
    """
    score = 0.0
    flags: List[str] = []
    reasons: List[str] = []

    order_value = float(features["order_value"])
    quantity = int(features["order_quantity"])
    tx_1m = int(features["tx_count_1m"])
    tx_5m = int(features["tx_count_5m"])
    tx_1h = int(features["tx_count_1h"])
    val_ratio = float(features["value_deviation_ratio"])
    price_dev_pct = float(features["price_deviation_pct"])
    vol_ratio = float(features["volume_anomaly_ratio"])
    flip_rate = float(features["side_flip_rate"])
    has_history = bool(features.get("has_user_history", False))

    # 1. Absolute order value rules
    if order_value >= cfg.extreme_order_value:
        score += 0.45
        flags.append("UNUSUAL_ORDER_VALUE")
        reasons.append(
            f"Order value ${order_value:,.2f} exceeds extreme threshold (${cfg.extreme_order_value:,.2f})."
        )
    elif order_value >= cfg.max_normal_order_value:
        score += 0.25
        flags.append("UNUSUAL_ORDER_VALUE")
        reasons.append(
            f"Order value ${order_value:,.2f} exceeds normal single-order limit (${cfg.max_normal_order_value:,.2f})."
        )

    # 2. Historical order value deviation
    if has_history and val_ratio >= cfg.value_deviation_ratio_threshold:
        score += min(0.35, 0.15 + (val_ratio - cfg.value_deviation_ratio_threshold) * 0.06)
        if "UNUSUAL_ORDER_VALUE" not in flags:
            flags.append("UNUSUAL_ORDER_VALUE")
        flags.append("HISTORICAL_BEHAVIOR_DEVIATION")
        reasons.append(
            f"Order value is {val_ratio:.2f}x the user's historical average (${features['avg_historical_order_value']:,.2f})."
        )

    # 3. Trading frequency across windows (1m, 5m, 1h)
    if tx_1m >= cfg.freq_1m_threshold or tx_5m >= cfg.freq_5m_threshold or tx_1h >= cfg.freq_1h_threshold:
        score += 0.35
        flags.append("HIGH_TRADING_FREQUENCY")
        reasons.append(
            f"Elevated order velocity detected ({tx_1m} in 1m, {tx_5m} in 5m, {tx_1h} in 1h)."
        )

    # 4. Rapid BUY/SELL oscillation (potential wash trading / layering pattern)
    if flip_rate >= 0.70 and tx_5m >= 4:
        score += 0.22
        flags.append("RAPID_BUY_SELL_FLIPPING")
        reasons.append(
            f"Frequent alternating BUY/SELL reversals ({flip_rate * 100:.0f}% flip rate over recent orders)."
        )

    # 5. Price deviation anomaly
    if price_dev_pct >= cfg.price_deviation_pct_threshold:
        score += min(0.30, 0.15 + (price_dev_pct - cfg.price_deviation_pct_threshold) * 0.02)
        flags.append("PRICE_DEVIATION_ANOMALY")
        reasons.append(
            f"Execution price deviates by {price_dev_pct:.2f}% from reference baseline."
        )

    # 6. Trading volume / quantity anomaly
    if quantity >= cfg.extreme_quantity or vol_ratio >= cfg.volume_anomaly_ratio_threshold:
        score += 0.28
        flags.append("VOLUME_ANOMALY")
        reasons.append(
            f"Order quantity ({quantity} shares, {vol_ratio:.2f}x baseline) indicates an abnormal volume spike."
        )
    elif quantity >= cfg.max_normal_quantity:
        score += 0.14
        flags.append("LARGE_ORDER_QUANTITY")
        reasons.append(f"Order quantity ({quantity} shares) exceeds standard lot size ({cfg.max_normal_quantity}).")

    if not flags:
        reasons.append("Transaction aligns with historical order size, cadence, and market pricing.")

    return round(min(1.0, score), 4), flags, reasons
