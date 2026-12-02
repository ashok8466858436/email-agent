import unittest
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from src.controller.email_controller import router
from src.dependencies.dependencies import get_current_user
from src.dependencies.graph_dependency import get_graph
from src.dependencies.service_dependency import get_email_service
from src.enums.email_enums import EmailStatus


class RecordingService:
    def __init__(self):
        self.calls = []

    async def approve_email(self, thread_id, payload, approved_by, graph):
        self.calls.append((thread_id, payload, approved_by))
        return {"thread_id": thread_id, "status": EmailStatus.REPLIED}


class ApprovalEndpointTests(unittest.TestCase):
    def setUp(self):
        self.service = RecordingService()
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_email_service] = lambda: self.service
        app.dependency_overrides[get_graph] = lambda: object()
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(email="admin@example.com")
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_approver_is_signed_in_user(self):
        response = self.client.post("/emails/t1/approve", json={"decision": "APPROVED", "comment": "ok"})

        self.assertEqual(response.status_code, 200)
        thread_id, payload, approved_by = self.service.calls[0]
        self.assertEqual((thread_id, approved_by), ("t1", "admin@example.com"))
        self.assertEqual(payload.comment, "ok")

    def test_client_supplied_approved_by_is_ignored(self):
        response = self.client.post(
            "/emails/t1/approve", json={"approved_by": "someone-else@example.com", "decision": "REJECTED"}
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.service.calls[0][2], "admin@example.com")


if __name__ == "__main__":
    unittest.main()
