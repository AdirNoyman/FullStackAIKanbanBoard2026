# Code Review Report — Kanban Board MVP

**Date:** 2026-03-01
**Scope:** Full-stack review (Next.js 15 frontend + FastAPI backend)
**Lines of Code:** ~2,000 (backend ~500, frontend ~1,500)

---

## Summary

The codebase is a solid MVP with clean architecture and good separation of concerns. The core functionality (auth, board CRUD, drag-and-drop, AI chat) works correctly and is well-tested at the happy-path level. However, there are **critical security issues that block any production deployment**, plus a range of medium-priority code quality and coverage gaps.

**Security posture: 3/10** — must fix before production.
**Code quality: 7/10** — good structure, needs polish.
**Test coverage: ~40%** — critical paths covered, component layer not.

---

## Actions Needed

Issues are grouped by priority. Fix critical items first.

---

## CRITICAL — Fix Before Any Production Deploy

### C1. Hardcoded credentials
**File:** `backend/auth.py` lines 12–13
```python
VALID_USERNAME = "user"
VALID_PASSWORD = "password"
```
Credentials are committed to version control. An attacker with repo access has full system access.

**Action:** Move to environment variables. Implement proper password hashing (bcrypt/argon2). Add a `VALID_USERNAME`/`VALID_PASSWORD` env var in the short term; replace with a real user table and `passlib` hashing for production.

---

### C2. Weak default JWT secret
**File:** `backend/auth.py` line 8
```python
SECRET_KEY = os.getenv("JWT_SECRET", "dev-secret-change-in-production")
```
If `JWT_SECRET` is not set, any attacker can forge valid tokens using the well-known default.

**Action:** Fail startup if the default is detected in a non-dev environment:
```python
SECRET_KEY = os.getenv("JWT_SECRET")
if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET environment variable must be set")
```

---

## HIGH — Fix This Sprint

### H1. No input validation on card fields
**File:** `backend/routes.py` (CardCreate / CardUpdate models)
Card title, details, priority, and color are accepted without length limits, allowed-value checks, or sanitization. Malicious or oversized input is stored and returned as-is.

**Action:** Add field constraints to the Pydantic models:
```python
from typing import Literal
from pydantic import Field

class CardCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    details: str = Field(default="", max_length=5000)
    priority: Literal["low", "medium", "high"] = "medium"
    color: Optional[Literal["yellow", "blue", "purple"]] = None
```

---

### H2. AI response not validated before execution
**File:** `backend/ai.py` lines 184–215
After parsing the AI JSON response, the `action` field is executed (creating/moving/editing cards) without schema validation. If the AI returns unexpected fields or types, the code can fail unpredictably or be manipulated.

**Action:** Validate AI response with a Pydantic model before executing any action:
```python
class AIAction(BaseModel):
    type: Literal["create_card", "move_card", "edit_card", "none"]
    column_id: Optional[int] = None
    card_id: Optional[int] = None
    title: Optional[str] = Field(None, max_length=500)
    details: Optional[str] = Field(None, max_length=5000)

class AIResponse(BaseModel):
    response: str
    action: Optional[AIAction] = None
```

---

### H3. AI endpoint has no error handling for OpenRouter failures
**File:** `backend/ai.py` around line 176
The `client.chat.completions.create(...)` call has no try/except. If OpenRouter is down, times out, or returns an error, the endpoint raises an unhandled 500 with a stack trace exposed to the client.

**Action:** Wrap the API call:
```python
try:
    resp = client.chat.completions.create(...)
except Exception as e:
    logger.error(f"OpenRouter call failed: {e}")
    raise HTTPException(status_code=502, detail="AI service unavailable")
```

---

### H4. No rate limiting
**Files:** `backend/ai.py`, `backend/routes.py`
No rate limiting on any endpoint. The AI endpoint is especially vulnerable — an attacker can trigger unlimited OpenRouter API calls, leading to financial damage.

**Action:** Add `slowapi` middleware:
```python
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)

@router.post("/chat")
@limiter.limit("20/minute")
async def ai_chat(request: Request, ...):
```

---

