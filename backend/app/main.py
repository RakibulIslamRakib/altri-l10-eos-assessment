from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from .config import settings
from .database import engine, Base
from .api import auth, teams, scorecards, issues, todos, rocks, meetings

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        from .database import engine, Base
        if engine.dialect.name == "sqlite":
            Base.metadata.create_all(bind=engine)
    except Exception as e:
        print(f"Lifespan DB setup warning: {e}")
    yield

app = FastAPI(
    title="Altri Level 10 Meeting Platform API",
    description="Enterprise Team Execution and Meeting Platform modeled on Ninety.io (EOS Edition)",
    version="1.0.0",
    lifespan=lifespan
)

origins = [orig.strip() for orig in settings.CORS_ORIGINS.split(",") if orig.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(teams.router)
app.include_router(scorecards.router)
app.include_router(issues.router)
app.include_router(todos.router)
app.include_router(rocks.router)
app.include_router(meetings.router)

@app.get("/health")
def healthcheck():
    return {"status": "ok", "now": settings.APP_NOW}
