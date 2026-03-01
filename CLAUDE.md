# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Backend
```bash
# Run all backend tests
cd backend && .venv/bin/python -m pytest tests/ -v

# Run a single test file
cd backend && .venv/bin/python -m pytest tests/test_routes.py -v

# Run a single test by name
cd backend && .venv/bin/python -m pytest tests/test_routes.py::test_function_name -v

# Start backend dev server
cd backend && .venv/bin/uvicorn main:app --reload --port 8000

# Install Python dependencies (use uv, not pip)
cd backend && uv pip install -r requirements.txt
```

### Frontend
```bash
# Run all frontend tests (once)
cd frontend && npm test

# Run tests in watch mode
cd frontend && npm run test:watch

# Start frontend dev server (proxies /api/* to localhost:8000)
cd frontend && npm run dev

# Build static export (used in Docker)
cd frontend && STATIC_EXPORT=true npm run build

# Lint
cd frontend && npm run lint
```

### Docker
```bash
# Build and run the full stack
docker compose up --build

# Run in background
docker compose up -d --build
```

## Architecture

### Request Flow
```
Browser → Next.js (dev: port 3000, rewrites /api/* → localhost:8000)
        → FastAPI (port 8000, serves both API and static frontend in prod)
        → SQLite (file at DB_PATH env var)
```

In production (Docker), Next.js is built as a static export and FastAPI mounts it at `/`. In dev, Next.js dev server rewrites `/api/*` to the backend.

### Authentication
- Login: POST `/api/auth/login` with `{username, password}` → JWT token
- JWT stored in `localStorage` under key `kanban_token` (`frontend/lib/auth.ts`)
- All API requests include `Authorization: Bearer <token>` header
- Backend `get_current_user` dependency (in `backend/auth.py`) validates token and returns the username
- First login auto-creates the user and seeds a demo board (`backend/seed.py`)
- Credentials: username=`user`, password=`password`

### Frontend Component Tree
```
app/page.tsx
  └─ BoardPage (dynamic import, ssr:false) ← auth guard, sidebar wiring
     ├─ Board.tsx ← DndContext, column/card state, CardEditModal
     │   ├─ Column.tsx (useDroppable)
     │   │   └─ Card.tsx (useSortable, 2s highlight for AI-modified cards)
     │   └─ CardEditModal.tsx
     └─ AISidebar.tsx ← collapsible AI chat panel
```

### Backend Module Responsibilities
- `main.py` — app init, lifespan (table creation), router mounting, static file serving
- `auth.py` — `/api/auth/login`, `/api/auth/me`, `get_current_user` dependency
- `routes.py` — board CRUD: get board, rename column, create/update/delete/reorder cards
- `ai.py` — `/api/ai/chat`: reads board state, calls OpenRouter, executes card actions, returns `changed_card_ids`
- `models.py` — `User → Column → Card` ORM hierarchy (all cascade-delete)
- `database.py` — SQLAlchemy sync engine; tests override with `StaticPool` in-memory SQLite

### API Wrapper
`frontend/lib/api.ts` exports a typed `api` object for all backend calls. On any 401, it clears the token and redirects to `/login`.

### Drag-and-Drop
`@dnd-kit` with `PointerSensor` (6px activation distance). `handleDragEnd` calls `api.reorderCard(card_id, new_column_id, new_position)`. Optimistic state updates happen in `handleDragOver`.

### AI Integration
`backend/ai.py` builds a system prompt that includes the user's full board as JSON, calls OpenRouter (`openai/gpt-4o-mini` via `openai` SDK pointed at OpenRouter), expects a structured JSON response with an `action` field (`create_card`, `move_card`, `edit_card`, or `none`), executes the action, and returns `changed_card_ids`. The frontend highlights those cards for 2 seconds.

### Styling
All CSS lives in `frontend/app/globals.css`. Tailwind utility classes are used inline; custom component classes (`.card`, `.column-wrapper`, `.sidebar`, `.modal`, etc.) are defined in `globals.css`. Custom color tokens are defined as CSS variables (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, etc.) and also registered in `tailwind.config.ts`.

### Testing Patterns
- **Backend**: pytest fixtures in `tests/conftest.py` provide `client`, `auth_client` (pre-authenticated), and `seeded_client` (with demo board). Each test gets a fresh in-memory SQLite DB via `StaticPool`.
- **Frontend**: Vitest + React Testing Library. `next/navigation` and `lib/auth` are mocked with `vi.mock`.

## Key Constraints
- Card `id` is `number` (int from DB), not string — the `Card` type in `frontend/types/index.ts` reflects this.
- SQLAlchemy is used in **sync** mode (not async), even though FastAPI is async-capable.
- Use **uv** (not pip) for all Python package management.
- `STATIC_EXPORT=true` must be set for `npm run build` to produce a static export for Docker.
