# Database Schema

SQLite database stored at `data/kanban.db` (mounted as a Docker volume).

## Tables

### users
Stores user accounts. For the MVP, only one user is created ("user").

| Column   | Type    | Notes                |
|----------|---------|----------------------|
| id       | INTEGER | Primary key          |
| username | TEXT    | Unique, not null     |

### columns
The 5 Kanban columns, scoped per user so the schema supports future multi-user.

| Column   | Type    | Notes                      |
|----------|---------|----------------------------|
| id       | INTEGER | Primary key                |
| user_id  | INTEGER | FK → users.id              |
| title    | TEXT    | Column name, not null      |
| position | INTEGER | Display order, not null    |

### cards
Individual task cards.

| Column    | Type    | Notes                                           |
|-----------|---------|-------------------------------------------------|
| id        | INTEGER | Primary key                                     |
| column_id | INTEGER | FK → columns.id                                 |
| user_id   | INTEGER | FK → users.id (for fast user-scoped queries)    |
| title     | TEXT    | Card title, not null                            |
| details   | TEXT    | Body text, default ''                           |
| priority  | TEXT    | 'low', 'medium', or 'high', default 'medium'    |
| color     | TEXT    | 'yellow', 'blue', 'purple', or NULL             |
| position  | INTEGER | Sort order within column, not null              |

## Design Notes

- `user_id` on cards is denormalized for convenience (can be derived from column), but simplifies auth checks.
- `position` is an integer; reordering updates affected positions.
- On first login, if the user record does not exist, it is created and the board is seeded with demo data.
- Column titles persist to the DB; renaming is done via `PATCH /api/columns/{id}`.
