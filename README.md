# Email agent

## Configuration

Copy `.env.example` to `.env` in the project root and fill in real values:

```bash
cp .env.example .env
```

The settings are loaded by `AppConfig` (`src/properties/app_properties.py`) and `AuthSettings`
(`src/properties/auth_properties.py`); `langgraph dev` reads the same file (`langgraph.json`).
`DATABASE_URL`, `CHECKPOINT_DB_URL` and `OPENAI_API_KEY` are required. Environment variables override
`.env` values.

Generate a strong `JWT_SECRET` (anyone who knows it can sign in as any user):

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

`.env` is git-ignored; keep real keys out of `.env.example`.

## Running

Install dependencies:

```bash
uv sync
```

### FastAPI server

```bash
uv run uvicorn src.main:app --reload --port 8000
```

- API: http://localhost:8000
- Swagger docs: http://localhost:8000/docs
- Health check: http://localhost:8000/health

Generate a new thread ID with `GET /emails/thread-id`. The response is
`{"thread_id": "<uuid>"}`. Pass this ID as `thread_id` to `POST /emails/sent`;
generating an ID does not create or reserve an email or graph thread.

Workflow inspection endpoints (read from the LangGraph Postgres checkpointer):

| Endpoint | Description |
|---|---|
| `GET /emails?limit=&offset=` | Recent emails with status |
| `GET /graph` | Graph nodes and edges |
| `GET /graph/threads/{thread_id}/workflow` | Current state, `next`, `paused_at`, interrupts, `visited_nodes` and checkpoint `history` (oldest first) |
| `POST /emails/{thread_id}/approve` | Resume a thread paused at `human_approval` (409 if not pending) |

Set `CORS_ORIGINS` (comma-separated, defaults to the Vite dev URL) to allow a
browser UI on another origin.

### Workflow dashboard UI (React)

```bash
cd UI
npm install
npm run dev   # http://localhost:5173
```

The dev server proxies `/emails` to `VITE_API_PROXY_TARGET`
(default `http://localhost:8000`). For production builds, set
`VITE_API_BASE_URL` and run `npm run build`. The dashboard lists emails, submits
new emails, draws the graph with the visited and paused nodes highlighted,
shows the checkpoint timeline, and approves pending complaints.

### LangGraph API server (dev / LangGraph Studio)

Uses `langgraph.json` (graph `agent` from `src/graph/graph.py`):

```bash
uv run langgraph dev --port 2024
```

- API: http://localhost:2024
- Studio: https://smith.langchain.com/studio/?baseUrl=http://127.0.0.1:2024

### Database migrations (production deploy step)

```bash
uv run python -m src.config.migration_config
```


### Seed users (local testing)

After migrations, run `psql "<DATABASE_URL>" -f db/insert_super_admin.sql`. The sign-in page has a **Quick sign-in** picker that fills these in. It only appears when `VITE_APP_ENV=local` is set in `UI/.env`. If the variable is unset, it shows under `npm run dev` and stays hidden in production builds.

| Role | Email | Password |
|------|-------|----------|
| SUPER_ADMIN | superadmin@example.com | SuperAdmin@123 |
| ADMIN | admin@example.com | Admin@123 |
| USER | user@example.com | User@123 |


### Changing the Python interpreter version

The Python version is pinned in `.python-version`. To switch versions (for example to 3.14), run from the project root:

```bash
uv python pin 3.14   # update .python-version
rm -rf .venv         # delete the old virtual environment
uv sync              # recreate .venv with the new version and install dependencies
```

After switching:

- Set `"python_version"` in `langgraph.json` to the same version.
- In PyCharm, select the new `.venv/bin/python` again (**Settings → Project → Python Interpreter → Add Interpreter → Add Local Interpreter → Select existing**). Otherwise the IDE keeps indexing the old environment and flags imports as unresolved.


PyCharm run configuration for the FastAPI server:

![PyCharm run configuration](images/pycharm-run-config.png)
