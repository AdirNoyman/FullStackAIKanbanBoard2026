"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card as CardType } from "@/types";

const COLOR_MAP: Record<string, string> = {
  yellow: "#ecad0a",
  blue: "#209dd7",
  purple: "#753991",
};

interface Props {
  card: CardType;
  onDelete: (id: number) => void;
  onClick: (card: CardType) => void;
  isHighlighted: boolean;
}

export default function Card({ card, onDelete, onClick, isHighlighted }: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const colorBar = card.color ? COLOR_MAP[card.color] : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`card${isDragging ? " dragging" : ""}${isHighlighted ? " highlighted" : ""}`}
      {...attributes}
      {...listeners}
      onClick={() => onClick(card)}
    >
      {colorBar && <div className="card-color-bar" style={{ background: colorBar }} />}
      <h4 className="card-title" style={{ paddingLeft: colorBar ? "0.5rem" : undefined }}>
        {card.title}
      </h4>
      {card.details && (
        <p className="card-details" style={{ paddingLeft: colorBar ? "0.5rem" : undefined }}>
          {card.details}
        </p>
      )}
      <div className="card-meta" style={{ paddingLeft: colorBar ? "0.5rem" : undefined }}>
        <span className={`priority-dot ${card.priority}`} title={`Priority: ${card.priority}`} />
      </div>
      <button
        className="card-delete"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(card.id);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label="Delete card"
        title="Delete card"
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor">
          <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      </button>
    </div>
  );
}