### H5. No CORS configuration
**File:** `backend/main.py`
No `CORSMiddleware` is configured. Currently only works because the Next.js dev proxy rewrites `/api/*`. In a split-deployment scenario, all requests would fail.

**Action:** Add explicit CORS configuration:
```python
from fastapi.middleware.cors import CORSMiddleware

origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
```

---

### H6. Board fetch fails silently on frontend
**File:** `frontend/components/Board.tsx` line 36
```typescript
.catch(() => console.error("Failed to load board"))
```
If the board fetch fails, the user sees "Loading..." forever with no feedback.

**Action:** Track an error state and show an error message with a retry option:
```typescript
const [error, setError] = useState<string | null>(null);
// in catch:
setError("Failed to load board. Please refresh the page.");
```

---

## MEDIUM — Fix Next Sprint

### M1. N+1 query in board fetch
**File:** `backend/routes.py` lines 81–88
Accessing `col.cards` inside a loop triggers a separate SQL query per column (N+1 problem). With many columns this scales poorly.

**Action:** Use eager loading:
```python
from sqlalchemy.orm import selectinload
cols = db.query(Column).options(
    selectinload(Column.cards)
).filter(Column.user_id == user.id).order_by(Column.position).all()
```

---

### M2. Missing database indexes
**File:** `backend/models.py`
`Column.user_id` and `Card.user_id` / `Card.column_id` are frequently filtered on but have no explicit index. With growth, queries will full-scan.

**Action:** Add `index=True` to foreign key columns:
```python
user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
```

---

### M3. No position bounds check on card reorder
**File:** `backend/routes.py` lines 194–213
`new_position` from the request body is used directly in `list.insert()` with no bounds checking. Python handles out-of-range gracefully by clamping, but it should be an explicit validation error.

**Action:**
```python
if not (0 <= body.new_position <= len(new_col_cards)):
    raise HTTPException(status_code=400, detail="Invalid position")
```

---

### M4. Race condition in card reorder
**File:** `backend/routes.py` (reorder_card endpoint)
Two simultaneous reorder requests for the same board read positions, then write them back. The second write overwrites the first, silently losing one update.

**Action:** Use a database-level row lock (`with_for_update()`) around the reorder transaction, or wrap operations in a serializable transaction.

---

### M5. Inconsistent non-null assertions in TypeScript
**File:** `frontend/components/Board.tsx` (multiple lines with `!`)
```typescript
const card = sourceCol.cards.find((c) => c.id === activeId)!;
```
Non-null assertions suppress the compiler. Replace with explicit guards:
```typescript
const card = sourceCol.cards.find((c) => c.id === activeId);
if (!card) return;
```

---

### M6. Unsafe `undefined as T` cast
**File:** `frontend/lib/api.ts` line 18
```typescript
if (res.status === 204) return undefined as T;
```
This forces the type system to accept `undefined` where `T` may not allow it. Callers can receive `undefined` without knowing.

**Action:** Use a proper overload or a discriminated union return type for endpoints that may return nothing.

---

### M7. No structured logging
**Files:** All backend files
No logging framework is used. Debugging production failures requires reading raw error output.

**Action:** Add Python's standard `logging` module (or `structlog` for JSON logs):
```python
import logging
logger = logging.getLogger(__name__)
logger.error("AI request failed", extra={"user": username, "error": str(e)})
```

---

### M8. Magic numbers / constants not named
**Files:** `frontend/components/AISidebar.tsx` line 34, `frontend/components/Card.tsx`
```typescript
setTimeout(() => setHighlightedIds(new Set()), 2000);
```
The `2000` ms highlight duration appears in multiple places without a named constant.

**Action:**
```typescript
const HIGHLIGHT_DURATION_MS = 2000; // defined once, imported where needed
```

---

### M9. Color constants duplicated
**Files:** `frontend/app/globals.css`, `frontend/components/Card.tsx`
The color hex values (`#ecad0a`, `#209dd7`, `#753991`) are defined in both CSS variables and TypeScript `COLOR_MAP`. Two sources of truth risk drift.

