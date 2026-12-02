import asyncio
import unittest
from contextlib import nullcontext
from types import SimpleNamespace

from src.dto.email.email_payloads import ApprovalRequest, EmailRequest
from src.enums.email_enums import EmailStatus
from src.exception.email_exceptions import EmailProcessingError
from src.service.email_service import EmailService


class FakeSession:
    async def rollback(self):
        pass


class FakeEmails:
    def __init__(self):
        self.deleted = []

    async def create(self, thread_id, sender, subject, body):
        return SimpleNamespace(id=42, thread_id=thread_id)

    async def delete(self, email_id):
        self.deleted.append(email_id)


class FakeCheckpointer:
    def __init__(self):
        self.deleted = []

    async def adelete_thread(self, thread_id):
        self.deleted.append(thread_id)


class FailingGraph:
    def __init__(self):
        self.checkpointer = FakeCheckpointer()

    async def ainvoke(self, *args, **kwargs):
        raise RuntimeError("OpenAI is down")


class ReceiveEmailRollbackTests(unittest.TestCase):
    def test_failed_workflow_removes_email_and_checkpoints(self):
        service = EmailService(FakeSession())
        service.emails = FakeEmails()
        graph = FailingGraph()
        payload = EmailRequest(thread_id="t-1", sender="a@example.com", subject="Hi", body="Hello")

        with self.assertRaises(EmailProcessingError) as ctx:
            asyncio.run(service.receive_email(payload, graph))

        self.assertIn("OpenAI is down", str(ctx.exception))
        self.assertEqual(service.emails.deleted, [42])
        self.assertEqual(graph.checkpointer.deleted, ["t-1"])


class FakeApprovalEmails:
    def __init__(self):
        self.updates = []

    async def get_by_thread_id(self, thread_id):
        return SimpleNamespace(id=7, thread_id=thread_id, status=EmailStatus.PENDING_APPROVAL)

    async def update(self, email_id, status, email_type=None):
        self.updates.append((email_id, status))


class FakeDeleter:
    def __init__(self):
        self.deleted = []

    async def delete_for_email(self, email_id):
        self.deleted.append(email_id)


class FailingApprovalGraph:
    def __init__(self):
        self.resumed_with = None

    async def aget_state_history(self, config):
        # newest first: the failed run, then the checkpoint paused at the interrupt
        yield SimpleNamespace(next=("generate_reply",), interrupts=(), config={"failed": True})
        yield SimpleNamespace(next=("human_approval",), interrupts=("x",), config={"checkpoint_id": "paused"})

    async def ainvoke(self, command, config):
        self.resumed_with = config
        raise RuntimeError("OpenAI is down")


class ApproveEmailRollbackTests(unittest.TestCase):
    def test_failed_approval_restores_pending_and_resumes_from_paused_checkpoint(self):
        service = EmailService(FakeSession())
        service.emails = FakeApprovalEmails()
        service.approvals = FakeDeleter()
        service.replies = FakeDeleter()
        service._approval_lock = lambda thread_id: nullcontext()  # no Postgres in unit tests
        graph = FailingApprovalGraph()

        with self.assertRaises(EmailProcessingError):
            asyncio.run(service.approve_email("t-2", ApprovalRequest(decision="APPROVED"), "admin@example.com", graph))

        self.assertEqual(graph.resumed_with, {"checkpoint_id": "paused"})
        self.assertEqual(service.approvals.deleted, [7])
        self.assertEqual(service.replies.deleted, [7])
        self.assertEqual(service.emails.updates, [(7, EmailStatus.PENDING_APPROVAL)])


if __name__ == "__main__":
    unittest.main()
