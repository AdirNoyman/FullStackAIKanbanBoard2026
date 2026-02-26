import { getToken } from "./auth";
import { Column, Card } from "@/types";

function authHeaders(): HeadersInit {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...options, headers: authHeaders() });
  if (!res.ok) {
    console.error(`API error ${res.status} on ${url}`);
    throw new Error(`API ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  getBoard(): Promise<Column[]> {
    return request("/api/board");
  },

  renameColumn(id: number, title: string): Promise<{ id: number; title: string }> {
    return request(`/api/columns/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    });
  },

  createCard(data: { column_id: number; title: string; details?: string; priority?: string; color?: string | null }): Promise<Card> {
    return request("/api/cards", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateCard(id: number, data: Partial<{ title: string; details: string; priority: string; color: string | null; column_id: number; position: number }>): Promise<Card> {
    return request(`/api/cards/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  deleteCard(id: number): Promise<void> {
    return request(`/api/cards/${id}`, { method: "DELETE" });
  },

  reorderCard(card_id: number, new_column_id: number, new_position: number): Promise<{ ok: boolean }> {
    return request("/api/cards/reorder", {
      method: "POST",
      body: JSON.stringify({ card_id, new_column_id, new_position }),
    });
  },

  aiChat(message: string, history: { role: string; content: string }[]): Promise<AIChatResponse> {
    return request("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({ message, history }),
    });
  },
};

export interface AIChatResponse {
  response: string;
  action: {
    operation: "create_card" | "move_card" | "edit_card" | null;
    card_id?: number;
    column_id?: number;
    title?: string;
    details?: string;
    priority?: string;
    color?: string | null;
  } | null;
  changed_card_ids: number[];
}
