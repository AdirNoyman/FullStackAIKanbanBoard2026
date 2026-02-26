import os
import json
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from openai import OpenAI
from sqlalchemy.orm import Session

from database import get_db
from auth import get_current_user
from routes import get_or_create_user, CardOut, ColumnOut
from models import Column, Card

router = APIRouter()

SYSTEM_PROMPT = """You are a project management assistant for a Kanban board.
You help users organize their tasks. You can create cards, move cards between columns, and edit card details.
The board state is provided as JSON before each message.
Always respond helpfully and concisely. When taking board actions, briefly explain what you did.

You must respond with a JSON object matching this schema:
{
  "response": "string (message to user)",
  "action": {
    "operation": "create_card" | "move_card" | "edit_card" | null,
    "card_id": number or null,
    "column_id": number or null,
    "title": string or null,
    "details": string or null,
    "priority": "low" | "medium" | "high" | null,
    "color": "yellow" | "blue" | "purple" | null
  } or null
}

Rules:
- If no board action is needed, set action to null.
- For create_card: provide column_id and title (details, priority, color are optional).
- For move_card: provide card_id and column_id (the target column).
- For edit_card: provide card_id and any fields to update (title, details, priority, color).
- card_id and column_id must be integer IDs from the board JSON provided."""


MODEL = "gpt-4o-mini"


def get_client() -> OpenAI:
    return OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))


def board_to_json(db: Session, user_id: int) -> str:
    cols = (
        db.query(Column)
        .filter(Column.user_id == user_id)
        .order_by(Column.position)
        .all()
    )
    board = []
    for col in cols:
        cards = sorted(col.cards, key=lambda c: c.position)
        board.append({
            "id": col.id,
            "title": col.title,
            "cards": [
                {
                    "id": c.id,
                    "title": c.title,
                    "details": c.details,
                    "priority": c.priority,
                    "color": c.color,
                    "position": c.position,
                }
                for c in cards
            ],
        })
    return json.dumps(board, indent=2)


def execute_action(action: dict, db: Session, user_id: int) -> list[int]:
    """Execute a board action and return changed card IDs."""
    if not action:
        return []
    op = action.get("operation")
    changed_ids = []

    if op == "create_card":
        col_id = action.get("column_id")
        title = action.get("title", "New Card")
        if col_id:
            col = db.query(Column).filter(Column.id == col_id, Column.user_id == user_id).first()
            if col:
                max_pos = max((c.position for c in col.cards), default=-1) + 1
                card = Card(
                    column_id=col_id,
                    user_id=user_id,
                    title=title,
                    details=action.get("details") or "",
                    priority=action.get("priority") or "medium",
                    color=action.get("color"),
                    position=max_pos,
                )
                db.add(card)
                db.flush()
                changed_ids.append(card.id)

    elif op == "move_card":
        card_id = action.get("card_id")
        col_id = action.get("column_id")
        if card_id and col_id:
            card = db.query(Card).filter(Card.id == card_id, Card.user_id == user_id).first()
            col = db.query(Column).filter(Column.id == col_id, Column.user_id == user_id).first()
            if card and col:
                card.column_id = col_id
                max_pos = max((c.position for c in col.cards if c.id != card_id), default=-1) + 1
                card.position = max_pos
                changed_ids.append(card_id)

    elif op == "edit_card":
        card_id = action.get("card_id")
        if card_id:
            card = db.query(Card).filter(Card.id == card_id, Card.user_id == user_id).first()
            if card:
                if action.get("title") is not None:
                    card.title = action["title"]
                if action.get("details") is not None:
                    card.details = action["details"]
                if action.get("priority") is not None:
                    card.priority = action["priority"]
                if "color" in action:
                    card.color = action["color"]
                changed_ids.append(card_id)

    db.commit()
    return changed_ids


# ---- Routes ----

class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []


@router.post("/api/ai/test")
def ai_test(username: str = Depends(get_current_user)):
    client = get_client()
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "user", "content": "What is 2+2? Answer with just the number."}],
        max_tokens=10,
    )
    return {"response": resp.choices[0].message.content.strip()}


@router.post("/api/ai/chat")
def ai_chat(
    req: ChatRequest,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    board_json = board_to_json(db, user.id)

    system_message = f"{SYSTEM_PROMPT}\n\nCurrent board state:\n{board_json}"

    messages = [{"role": "system", "content": system_message}]
    for msg in req.history:
        messages.append({"role": msg.role, "content": msg.content})
    messages.append({"role": "user", "content": req.message})

    client = get_client()
    resp = client.chat.completions.create(
        model=MODEL,
        messages=messages,
        response_format={"type": "json_object"},
        max_tokens=1000,
    )

    raw = resp.choices[0].message.content.strip()
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return {"response": raw, "action": None, "changed_card_ids": []}

    action = parsed.get("action")
    changed_ids = execute_action(action, db, user.id) if action and action.get("operation") else []

    return {
        "response": parsed.get("response", ""),
        "action": action,
        "changed_card_ids": changed_ids,
    }
