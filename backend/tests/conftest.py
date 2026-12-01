import os
import tempfile
import pytest

_tmp_db_file = os.path.join(tempfile.gettempdir(), "altri_test_suite.db")
if os.path.exists(_tmp_db_file):
    os.remove(_tmp_db_file)

os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db_file}"
os.environ["APP_NOW"] = "2026-11-11T15:00:00Z"
os.environ["COMPANY_TIMEZONE"] = "America/Chicago"

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

from app import database
from app.database import Base, get_db

test_engine = create_engine(
    f"sqlite:///{_tmp_db_file}",
    connect_args={"check_same_thread": False, "timeout": 30},
)

@event.listens_for(test_engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA busy_timeout=30000;")
    cursor.close()

TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
database.engine = test_engine
database.SessionLocal = TestingSessionLocal

from app.main import app
from app.scripts.seed import seed_database

@pytest.fixture(scope="session", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    seed_database(db=db, verbose=False)
    db.close()
    yield
    test_engine.dispose()
    if os.path.exists(_tmp_db_file):
        try:
            os.remove(_tmp_db_file)
        except OSError:
            pass

@pytest.fixture(scope="function")
def db_session():
    session = TestingSessionLocal()
    yield session
    session.close()

@pytest.fixture(scope="function")
def client():
    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
