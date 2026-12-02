import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from psycopg import AsyncConnection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import AsyncConnectionPool
from sqlalchemy import text

from src.advice.exception_handlers import register_exception_handlers
from src.config.db_config import engine
from src.config.migration_config import run_migrations, verify_migrations
from src.controller.auth_controller import router as auth_router
from src.controller.email_controller import router as email_router
from src.controller.graph_controller import router as graph_router
from src.dependencies.dependencies import authorize
from src.enums.email_enums import ApprovalDecision, EmailType
from src.graph.graph import build_graph
from src.properties.app_properties import export_tracing_env, get_config

logger = logging.getLogger(__name__)

export_tracing_env()


def _serializer() -> JsonPlusSerializer:
    # Allow-list our enums stored in graph state so checkpoints deserialize without warnings.
    return JsonPlusSerializer(
        allowed_msgpack_modules=[
            (EmailType.__module__, EmailType.__name__),
            (ApprovalDecision.__module__, ApprovalDecision.__name__),
        ]
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    logging.basicConfig(level=logging.INFO)
    # App + LangGraph tables are created only by the migration runner (under an advisory lock).
    if get_config().MIGRATE_ON_STARTUP:
        await run_migrations()  # dev: validate checksums + apply pending versions
    else:
        await verify_migrations()  # prod: migrations ran in deploy step; only verify
    async with AsyncConnectionPool[AsyncConnection[DictRow]](
        conninfo=get_config().CHECKPOINT_DB_URL,
        max_size=10,
        open=False,
        kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
    ) as pool:
        app.state.graph = build_graph(AsyncPostgresSaver(pool, serde=_serializer()))
        yield
    await engine.dispose()


app = FastAPI(title="Mailora API", lifespan=lifespan)
register_exception_handlers(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_config().CORS_ORIGINS.split(",") if o.strip()],
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)
app.include_router(auth_router)
app.include_router(email_router, dependencies=[Depends(authorize)])
app.include_router(graph_router, dependencies=[Depends(authorize)])


@app.get("/health")
async def health() -> dict[str, str]:
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception as exc:
        logger.exception("Health check failed")
        raise HTTPException(status_code=503, detail="database unavailable") from exc
    return {"status": "ok"}
