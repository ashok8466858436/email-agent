import unittest
from uuid import UUID

from fastapi import FastAPI
from fastapi.testclient import TestClient

from src.advice.exception_handlers import register_exception_handlers
from src.controller.email_controller import router
from src.dependencies.service_dependency import get_email_service
from src.exception.email_exceptions import EmailNotFoundError


class MissingEmailService:
    async def get_email(self, thread_id: str):
        raise EmailNotFoundError(f"Email with thread_id '{thread_id}' not found")


class ThreadIdEndpointTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        register_exception_handlers(app)
        app.dependency_overrides[get_email_service] = lambda: MissingEmailService()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_returns_fresh_uuid_without_caching(self):
        first = self.client.get("/emails/thread-id")
        second = self.client.get("/emails/thread-id")

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.headers["cache-control"], "no-store")
        self.assertEqual(set(first.json()), {"thread_id"})
        first_id = first.json()["thread_id"]
        second_id = second.json()["thread_id"]
        self.assertEqual(UUID(first_id).version, 4)
        self.assertEqual(UUID(second_id).version, 4)
        self.assertNotEqual(first_id, second_id)

    def test_existing_email_route_remains_available(self):
        response = self.client.get("/emails/example-thread")

        self.assertEqual(response.status_code, 404)
        self.assertIn("example-thread", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
