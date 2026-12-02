# Sample payloads for `POST /emails/sent`

Request bodies for submitting an incoming email to the agent. Each file matches the `EmailRequest` schema:

| Field | Type | Notes |
|---|---|---|
| `thread_id` | string | Must be unique. Re-sending an existing id returns a duplicate-thread error. Get a fresh one from `GET /emails/thread-id`. |
| `sender` | string | Customer email address. |
| `subject` | string | Email subject. |
| `body` | string | Email body (`\n` for line breaks). |

| File | Expected classification | What the workflow does |
|---|---|---|
| [wish.json](wish.json) | `WISH` | Generates a reply and sends it. |
| [promotional.json](promotional.json) | `PROMOTIONAL` | Ends without a reply (no reply for promotional mail). |
| [complaint.json](complaint.json) | `COMPLAINT` | Pauses as `PENDING_APPROVAL` until approved via `POST /emails/{thread_id}/approve`. |
| [billing.json](billing.json) | `OTHER` or `COMPLAINT` | There is no `BILLING` category. A neutral billing question is meant to land in `OTHER` (replied to directly), but the LLM often reads a disputed charge as a `COMPLAINT`, which then waits for approval. |

The LLM decides the classification, so the result can occasionally differ from the table.

## Calling the API

The `/emails` routes need a bearer token. Log in first (seed users are listed in the main README):

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "Admin@123"}' | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")
```

Send a payload (run from the project root):

```bash
curl -X POST http://localhost:8000/emails/sent \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d @docs/payloads/complaint.json
```

Approve the complaint so a reply is generated (needs an `ADMIN` or `SUPER_ADMIN` token). The approver is recorded as the signed-in user, so there is no `approved_by` field to send:

```bash
curl -X POST http://localhost:8000/emails/complaint-0001/approve \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"decision": "APPROVED", "comment": "Offer a replacement"}'
```

To send the same payload twice, change its `thread_id` first.