**Action:** Keep colors only in CSS variables; read them in TypeScript via `getComputedStyle` or a shared `constants.ts` file.

---

## LOW — Clean Up When Convenient

### L1. `.env.example` accidentally gitignored
`.env.example` exists but `.gitignore` uses the pattern `.env*`, which matches both `.env` and `.env.example`. The example file is therefore not tracked by git and won't be available to collaborators who clone the repo — defeating its purpose.

**Action:** Add a negation rule to `.gitignore` (already applied):
```
.env*
!.env.example
```

---

### L2. No API documentation route
FastAPI auto-generates interactive docs but they are not enabled.

**Action:** Enable with:
```python
app = FastAPI(title="Kanban Board API", version="0.1.0", docs_url="/api/docs")
```
Disable in production if needed with `docs_url=None`.

---

### L3. Dockerfile runs as root
The production container runs as root, widening blast radius if compromised.

**Action:** Add a non-root user in the Dockerfile:
```dockerfile
RUN adduser --disabled-password --gecos '' appuser
USER appuser
```

---

### L4. No healthcheck in docker-compose.yml
Container orchestrators cannot detect unhealthy containers without a healthcheck.

**Action:**
```yaml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]
  interval: 30s
  timeout: 5s
  retries: 3
```

---

### L5. No database migration system
Schema changes require dropping and recreating tables. Data is lost on any schema update.

**Action:** Introduce Alembic for managed migrations:
```bash
cd backend && uv pip install alembic
alembic init alembic
```

---

### L6. Weak test coverage on frontend components
**Files:** `frontend/src/tests/`
The following components have zero test coverage:
- `Board.tsx` (drag-and-drop, column/card state)
- `AISidebar.tsx` (chat send, AI response rendering)
- `Column.tsx` (rename, add card)
- `Card.tsx` (delete, 2s highlight)

**Action:** Add component tests using Vitest + React Testing Library. Prioritize `Board.tsx` (most complex) and `AISidebar.tsx` (AI integration).

---

### L7. User isolation relies on single valid credential
Because there is only one valid username (`user`), user data isolation is never actually exercised. The `user_id` filtering in `routes.py` is correct but untested against a scenario where two different users exist.

**Action:** Add a backend test that creates two users (when multi-user support is added) and verifies one cannot read the other's board.

---

## What Is Working Well

- Clean module separation (auth / routes / ai / models / database)
- Correct use of FastAPI `Depends` for auth injection
- SQLAlchemy cascade delete properly wired
- JWT Bearer pattern implemented correctly
- `@dnd-kit` drag-and-drop integration is solid
- pytest fixtures provide clean per-test DB isolation
- Docker multi-stage build keeps image small
- CSS custom properties for theming are well-structured
- Optimistic drag-and-drop state updates in the frontend

---

## Priority Order Summary

| # | Item | Severity | Effort |
|---|------|----------|--------|
| C1 | Hardcoded credentials | Critical | Medium |
| C2 | Weak default JWT secret | Critical | Low |
| H1 | No input validation | High | Medium |
| H2 | AI response not validated | High | Medium |
| H3 | No error handling on AI calls | High | Low |
| H4 | No rate limiting | High | Medium |
| H5 | No CORS configuration | High | Low |
| H6 | Frontend silent board failure | High | Low |
| M1 | N+1 query in board fetch | Medium | Low |
| M2 | Missing DB indexes | Medium | Low |
| M3 | No position bounds check | Medium | Low |
| M4 | Race condition in reorder | Medium | High |
| M5 | Non-null assertions | Medium | Low |
| M6 | Unsafe type cast in api.ts | Medium | Low |
| M7 | No structured logging | Medium | Medium |
| M8 | Magic numbers not named | Low | Low |
| M9 | Color constants duplicated | Low | Low |
| L1 | Missing .env.example | Low | Low |
| L2 | No API docs route | Low | Low |
| L3 | Dockerfile runs as root | Low | Low |
| L4 | No healthcheck | Low | Low |
| L5 | No DB migration system | Low | High |
| L6 | Frontend test coverage gaps | Low | High |
| L7 | User isolation not tested | Low | Low |
