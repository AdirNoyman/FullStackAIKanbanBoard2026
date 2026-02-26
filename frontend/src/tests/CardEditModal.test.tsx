import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import CardEditModal from "../../components/CardEditModal";
import { Card } from "../../types";

const mockCard: Card = {
  id: 1,
  column_id: 1,
  title: "Test Card",
  details: "Some details",
  priority: "medium",
  color: null,
  position: 0,
};

describe("CardEditModal", () => {
  it("renders with card data", () => {
    render(<CardEditModal card={mockCard} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByDisplayValue("Test Card")).toBeTruthy();
    expect(screen.getByDisplayValue("Some details")).toBeTruthy();
  });

  it("calls onClose when Cancel is clicked", () => {
    const onClose = vi.fn();
    render(<CardEditModal card={mockCard} onSave={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("calls onSave with updated data when Save is clicked", () => {
    const onSave = vi.fn();
    render(<CardEditModal card={mockCard} onSave={onSave} onClose={vi.fn()} />);
    const input = screen.getByDisplayValue("Test Card");
    fireEvent.change(input, { target: { value: "Updated Title" } });
    fireEvent.click(screen.getByText("Save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Updated Title" })
    );
  });

  it("calls onClose when Escape is pressed", () => {
    const onClose = vi.fn();
    render(<CardEditModal card={mockCard} onSave={vi.fn()} onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
