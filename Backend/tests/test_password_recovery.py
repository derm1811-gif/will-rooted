import io
import os
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class PasswordRecoveryTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(main, "DATABASE", Path(temp_dir.name) / "test.sqlite3"))
        self.stack.enter_context(patch.object(main, "DATABASE_URL", ""))
        self.stack.enter_context(patch.dict(os.environ, {
            "ADMIN_EMAIL": "",
            "ADMIN_PASSWORD": "",
            "PASSWORD_RESET_DELIVERY": "resend",
            "RESEND_API_KEY": "re_test_key",
            "RESEND_FROM_EMAIL": "no-reply@example.test",
            "FRONTEND_URL": "http://127.0.0.1:5173",
        }))
        main.startup()
        main.register(main.RegisterRequest(
            firstName="Test",
            lastName="Account",
            documentType="CC",
            documentNumber="TEST-12345",
            address="Test Street 123",
            phone="3001234567",
            email="reset-check@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))
        self.smtp_settings_factory = main.get_smtp_settings

    def request_reset(self):
        tasks = main.BackgroundTasks()
        response = main.recover(main.RecoverRequest(email="reset-check@example.test"), tasks)
        return response, tasks

    def test_recovery_response_is_generic_and_requests_are_rate_limited(self):
        response, tasks = self.request_reset()
        unknown_tasks = main.BackgroundTasks()
        unknown_response = main.recover(
            main.RecoverRequest(email="unknown@example.test"),
            unknown_tasks,
        )
        repeated_response, repeated_tasks = self.request_reset()

        self.assertEqual(response, unknown_response)
        self.assertEqual(response, repeated_response)
        self.assertEqual(len(tasks.tasks), 1)
        self.assertEqual(len(unknown_tasks.tasks), 0)
        self.assertEqual(len(repeated_tasks.tasks), 0)

    def test_reset_token_expires_and_can_only_be_used_once(self):
        session_token = main.login(main.LoginRequest(
            email="reset-check@example.test",
            password="OriginalPass1!",
        ))["access_token"]
        _, initial_tasks = self.request_reset()
        expired_token = initial_tasks.tasks[0].args[1]
        connection = main.get_database()
        connection.execute(
            "UPDATE password_reset_tokens SET expires_at = ?",
            ("2000-01-01T00:00:00",),
        )
        connection.commit()
        connection.close()

        with self.assertRaises(main.HTTPException) as expired_error:
            main.reset_password(main.ResetPasswordRequest(
                token=expired_token,
                password="NewSecurePass2!",
            ))
        self.assertEqual(expired_error.exception.status_code, 400)

        _, fresh_tasks = self.request_reset()
        token = fresh_tasks.tasks[0].args[1]
        main.reset_password(main.ResetPasswordRequest(
            token=token,
            password="NewSecurePass2!",
        ))
        with self.assertRaises(main.HTTPException) as expired_session:
            main.current_user(main.HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=session_token,
            ))
        self.assertEqual(expired_session.exception.status_code, 401)
        self.assertEqual(
            main.login(main.LoginRequest(
                email="reset-check@example.test",
                password="NewSecurePass2!",
            ))["user"]["email"],
            "reset-check@example.test",
        )
        with self.assertRaises(main.HTTPException) as reused_error:
            main.reset_password(main.ResetPasswordRequest(
                token=token,
                password="AnotherSecure3!",
            ))
        self.assertEqual(reused_error.exception.status_code, 400)

    def test_recovery_requires_resend_configuration(self):
        with patch.object(main, "get_resend_settings", return_value=None):
            with self.assertRaises(main.HTTPException) as error:
                self.request_reset()
        self.assertEqual(error.exception.status_code, 503)

    def test_recovery_delivery_is_independent_of_admin_email(self):
        settings = main.get_password_reset_delivery()
        self.assertEqual(settings["mode"], "resend")
        self.assertEqual(settings["resend_settings"]["sender"], "no-reply@example.test")
        self.assertEqual(os.environ["ADMIN_EMAIL"], "")

    def test_console_recovery_logs_a_local_reset_link(self):
        console_settings = {
            "APP_ENV": "development",
            "PASSWORD_RESET_DELIVERY": "console",
            "FRONTEND_URL": "http://127.0.0.1:5173",
        }
        with patch.dict(os.environ, console_settings):
            tasks = main.BackgroundTasks()
            response = main.recover(
                main.RecoverRequest(email="reset-check@example.test"),
                tasks,
            )
            with self.assertLogs(main.logger, level="WARNING") as captured:
                task = tasks.tasks[0]
                task.func(*task.args, **task.kwargs)

        self.assertIn("terminal local del backend", response["message"])
        self.assertTrue(any(
            "LOCAL DEVELOPMENT PASSWORD RESET LINK" in entry
            and "/restablecer?token=" in entry
            for entry in captured.output
        ), "El enlace local debe aparecer en la terminal del backend")

    def test_console_recovery_rejects_non_local_or_production_configuration(self):
        with patch.dict(os.environ, {
            "APP_ENV": "production",
            "PASSWORD_RESET_DELIVERY": "console",
            "FRONTEND_URL": "http://127.0.0.1:5173",
        }):
            with self.assertRaisesRegex(ValueError, "solo está permitida"):
                main.get_password_reset_delivery()
        with patch.dict(os.environ, {
            "APP_ENV": "development",
            "PASSWORD_RESET_DELIVERY": "console",
            "FRONTEND_URL": "https://example.com",
        }):
            with self.assertRaisesRegex(ValueError, "localhost"):
                main.get_password_reset_delivery()

    def test_gmail_app_password_spaces_are_normalized(self):
        gmail_settings = {
            "SMTP_HOST": "smtp.gmail.com",
            "SMTP_PORT": "587",
            "SMTP_USERNAME": "sender@gmail.com",
            "SMTP_PASSWORD": "abcd efgh ijkl mnop",
            "SMTP_FROM_EMAIL": "sender@gmail.com",
            "SMTP_SECURITY": "starttls",
            "FRONTEND_URL": "http://127.0.0.1:5173",
        }
        with patch.dict(os.environ, gmail_settings, clear=True):
            settings = self.smtp_settings_factory()
        self.assertEqual(settings["password"], "abcdefghijklmnop")

    def test_gmail_requires_a_16_character_app_password(self):
        gmail_settings = {
            "SMTP_HOST": "smtp.gmail.com",
            "SMTP_PORT": "587",
            "SMTP_USERNAME": "sender@gmail.com",
            "SMTP_PASSWORD": "not-a-valid-password",
            "SMTP_FROM_EMAIL": "sender@gmail.com",
            "SMTP_SECURITY": "starttls",
            "FRONTEND_URL": "http://127.0.0.1:5173",
        }
        with patch.dict(os.environ, gmail_settings, clear=True):
            with self.assertRaisesRegex(ValueError, "16 caracteres"):
                self.smtp_settings_factory()

    def test_email_contains_reset_link(self):
        sent = {}

        class FakeResponse:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"id":"email-id"}'

        def fake_urlopen(request, timeout):
            sent["request"] = request
            sent["timeout"] = timeout
            return FakeResponse()

        with patch.object(main, "urlopen", side_effect=fake_urlopen):
            main.send_password_reset_email(
                "reset-check@example.test",
                "test-token-value",
                "token-hash",
                1,
                main.get_resend_settings(),
            )

        request = sent["request"]
        self.assertEqual(request.full_url, "https://api.resend.com/emails")
        self.assertEqual(request.get_header("Authorization"), "Bearer re_test_key")
        self.assertEqual(request.get_header("User-agent"), "WildRooted-Backend/1.0")
        self.assertEqual(sent["timeout"], 10)
        payload = main.json.loads(request.data)
        self.assertEqual(payload["from"], "no-reply@example.test")
        self.assertEqual(payload["to"], ["reset-check@example.test"])
        self.assertIn(
            "http://127.0.0.1:5173/restablecer?token=test-token-value",
            payload["text"],
        )

    def test_resend_error_logs_provider_reason_without_sensitive_values(self):
        recipient = "private@example.test"
        api_key = "re_secret"
        error = main.HTTPError(
            "https://api.resend.com/emails",
            403,
            "Forbidden",
            None,
            io.BytesIO(main.json.dumps({
                "name": "validation_error",
                "message": f"Only allowed recipient is {recipient}",
            }).encode("utf-8")),
        )
        self.addCleanup(error.close)
        settings = {
            "api_key": api_key,
            "sender": "onboarding@resend.dev",
            "frontend_url": "http://127.0.0.1:5173",
        }

        with patch.object(main, "urlopen", side_effect=error):
            with self.assertLogs(main.logger, level="ERROR") as captured:
                main.send_password_reset_email(
                    recipient,
                    "test-token-value",
                    "token-hash",
                    1,
                    settings,
                )

        logged = "\n".join(captured.output)
        self.assertIn("Only allowed recipient", logged)
        self.assertNotIn(recipient, logged)
        self.assertNotIn(api_key, logged)


if __name__ == "__main__":
    unittest.main()
