from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, Literal

from database import get_db
from models import User, Column, Card
from auth import get_current_user
from seed import seed_board

router = APIRouter()


# ---- Pydantic schemas ----

class CardOut(BaseModel):
    id: int
    column_id: int
    title: str
    details: str
    priority: str
    color: Optional[str]
    position: int

    model_config = {"from_attributes": True}


class ColumnOut(BaseModel):
    id: int
    title: str
    position: int
    cards: list[CardOut]

    model_config = {"from_attributes": True}


class ColumnRename(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class CardCreate(BaseModel):
    column_id: int
    title: str = Field(min_length=1, max_length=500)
    details: str = Field(default="", max_length=5000)
    priority: Literal["low", "medium", "high"] = "medium"
    color: Optional[Literal["yellow", "blue", "purple"]] = None


class CardUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=500)
    details: Optional[str] = Field(default=None, max_length=5000)
    priority: Optional[Literal["low", "medium", "high"]] = None
    color: Optional[Literal["yellow", "blue", "purple"]] = None
    column_id: Optional[int] = None
    position: Optional[int] = None


class CardReorder(BaseModel):
    card_id: int
    new_column_id: int
    new_position: int


# ---- Helper ----

def get_or_create_user(username: str, db: Session) -> User:
    user = db.query(User).filter(User.username == username).first()
    if not user:
        user = User(username=username)
        db.add(user)
        db.flush()
        seed_board(db, user.id)
    return user


# ---- Routes ----

@router.get("/api/board", response_model=list[ColumnOut])
def get_board(username: str = Depends(get_current_user), db: Session = Depends(get_db)):
    user = get_or_create_user(username, db)
    cols = (
        db.query(Column)
        .filter(Column.user_id == user.id)
        .order_by(Column.position)
        .all()
    )
    for col in cols:
        col.cards.sort(key=lambda c: c.position)
    return cols


@router.patch("/api/columns/{column_id}")
def rename_column(
    column_id: int,
    body: ColumnRename,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    col = db.query(Column).filter(Column.id == column_id, Column.user_id == user.id).first()
    if not col:
        raise HTTPException(status_code=404, detail="Column not found")
    col.title = body.title.strip()
    db.commit()
    return {"id": col.id, "title": col.title}


@router.post("/api/cards", response_model=CardOut, status_code=201)
def create_card(
    body: CardCreate,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    col = db.query(Column).filter(Column.id == body.column_id, Column.user_id == user.id).first()
    if not col:
        raise HTTPException(status_code=404, detail="Column not found")
    max_pos = max((c.position for c in col.cards), default=-1) + 1
    card = Card(
        column_id=body.column_id,
        user_id=user.id,
        title=body.title,
        details=body.details,
        priority=body.priority,
        color=body.color,
        position=max_pos,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return card


@router.patch("/api/cards/{card_id}", response_model=CardOut)
def update_card(
    card_id: int,
    body: CardUpdate,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    card = db.query(Card).filter(Card.id == card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    if body.title is not None:
        card.title = body.title
    if body.details is not None:
        card.details = body.details
    if body.priority is not None:
        card.priority = body.priority
    if body.color is not None:
        card.color = body.color
    if body.column_id is not None:
        col = db.query(Column).filter(Column.id == body.column_id, Column.user_id == user.id).first()
        if not col:
            raise HTTPException(status_code=404, detail="Column not found")
        card.column_id = body.column_id
    if body.position is not None:
        card.position = body.position
    db.commit()
    db.refresh(card)
    return card


@router.delete("/api/cards/{card_id}", status_code=204)
def delete_card(
    card_id: int,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    card = db.query(Card).filter(Card.id == card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    db.delete(card)
    db.commit()


@router.post("/api/cards/reorder")
def reorder_cards(
    body: CardReorder,
    username: str = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = get_or_create_user(username, db)
    card = db.query(Card).filter(Card.id == body.card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    new_col = db.query(Column).filter(Column.id == body.new_column_id, Column.user_id == user.id).first()
    if not new_col:
        raise HTTPException(status_code=404, detail="Column not found")

    # Remove card from old column cards and reindex
    old_col_cards = (
        db.query(Card)
        .filter(Card.column_id == card.column_id, Card.user_id == user.id, Card.id != card.id)
        .order_by(Card.position)
        .all()
    )
    for i, c in enumerate(old_col_cards):
        c.position = i

    # Insert into new column at new position
    card.column_id = body.new_column_id
    new_col_cards = (
        db.query(Card)
        .filter(Card.column_id == body.new_column_id, Card.user_id == user.id, Card.id != card.id)
        .order_by(Card.position)
        .all()
    )
    new_col_cards.insert(body.new_position, card)
    for i, c in enumerate(new_col_cards):
        c.position = i

    db.commit()
    return {"ok": True}
