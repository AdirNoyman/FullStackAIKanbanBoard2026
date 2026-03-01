"use client";

import { useState, useCallback, useEffect } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { Column as ColumnType, Card as CardType } from "@/types";
import { api } from "@/lib/api";
import Column from "./Column";
import CardEditModal from "./CardEditModal";

interface Props {
  onLogout: () => void;
  highlightedCardIds: Set<number>;
  onOpenAI: () => void;
}

export default function Board({ onLogout, highlightedCardIds, onOpenAI }: Props) {
  const [columns, setColumns] = useState<ColumnType[]>([]);
  const [activeCard, setActiveCard] = useState<CardType | null>(null);
  const [editingCard, setEditingCard] = useState<CardType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    api.getBoard()
      .then(setColumns)
      .catch(() => setError("Failed to load board. Please refresh."))
      .finally(() => setLoading(false));
  }, [retryKey]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const findCardColumn = useCallback(
    (cardId: number) => columns.find((col) => col.cards.some((c) => c.id === cardId)),
    [columns]
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const col = findCardColumn(active.id as number);
    const card = col?.cards.find((c) => c.id === active.id);
    setActiveCard(card ?? null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = active.id as number;
    const overId = over.id as number;
    if (activeId === overId) return;

    const sourceCol = findCardColumn(activeId);
    if (!sourceCol) return;
    const targetCol = columns.find((c) => c.id === overId) ?? findCardColumn(overId);
    if (!targetCol || sourceCol.id === targetCol.id) return;

    setColumns((cols) => {
      const card = sourceCol.cards.find((c) => c.id === activeId)!;
      const overCardIndex = targetCol.cards.findIndex((c) => c.id === overId);
      return cols.map((col) => {
        if (col.id === sourceCol.id) return { ...col, cards: col.cards.filter((c) => c.id !== activeId) };
        if (col.id === targetCol.id) {
          const newCards = [...col.cards];
          const insertAt = overCardIndex === -1 ? newCards.length : overCardIndex;
          newCards.splice(insertAt, 0, card);
          return { ...col, cards: newCards };
        }
        return col;
      });
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCard(null);
    if (!over) return;
    const activeId = active.id as number;
    const overId = over.id as number;
    if (activeId === overId) return;

    const col = findCardColumn(activeId);
    if (!col) return;

    const overInSameCol = col.cards.some((c) => c.id === overId);
    if (overInSameCol) {
      setColumns((cols) =>
        cols.map((c) => {
          if (c.id !== col.id) return c;
          const oldIdx = c.cards.findIndex((card) => card.id === activeId);
          const newIdx = c.cards.findIndex((card) => card.id === overId);
          return { ...c, cards: arrayMove(c.cards, oldIdx, newIdx) };
        })
      );
      const newCol = columns.find((c) => c.id === col.id)!;
      const oldIdx = newCol.cards.findIndex((c) => c.id === activeId);
      const newIdx = newCol.cards.findIndex((c) => c.id === overId);
      const reordered = arrayMove(newCol.cards, oldIdx, newIdx);
      api.reorderCard(activeId, col.id, newIdx).catch(console.error);
      return;
    }

    // Cross-column: find where the card landed
    const targetCol = columns.find((c) => c.id === overId) ?? findCardColumn(overId);
    if (!targetCol) return;
    const newPosition = targetCol.cards.findIndex((c) => c.id === activeId);
    api.reorderCard(activeId, targetCol.id, Math.max(0, newPosition)).catch(console.error);
  };

  const handleRenameColumn = (id: number, title: string) => {
    setColumns((cols) => cols.map((col) => (col.id === id ? { ...col, title } : col)));
    api.renameColumn(id, title).catch(console.error);
  };

  const handleAddCard = async (columnId: number, title: string, details: string) => {
    try {
      const card = await api.createCard({ column_id: columnId, title, details });
      setColumns((cols) =>
        cols.map((col) => (col.id === columnId ? { ...col, cards: [...col.cards, card] } : col))
      );
    } catch {
      console.error("Failed to add card");
    }
  };

  const handleDeleteCard = async (columnId: number, cardId: number) => {
    setColumns((cols) =>
      cols.map((col) =>
        col.id === columnId ? { ...col, cards: col.cards.filter((c) => c.id !== cardId) } : col
      )
    );
    api.deleteCard(cardId).catch(console.error);
  };

  const handleSaveCard = async (updated: CardType) => {
    try {
      const saved = await api.updateCard(updated.id, {
        title: updated.title,
        details: updated.details,
        priority: updated.priority,
        color: updated.color,
      });
      setColumns((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) => (c.id === saved.id ? saved : c)),
        }))
      );
    } catch {
      console.error("Failed to save card");
    }
    setEditingCard(null);
  };

  const totalCards = columns.reduce((sum, col) => sum + col.cards.length, 0);

  if (loading) {
    return (
      <div className="board-container" style={{ alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "var(--text-muted)" }}>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="board-error">
        <p>{error}</p>
        <button onClick={() => { setError(null); setRetryKey((k) => k + 1); }}>Retry</button>
      </div>
    );
  }

  return (
    <div className="board-container">
      <header className="board-header">
        <div className="board-header-actions">
          <div>
            <h1 className="board-title">
              Project <span>Board</span>
            </h1>
            <p className="board-subtitle">
              {totalCards} tasks across {columns.length} columns &mdash; double-click a column name to rename
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <button className="logout-btn" onClick={onOpenAI}>
              PM Assistant
            </button>
            <button className="logout-btn" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="columns-area">
          {columns.map((col, i) => (
            <Column
              key={col.id}
              column={col}
              index={i}
              onRenameColumn={handleRenameColumn}
              onAddCard={handleAddCard}
              onDeleteCard={handleDeleteCard}
              onCardClick={setEditingCard}
              highlightedCardIds={highlightedCardIds}
            />
          ))}
        </div>

        <DragOverlay>
          {activeCard && (
            <div className="card card-dragging-clone">
              <h4 className="card-title">{activeCard.title}</h4>
              {activeCard.details && <p className="card-details">{activeCard.details}</p>}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {editingCard && (
        <CardEditModal
          card={editingCard}
          onSave={handleSaveCard}
          onClose={() => setEditingCard(null)}
        />
      )}
    </div>
  );
}
