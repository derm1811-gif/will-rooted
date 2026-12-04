import os
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class RoleManagementTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.stack.enter_context(patch.object(main, "DATABASE", Path(temp_dir.name) / "test.sqlite3"))
        self.stack.enter_context(patch.object(main, "DATABASE_URL", ""))
        self.stack.enter_context(patch.dict(os.environ, {"ADMIN_EMAIL": "", "ADMIN_PASSWORD": ""}))
        main.startup()
        self.superadmin = {"id": 1, "role": "superadmin"}
        self.admin = {"id": 2, "role": "admin"}

    def test_create_update_and_delete_custom_role(self):
        created = main.create_role(main.RoleRequest(
            id="auditor",
            label="Auditor",
            description="Consulta reportes y registros.",
            permissions=["Consultar reportes", "Ver usuarios"],
        ), self.superadmin)
        self.assertEqual(created["message"], "Rol creado")

        roles = main.list_roles(self.superadmin)
        auditor = next(role for role in roles if role["id"] == "auditor")
        self.assertEqual(auditor["label"], "Auditor")
        self.assertIn("Consultar reportes", auditor["permissions"])

        main.update_role("auditor", main.RoleUpdate(
            label="Auditor externo",
            description="Revisa registros del sistema.",
            permissions=["Generar reportes"],
        ), self.superadmin)
        roles = main.list_roles(self.superadmin)
        auditor = next(role for role in roles if role["id"] == "auditor")
        self.assertEqual(auditor["label"], "Auditor externo")
        self.assertEqual(auditor["permissions"], ["Generar reportes"])

        deleted = main.delete_role("auditor", self.superadmin)
        self.assertEqual(deleted["message"], "Rol eliminado")

    def test_role_permissions_are_restricted_to_superadmin(self):
        with self.assertRaises(main.HTTPException) as create_error:
            main.create_role(main.RoleRequest(
                id="auditor",
                label="Auditor",
                description="Consulta registros.",
            ), self.admin)
        self.assertEqual(create_error.exception.status_code, 403)

        with self.assertRaises(main.HTTPException) as delete_error:
            main.delete_role("editor", self.superadmin)
        self.assertEqual(delete_error.exception.status_code, 400)

    def test_admin_can_reset_password_without_email(self):
        main.register(main.RegisterRequest(
            firstName="Usuario",
            lastName="Prueba",
            documentType="CC",
            documentNumber="RESET-12345",
            address="Calle Principal 123",
            phone="3001234567",
            email="reset-direct@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))
        connection = main.get_database()
        target = connection.execute(
            "SELECT id FROM users WHERE email = ?",
            ("reset-direct@example.test",),
        ).fetchone()
        connection.close()

        session_token = main.login(main.LoginRequest(
            email="reset-direct@example.test",
            password="OriginalPass1!",
        ))["access_token"]
        result = main.admin_reset_password(
            target["id"],
            main.AdminPasswordResetRequest(password="NewDirectPass2!"),
            self.superadmin,
        )
        self.assertEqual(result["message"], "Contraseña restablecida correctamente")
        with self.assertRaises(main.HTTPException) as expired_session:
            main.current_user(main.HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=session_token,
            ))
        self.assertEqual(expired_session.exception.status_code, 401)
        login = main.login(main.LoginRequest(
            email="reset-direct@example.test",
            password="NewDirectPass2!",
        ))
        self.assertEqual(login["user"]["email"], "reset-direct@example.test")


if __name__ == "__main__":
    unittest.main()
