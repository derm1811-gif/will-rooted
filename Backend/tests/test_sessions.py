import base64
import json
import os
import sys
import tempfile
import time
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class SessionTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(main, "DATABASE", Path(temp_dir.name) / "test.sqlite3"))
        self.stack.enter_context(patch.object(main, "DATABASE_URL", ""))
        self.stack.enter_context(patch.object(main, "SECRET", "test-session-secret"))
        self.stack.enter_context(patch.dict(os.environ, {"ADMIN_EMAIL": "", "ADMIN_PASSWORD": ""}))
        main.startup()
        main.register(main.RegisterRequest(
            firstName="Test",
            lastName="Session",
            documentType="CC",
            documentNumber="SESSION-12345",
            address="Test Street 123",
            phone="3001234567",
            email="session-check@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))

    def login(self, remember=False):
        return main.login(main.LoginRequest(
            email="session-check@example.test",
            password="OriginalPass1!",
            remember=remember,
        ))["access_token"]

    def token_payload(self, token):
        payload_text = token.split(".", 1)[0]
        return json.loads(base64.urlsafe_b64decode(payload_text.encode()))

    def test_tokens_expire_according_to_remember_choice(self):
        session_started_at = int(time.time())
        session_token = self.login()
        session_lifetime = self.token_payload(session_token)["exp"] - session_started_at

        remembered_started_at = int(time.time())
        remembered_token = self.login(remember=True)
        remembered_lifetime = self.token_payload(remembered_token)["exp"] - remembered_started_at

        self.assertEqual(session_lifetime, 1800)
        self.assertEqual(remembered_lifetime, 86400)

    def test_expired_tokens_are_rejected(self):
        payload = self.token_payload(self.login())
        payload["exp"] = int(time.time()) - 1
        payload_text = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
        signature = main.hmac.new(
            main.SECRET.encode(),
            payload_text.encode(),
            main.hashlib.sha256,
        ).digest()
        expired_token = f"{payload_text}.{base64.urlsafe_b64encode(signature).decode()}"

        with self.assertRaises(main.HTTPException) as error:
            main.current_user(main.HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=expired_token,
            ))
        self.assertEqual(error.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
