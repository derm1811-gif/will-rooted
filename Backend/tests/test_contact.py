import os
import sys
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class ContactFormTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.dict(os.environ, {
            "ADMIN_EMAIL": "admin@example.test",
            "CONTACT_EMAIL": "contact@example.test",
        }))
        self.smtp_settings = {
            "host": "smtp.example.test",
            "port": 587,
            "username": "sender@example.test",
            "password": "not-a-real-password",
            "sender": "sender@example.test",
            "security_mode": "starttls",
            "frontend_url": "http://127.0.0.1:5173",
        }
        self.stack.enter_context(patch.object(
            main,
            "get_smtp_settings",
            return_value=self.smtp_settings,
        ))

    def valid_message(self):
        return main.ContactRequest(
            name="María Pérez",
            email="visitor@example.test",
            subject="Consulta sobre servicios",
            message="Quisiera conocer más sobre las próximas experiencias.",
        )

    def test_contact_message_is_sent_to_configured_inbox(self):
        sent = []
        self.stack.enter_context(patch.object(
            main,
            "deliver_smtp_message",
            side_effect=lambda message, settings: sent.append((message, settings)),
        ))

        result = main.submit_contact_message(self.valid_message())

        self.assertEqual(result["message"], "Tu mensaje fue enviado correctamente")
        message, settings = sent[0]
        self.assertEqual(message["To"], "contact@example.test")
        self.assertEqual(message["Reply-To"], "visitor@example.test")
        self.assertEqual(message["From"], "sender@example.test")
        self.assertIn("Consulta sobre servicios", message.get_content())
        self.assertEqual(settings, self.smtp_settings)

    def test_admin_email_is_fallback_contact_recipient(self):
        self.stack.enter_context(patch.dict(os.environ, {"CONTACT_EMAIL": ""}))
        sent = []
        self.stack.enter_context(patch.object(
            main,
            "deliver_smtp_message",
            side_effect=lambda message, settings: sent.append(message),
        ))

        main.submit_contact_message(self.valid_message())

        self.assertEqual(sent[0]["To"], "admin@example.test")

    def test_contact_requires_smtp_configuration(self):
        self.stack.enter_context(patch.object(main, "get_smtp_settings", return_value=None))

        with self.assertRaises(main.HTTPException) as error:
            main.submit_contact_message(self.valid_message())

        self.assertEqual(error.exception.status_code, 503)

    def test_contact_fields_are_validated(self):
        with self.assertRaises(ValidationError):
            main.ContactRequest(
                name="A",
                email="not-an-email",
                subject="Hi",
                message="short",
            )


if __name__ == "__main__":
    unittest.main()
