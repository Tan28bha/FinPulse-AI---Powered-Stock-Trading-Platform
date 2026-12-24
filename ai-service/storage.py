import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional


class RiskStorage:
    """SQLite persistence for idempotent event tracking, user order history, and risk assessments."""

    def __init__(self, db_path: str):
        self.db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS processed_events (
                    event_id TEXT PRIMARY KEY,
                    order_id TEXT NOT NULL,
                    processed_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS order_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id TEXT UNIQUE NOT NULL,
                    user_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    order_type TEXT NOT NULL,
                    quantity INTEGER NOT NULL,
                    price REAL NOT NULL,
                    order_value REAL NOT NULL,
                    event_timestamp REAL NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_order_history_user_ts
                    ON order_history (user_id, event_timestamp DESC);

                CREATE TABLE IF NOT EXISTS risk_assessments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    event_id TEXT UNIQUE NOT NULL,
                    order_id TEXT UNIQUE NOT NULL,
                    user_id TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    order_type TEXT NOT NULL,
                    quantity INTEGER NOT NULL,
                    price REAL NOT NULL,
                    order_value REAL NOT NULL,
                    risk_score REAL NOT NULL,
                    rule_score REAL NOT NULL,
                    model_score REAL NOT NULL,
                    risk_level TEXT NOT NULL,
                    action TEXT NOT NULL,
                    flags_json TEXT NOT NULL,
                    reasons_json TEXT NOT NULL,
                    features_json TEXT NOT NULL,
                    source TEXT NOT NULL,
                    assessed_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_assessments_user_time
                    ON risk_assessments (user_id, assessed_at DESC);
                CREATE INDEX IF NOT EXISTS idx_assessments_level_time
                    ON risk_assessments (risk_level, assessed_at DESC);
                """
            )
            conn.commit()

    def get_assessment_by_event_or_order(
        self, event_id: Optional[str], order_id: Optional[str]
    ) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = None
            if event_id:
                row = conn.execute(
                    "SELECT * FROM risk_assessments WHERE event_id = ?", (event_id,)
                ).fetchone()
            if row is None and order_id:
                row = conn.execute(
                    "SELECT * FROM risk_assessments WHERE order_id = ?", (order_id,)
                ).fetchone()
            return self._deserialize_assessment(row) if row else None

    def get_user_history(self, user_id: str, since_ts: float) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT order_id, user_id, symbol, order_type, quantity, price, order_value, event_timestamp
                FROM order_history
                WHERE user_id = ? AND event_timestamp >= ?
                ORDER BY event_timestamp DESC
                """,
                (user_id, since_ts),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_symbol_recent_history(self, symbol: str, since_ts: float) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT order_id, user_id, symbol, order_type, quantity, price, order_value, event_timestamp
                FROM order_history
                WHERE symbol = ? AND event_timestamp >= ?
                ORDER BY event_timestamp DESC
                """,
                (symbol, since_ts),
            ).fetchall()
            return [dict(r) for r in rows]

    def save_assessment_and_history(self, assessment: Dict[str, Any], event_ts: float) -> bool:
        """Atomically persist processed event, order history, and risk assessment.
        Returns True if newly inserted, False if duplicate event/order already existed.
        """
        now_iso = assessment.get("assessedAt") or datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT 1 FROM processed_events WHERE event_id = ?",
                (assessment["eventId"],),
            ).fetchone()
            if existing:
                return False

            existing_order = conn.execute(
                "SELECT 1 FROM risk_assessments WHERE order_id = ?",
                (assessment["orderId"],),
            ).fetchone()
            if existing_order:
                return False

            conn.execute(
                "INSERT INTO processed_events (event_id, order_id, processed_at) VALUES (?, ?, ?)",
                (assessment["eventId"], assessment["orderId"], now_iso),
            )

            conn.execute(
                """
                INSERT OR IGNORE INTO order_history
                    (order_id, user_id, symbol, order_type, quantity, price, order_value, event_timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    assessment["orderId"],
                    assessment["userId"],
                    assessment["symbol"],
                    assessment["orderType"],
                    assessment["quantity"],
                    assessment["price"],
                    assessment["orderValue"],
                    event_ts,
                ),
            )

            conn.execute(
                """
                INSERT INTO risk_assessments (
                    event_id, order_id, user_id, symbol, order_type, quantity, price, order_value,
                    risk_score, rule_score, model_score, risk_level, action,
                    flags_json, reasons_json, features_json, source, assessed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    assessment["eventId"],
                    assessment["orderId"],
                    assessment["userId"],
                    assessment["symbol"],
                    assessment["orderType"],
                    assessment["quantity"],
                    assessment["price"],
                    assessment["orderValue"],
                    assessment["riskScore"],
                    assessment["ruleScore"],
                    assessment["modelScore"],
                    assessment["riskLevel"],
                    assessment["action"],
                    json.dumps(assessment["flags"]),
                    json.dumps(assessment["reasons"]),
                    json.dumps(assessment["features"]),
                    assessment["source"],
                    now_iso,
                ),
            )
            conn.commit()
            return True

    def list_assessments(
        self,
        user_id: Optional[str] = None,
        risk_level: Optional[str] = None,
        symbol: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        clauses = []
        params: List[Any] = []
        if user_id:
            clauses.append("user_id = ?")
            params.append(user_id)
        if risk_level:
            clauses.append("risk_level = ?")
            params.append(risk_level.upper())
        if symbol:
            clauses.append("symbol = ?")
            params.append(symbol.upper())

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"SELECT * FROM risk_assessments {where_sql} ORDER BY id DESC LIMIT ?"
        params.append(max(1, min(limit, 500)))

        with self._lock, self._connect() as conn:
            rows = conn.execute(sql, tuple(params)).fetchall()
            return [self._deserialize_assessment(r) for r in rows]

    def get_training_feature_rows(self, limit: int = 2000) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT features_json FROM risk_assessments ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [json.loads(r["features_json"]) for r in rows]

    @staticmethod
    def _deserialize_assessment(row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "eventId": row["event_id"],
            "orderId": row["order_id"],
            "userId": row["user_id"],
            "symbol": row["symbol"],
            "orderType": row["order_type"],
            "quantity": row["quantity"],
            "price": row["price"],
            "orderValue": row["order_value"],
            "riskScore": row["risk_score"],
            "ruleScore": row["rule_score"],
            "modelScore": row["model_score"],
            "riskLevel": row["risk_level"],
            "action": row["action"],
            "flags": json.loads(row["flags_json"]),
            "reasons": json.loads(row["reasons_json"]),
            "features": json.loads(row["features_json"]),
            "source": row["source"],
            "assessedAt": row["assessed_at"],
        }
