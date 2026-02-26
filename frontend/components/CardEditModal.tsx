"use client";

import { useState, useEffect, useRef } from "react";
import { Card } from "@/types";

const PRIORITIES = [
  { value: "high", label: "High", dotColor: "#e05555" },
  { value: "medium", label: "Medium", dotColor: "#ecad0a" },
  { value: "low", label: "Low", dotColor: "#4caf50" },
] as const;

const COLORS = [
  { value: null, label: "None" },
  { value: "yellow", label: "Yellow", hex: "#ecad0a" },
  { value: "blue", label: "Blue", hex: "#209dd7" },
  { value: "purple", label: "Purple", hex: "#753991" },
] as const;

interface Props {
  card: Card;
  onSave: (card: Card) => void;
  onClose: () => void;
}

export default function CardEditModal({ card, onSave, onClose }: Props) {
  const [title, setTitle] = useState(card.title);
  const [details, setDetails] = useState(card.details);
  const [priority, setPriority] = useState(card.priority);
  const [color, setColor] = useState(card.color);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleSave = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onSave({ ...card, title: trimmed, details: details.trim(), priority, color });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">Edit Card</h2>

        <div className="modal-field">
          <label className="modal-label">Title</label>
          <input
            ref={titleRef}
            className="modal-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
          />
        </div>

        <div className="modal-field">
          <label className="modal-label">Details</label>
          <textarea
            className="modal-textarea"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>

        <div className="modal-field">
          <label className="modal-label">Priority</label>
          <div className="priority-options">
            {PRIORITIES.map((p) => (
              <button
                key={p.value}
                type="button"
                className={`priority-option${priority === p.value ? " selected" : ""}`}
                onClick={() => setPriority(p.value)}
              >
                <span className="priority-dot" style={{ background: p.dotColor }} />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="modal-field">
          <label className="modal-label">Color</label>
          <div className="color-options">
            {COLORS.map((c) => (
              <button
                key={String(c.value)}
                type="button"
                className={`color-option${color === c.value ? " selected" : ""}`}
                onClick={() => setColor(c.value)}
              >
                {c.value && <span className="color-swatch" style={{ background: c.hex }} />}
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-cancel" onClick={onClose}>Cancel</button>
          <button className="btn-add" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  );
}
