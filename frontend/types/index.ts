export interface Card {
  id: number;
  column_id: number;
  title: string;
  details: string;
  priority: "low" | "medium" | "high";
  color: "yellow" | "blue" | "purple" | null;
  position: number;
}

export interface Column {
  id: number;
  title: string;
  position: number;
  cards: Card[];
}
