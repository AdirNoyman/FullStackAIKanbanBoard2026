import os
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

os.environ["DB_PATH"] = ":memory:"
os.environ["JWT_SECRET"] = "test-secret"

from main import app
from database import Base, get_db

# StaticPool ensures all sessions share the same in-memory connection
test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
Base.metadata.create_all(bind=test_engine)


def override_get_db():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth_client(client):
    token = client.post("/api/auth/login", json={"username": "user", "password": "password"}).json()["token"]
    client.headers = {**client.headers, "Authorization": f"Bearer {token}"}
    return client


@pytest.fixture
def seeded_client(auth_client):
    auth_client.get("/api/board")
    return auth_client
