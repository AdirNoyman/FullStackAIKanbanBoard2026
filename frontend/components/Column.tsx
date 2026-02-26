"use client";

import { useState, useRef, useEffect } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Column as ColumnType, Card as CardType } from "@/types";
import Card from "./Card";

const ACCENT_COLORS = ["#209dd7", "#753991", "#ecad0a", "#2abfb0", "#c45c8e"];

interface Props {
  column: ColumnType;
  index: number;
  onRenameColumn: (id: number, title: string) => void;
  onAddCard: (columnId: number, title: string, details: string) => void;
  onDeleteCard: (columnId: number, cardId: number) => void;
  onCardClick: (card: CardType) => void;
  highlightedCardIds: Set<number>;
}

export default function Column({
  column,
  index,
  onRenameColumn,
  onAddCard,
  onDeleteCard,
  onCardClick,
  highlightedCardIds,
}: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [titleValue, setTitleValue] = useState(column.title);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDetails, setNewDetails] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const newTitleRef = useRef<HTMLInputElement>(null);

  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  useEffect(() => {
    if (isEditing) titleRef.current?.select();
  }, [isEditing]);

  useEffect(() => {
    if (showAddForm) newTitleRef.current?.focus();
  }, [showAddForm]);

  useEffect(() => {
    setTitleValue(column.title);
  }, [column.title]);

  const handleTitleBlur = () => {
    setIsEditing(false);
    const trimmed = titleValue.trim();
    if (trimmed && trimmed !== column.title) {
      onRenameColumn(column.id, trimmed);
    } else {
      setTitleValue(column.title);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") titleRef.current?.blur();
    if (e.key === "Escape") {
      setTitleValue(column.title);
      setIsEditing(false);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddCard(column.id, trimmed, newDetails.trim());
    setNewTitle("");
    setNewDetails("");
    setShowAddForm(false);
  };

  const handleAddCancel = () => {
    setNewTitle("");
    setNewDetails("");
    setShowAddForm(false);
  };

  const accentColor = ACCENT_COLORS[index % ACCENT_COLORS.length];
  const cardIds = column.cards.map((c: CardType) => c.id);

  return (
    <div className={`column${isOver ? " drag-over" : ""}`}>
      <div className="column-accent" style={{ background: accentColor }} />

      <div className="column-header">
        <div className="column-title-wrap">
          <input
            ref={titleRef}
            className="column-title"
            value={titleValue}
            readOnly={!isEditing}
            onChange={(e) => setTitleValue(e.target.value)}
            onDoubleClick={() => setIsEditing(true)}
            onBlur={handleTitleBlur}
            onKeyDown={handleTitleKeyDown}
            title="Double-click to rename"
            style={{ color: isEditing ? "var(--text)" : accentColor }}
          />
        </div>
        <span className="column-count">{column.cards.length}</span>
      </div>

      <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
        <div className="cards-list" ref={setNodeRef}>
          <div className="cards-list-inner">
            {column.cards.map((card: CardType) => (
              <Card
                key={card.id}
                card={card}
                onDelete={(cardId) => onDeleteCard(column.id, cardId)}
                onClick={onCardClick}
                isHighlighted={highlightedCardIds.has(card.id)}
              />
            ))}
          </div>
        </div>
      </SortableContext>

      <div className="add-card-area">
        {showAddForm ? (
          <form className="add-card-form" onSubmit={handleAddSubmit}>
            <input
              ref={newTitleRef}
              type="text"
              placeholder="Card title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && handleAddCancel()}
            />
            <textarea
              placeholder="Details (optional)"
              value={newDetails}
              onChange={(e) => setNewDetails(e.target.value)}
              rows={2}
              onKeyDown={(e) => e.key === "Escape" && handleAddCancel()}
            />
            <div className="add-card-form-actions">
              <button type="submit" className="btn-add">Add card</button>
              <button type="button" className="btn-cancel" onClick={handleAddCancel}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className="add-card-btn" onClick={() => setShowAddForm(true)}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="6" y1="1" x2="6" y2="11" />
              <line x1="1" y1="6" x2="11" y2="6" />
            </svg>
            Add card
          </button>
        )}
      </div>
    </div>
  );
}
