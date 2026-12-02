import asyncio
import unittest
from datetime import UTC, datetime
from typing import TypedDict

from fastapi import FastAPI
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from src.advice.exception_handlers import register_exception_handlers
from src.controller.email_controller import router as email_router
from src.controller.graph_controller import router as graph_router
from src.dependencies.graph_dependency import get_graph
from src.dependencies.service_dependency import get_email_service
from src.dto.email.email_payloads import (
    EmailPageResponse,
    EmailSearchFilters,
    EmailSummaryResponse,
)
from src.enums.email_enums import EmailSortField, EmailStatus, EmailType, SortOrder
from src.exception.email_exceptions import EmailNotFoundError
from src.service import workflow_service


class State(TypedDict, total=False):
    kind: str
    decision: str


def classify(state: State) -> State:
    return {"kind": state["kind"]}


def approve(state: State) -> State:
    return {"decision": interrupt({"question": "approve?"})}


def reply(state: State) -> State:
    return {}


def build_test_graph():
    builder = StateGraph(State)
    builder.add_node("classify_email", classify)
    builder.add_node("human_approval", approve)
    builder.add_node("generate_reply", reply)
    builder.add_edge(START, "classify_email")
    builder.add_conditional_edges(
        "classify_email",
        lambda s: "human_approval" if s["kind"] == "COMPLAINT" else END,
        ["human_approval", END],
    )
    builder.add_edge("human_approval", "generate_reply")
    builder.add_edge("generate_reply", END)
    return builder.compile(checkpointer=InMemorySaver())


class FakeService:
    def __init__(self, statuses: dict[str, EmailStatus]):
        self.statuses = statuses
        self.list_args = None
        self.search_args = None

    async def get_status(self, thread_id: str) -> EmailStatus:
        if thread_id not in self.statuses:
            raise EmailNotFoundError(f"Email with thread_id '{thread_id}' not found")
        return self.statuses[thread_id]

    async def list_emails(self, limit: int, offset: int):
        self.list_args = (limit, offset)
        now = datetime.now(UTC)
        return [
            EmailSummaryResponse(
                thread_id="t1",
                sender="a@example.com",
                subject="hi",
                email_type=EmailType.COMPLAINT,
                status=EmailStatus.PENDING_APPROVAL,
                created_at=now,
                updated_at=now,
            )
        ]


    async def get_workflow(self, thread_id: str, graph):
        return await workflow_service.get_workflow(graph, thread_id, await self.get_status(thread_id))

    async def search_emails(
        self, *, page, page_size, sort_by, order, search=None, sender=None, subject=None,
        thread_id=None, email_status=None, email_type=None,
    ):
        filters = EmailSearchFilters(
            search=search, sender=sender, subject=subject, thread_id=thread_id,
            status=email_status, email_type=email_type,
        )
        self.search_args = (filters, sort_by, order, page, page_size)
        items = await self.list_emails(page_size, 0)
        return EmailPageResponse(items=items, total=21, page=page, page_size=page_size, total_pages=3)


class WorkflowEndpointTests(unittest.TestCase):
    def setUp(self):
        self.graph = build_test_graph()
        asyncio.run(
            self.graph.ainvoke({"kind": "COMPLAINT"}, {"configurable": {"thread_id": "paused"}})
        )
        asyncio.run(
            self.graph.ainvoke({"kind": "PROMOTIONAL"}, {"configurable": {"thread_id": "done"}})
        )
        self.service = FakeService(
            {
                "paused": EmailStatus.PENDING_APPROVAL,
                "done": EmailStatus.IGNORED,
                "fresh": EmailStatus.RECEIVED,
            }
        )
        app = FastAPI()
        app.include_router(email_router)
        app.include_router(graph_router)
        register_exception_handlers(app)
        app.dependency_overrides[get_email_service] = lambda: self.service
        app.dependency_overrides[get_graph] = lambda: self.graph
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_list_emails_passes_paging(self):
        response = self.client.get("/emails", params={"limit": 10, "offset": 5})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["thread_id"], "t1")
        self.assertEqual(self.service.list_args, (10, 5))

    def test_list_emails_rejects_bad_limit(self):
        self.assertEqual(self.client.get("/emails", params={"limit": 0}).status_code, 422)
        self.assertEqual(self.client.get("/emails", params={"limit": 201}).status_code, 422)

    def test_search_emails_passes_filters_and_sorting(self):
        response = self.client.get(
            "/emails/search",
            params={
                "page": 2,
                "page_size": 10,
                "search": "acme",
                "sender": "priya",
                "subject": "refund",
                "thread_id": "8534",
                "status": "PENDING_APPROVAL",
                "email_type": "COMPLAINT",
                "sort_by": "sender",
                "order": "asc",
            },
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual((body["total"], body["total_pages"], body["page"]), (21, 3, 2))
        filters, sort_by, order, page, page_size = self.service.search_args
        self.assertEqual(filters.search, "acme")
        self.assertEqual((filters.sender, filters.subject, filters.thread_id), ("priya", "refund", "8534"))
        self.assertEqual(filters.status, EmailStatus.PENDING_APPROVAL)
        self.assertEqual(filters.email_type, EmailType.COMPLAINT)
        self.assertEqual((sort_by, order, page, page_size), (EmailSortField.SENDER, SortOrder.ASC, 2, 10))

    def test_search_emails_defaults_and_validation(self):
        self.assertEqual(self.client.get("/emails/search").status_code, 200)
        filters, sort_by, order, page, page_size = self.service.search_args
        self.assertIsNone(filters.search)
        self.assertEqual((sort_by, order, page, page_size), (EmailSortField.CREATED_AT, SortOrder.DESC, 1, 10))
        self.assertEqual(self.client.get("/emails/search", params={"page": 0}).status_code, 422)
        self.assertEqual(self.client.get("/emails/search", params={"sort_by": "body"}).status_code, 422)

    def test_graph_structure(self):
        body = self.client.get("/graph").json()
        node_ids = {n["id"] for n in body["nodes"]}
        self.assertTrue({"__start__", "classify_email", "human_approval", "__end__"} <= node_ids)
        conditional = {(e["source"], e["target"]) for e in body["edges"] if e["conditional"]}
        self.assertIn(("classify_email", "human_approval"), conditional)

    def test_paused_workflow_reports_interrupt(self):
        body = self.client.get("/graph/threads/paused/workflow").json()
        self.assertTrue(body["has_checkpoints"])
        self.assertEqual(body["status"], "PENDING_APPROVAL")
        self.assertEqual(body["next"], ["human_approval"])
        self.assertEqual(body["paused_at"], ["human_approval"])
        self.assertEqual(body["interrupts"][0]["value"], {"question": "approve?"})
        self.assertIn("classify_email", body["visited_nodes"])
        self.assertNotIn("human_approval", body["visited_nodes"])
        steps = [c["step"] for c in body["history"]]
        self.assertEqual(steps, sorted(steps))

    def test_completed_workflow(self):
        body = self.client.get("/graph/threads/done/workflow").json()
        self.assertEqual(body["next"], [])
        self.assertEqual(body["paused_at"], [])
        self.assertIn("classify_email", body["visited_nodes"])

    def test_workflow_without_checkpoints(self):
        body = self.client.get("/graph/threads/fresh/workflow").json()
        self.assertFalse(body["has_checkpoints"])
        self.assertEqual(body["history"], [])

    def test_workflow_unknown_thread_returns_404(self):
        self.assertEqual(self.client.get("/graph/threads/missing/workflow").status_code, 404)


if __name__ == "__main__":
    unittest.main()
