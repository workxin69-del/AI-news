import os
from datetime import datetime, timezone
from typing import Any, Dict, List

from flask import Flask, jsonify, send_from_directory
from google.cloud import firestore

APP_DIR = os.path.abspath(os.path.dirname(__file__))
DEFAULT_PROJECT = os.getenv("GCP_PROJECT", "lab1-66305")
SOURCE_COLLECTION = os.getenv("FIRESTORE_DIGEST_COLLECTION", "daily_digests")
MAX_DAYS = int(os.getenv("DIGEST_DAYS_LIMIT", "5"))

app = Flask(__name__, static_folder=APP_DIR, static_url_path="")


def _get_firestore_client() -> firestore.Client:
    return firestore.Client(project=DEFAULT_PROJECT)


def _format_greeting(created_at: datetime) -> Dict[str, str]:
    if not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)
    local_dt = created_at.astimezone()
    weekday_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    month_names = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ]
    weekday = weekday_names[local_dt.weekday()]
    month = month_names[local_dt.month - 1]
    ordinal = f"{local_dt.day}{'th' if 10 <= local_dt.day % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(local_dt.day % 10, 'th')}"
    period = "Good Evening" if local_dt.hour >= 17 else ("Good Morning" if local_dt.hour < 12 else "Good Afternoon")
    return {
        "period": period,
        "name": os.getenv("DIGEST_GREETING_NAME", "Friend"),
        "fullDate": f"{weekday}, {month} {ordinal}",
    }


def _format_label(created_at: datetime) -> str:
    if not isinstance(created_at, datetime):
        return "Recent Digest"
    local_dt = created_at.astimezone()
    weekday_map = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    return local_dt.strftime(f"%B %d {weekday_map[local_dt.weekday()]}")


def _serialize_topics(topics: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    serialized = []
    for topic in topics or []:
        serialized.append(
            {
                "card_title": topic.get("card_title", ""),
                "card_summary": topic.get("card_summary", ""),
                "key_entities": topic.get("key_entities", []),
                "cover": topic.get("cover"),
                "audio_url": topic.get("audio_url"),
            }
        )
    return serialized


@app.route("/api/daily-digest")
def api_daily_digest():
    client = _get_firestore_client()
    query = (
        client.collection(SOURCE_COLLECTION)
        .order_by("createdAt", direction=firestore.Query.DESCENDING)
        .limit(MAX_DAYS)
    )
    documents = list(query.stream())

    payload = []
    for doc in documents:
        data = doc.to_dict() or {}
        created_at = data.get("createdAt")
        if hasattr(created_at, "to_datetime"):
            created_at = created_at.to_datetime()
        greeting = data.get("greeting") or _format_greeting(created_at)
        payload.append(
            {
                "id": doc.id,
                "label": data.get("label") or _format_label(created_at),
                "greeting": greeting,
                "topics": _serialize_topics(data.get("topics")),
            }
        )

    return jsonify(payload)


@app.route("/")
def index():
    return send_from_directory(APP_DIR, "index.html")


@app.route("/<path:path>")
def asset(path: str):
    return send_from_directory(APP_DIR, path)


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
