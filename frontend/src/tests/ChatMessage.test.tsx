import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ChatMessage from "../../components/ChatMessage";

describe("ChatMessage", () => {
  it("renders user message with user class", () => {
    const { container } = render(<ChatMessage role="user" content="Hello" />);
    const el = container.querySelector(".chat-message.user");
    expect(el).toBeTruthy();
    expect(el?.textContent).toBe("Hello");
  });

  it("renders assistant message with assistant class", () => {
    const { container } = render(<ChatMessage role="assistant" content="Hi there" />);
    const el = container.querySelector(".chat-message.assistant");
    expect(el).toBeTruthy();
    expect(el?.textContent).toBe("Hi there");
  });
});
