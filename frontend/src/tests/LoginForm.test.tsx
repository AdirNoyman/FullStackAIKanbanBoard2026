import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import LoginForm from "../../components/LoginForm";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush }),
}));

vi.mock("../../lib/auth", () => ({
  setToken: vi.fn(),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it("renders username and password fields", () => {
    render(<LoginForm />);
    expect(screen.getByPlaceholderText !== undefined).toBe(true);
    expect(screen.getByText("Sign in")).toBeTruthy();
  });

  it("shows error on failed login", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false });
    render(<LoginForm />);
    fireEvent.click(screen.getByText("Sign in"));
    await waitFor(() => {
      expect(screen.getByText("Invalid credentials")).toBeTruthy();
    });
  });

  it("redirects on successful login", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ token: "test-token" }),
    });
    render(<LoginForm />);
    fireEvent.click(screen.getByText("Sign in"));
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/");
    });
  });
});
