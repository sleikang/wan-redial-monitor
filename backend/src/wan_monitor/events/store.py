from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


class EventStore:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def append(self, event: dict[str, Any]) -> dict[str, Any]:
        payload = dict(event)
        payload.setdefault("timestamp", datetime.now(timezone.utc).isoformat(timespec="milliseconds"))

        with sqlite3.connect(self.db_path) as connection:
            cursor = connection.execute(
                "INSERT INTO events (payload) VALUES (?)",
                (json.dumps(payload, ensure_ascii=False, separators=(",", ":")),),
            )
            connection.commit()
            payload["event_id"] = int(cursor.lastrowid)

        return payload

    def recent(self, limit: int) -> list[dict[str, Any]]:
        with sqlite3.connect(self.db_path) as connection:
            rows = connection.execute(
                """
                SELECT id, payload
                FROM events
                ORDER BY id DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        events: list[dict[str, Any]] = []
        for row_id, payload_json in reversed(rows):
            payload = json.loads(payload_json)
            payload["event_id"] = int(row_id)
            events.append(payload)
        return events

    def trim_to_limit(self, limit: int) -> None:
        with sqlite3.connect(self.db_path) as connection:
            connection.execute(
                """
                DELETE FROM events
                WHERE id NOT IN (
                    SELECT id
                    FROM events
                    ORDER BY id DESC
                    LIMIT ?
                )
                """,
                (limit,),
            )
            connection.commit()

    def _initialize(self) -> None:
        with sqlite3.connect(self.db_path) as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    payload TEXT NOT NULL
                )
                """
            )
            connection.commit()
