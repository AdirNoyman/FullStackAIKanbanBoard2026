from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
import os

from database import create_tables
from auth import router as auth_router
from routes import router as api_router
from ai import router as ai_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(lifespan=lifespan)

app.include_router(auth_router)
app.include_router(api_router)
app.include_router(ai_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


# Mount static files if the dist directory exists (production)
dist_dir = os.path.join(os.path.dirname(__file__), "frontend_dist")
if os.path.isdir(dist_dir):
    app.mount("/", StaticFiles(directory=dist_dir, html=True), name="static")
