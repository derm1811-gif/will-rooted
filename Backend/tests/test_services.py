import base64
import os
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class ServiceManagementTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.stack.enter_context(patch.object(main, "DATABASE", Path(temp_dir.name) / "test.sqlite3"))
        self.stack.enter_context(patch.object(main, "DATABASE_URL", ""))
        self.stack.enter_context(patch.dict(os.environ, {"ADMIN_EMAIL": "", "ADMIN_PASSWORD": ""}))
        main.startup()
        self.admin = {"id": -1, "role": "admin"}
        main.register(main.RegisterRequest(
            firstName="Ana",
            lastName="Empleado",
            documentType="CC",
            documentNumber="EMPLOYEE-12345",
            address="Calle de prueba 123",
            phone="3001234567",
            email="employee@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))
        connection = main.get_database()
        self.employee_id = connection.execute(
            "SELECT id FROM users WHERE email = ?",
            ("employee@example.test",),
        ).fetchone()["id"]
        connection.close()
        main.update_user(
            self.employee_id,
            main.UserUpdate(role="editor", servicePermissions=["view", "create"]),
            self.admin,
        )
        self.employee = {"id": self.employee_id, "role": "editor"}
        self.service = main.ServiceRequest(
            destination="Sierra Nevada, Colombia",
            category="Montaña",
            title="Caminata de prueba",
            description="Una experiencia guiada para recorrer senderos naturales.",
            duration="2 días",
            price="$300.000 COP",
            imageIndex=1,
        )

    def test_employee_permissions_allow_only_assigned_service_actions(self):
        created = main.create_service(self.service, self.employee)
        self.assertIn("id", created)

        with self.assertRaises(main.HTTPException) as edit_error:
            main.update_service(created["id"], self.service, self.employee)
        self.assertEqual(edit_error.exception.status_code, 403)

        main.update_user(
            self.employee_id,
            main.UserUpdate(servicePermissions=["view", "create", "edit"]),
            self.admin,
        )
        updated = main.update_service(created["id"], self.service, self.employee)
        self.assertEqual(updated["message"], "Servicio actualizado")

        with self.assertRaises(main.HTTPException) as delete_error:
            main.delete_service(created["id"], self.employee)
        self.assertEqual(delete_error.exception.status_code, 403)

    def test_employee_without_view_permission_cannot_list_services(self):
        main.update_user(
            self.employee_id,
            main.UserUpdate(servicePermissions=["create"]),
            self.admin,
        )
        connection = main.get_database()
        password_hash = connection.execute(
            "SELECT password_hash FROM users WHERE id = ?",
            (self.employee_id,),
        ).fetchone()["password_hash"]
        connection.close()
        with self.assertRaises(main.HTTPException) as error:
            main.list_services(main.HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=main.create_token(self.employee_id, password_hash),
            ))
        self.assertEqual(error.exception.status_code, 403)

    def test_admin_can_create_update_and_delete_services(self):
        created = main.create_service(self.service, self.admin)
        main.update_service(created["id"], self.service, self.admin)
        deleted = main.delete_service(created["id"], self.admin)
        self.assertEqual(deleted["message"], "Servicio eliminado")

    def test_new_employee_gets_full_service_access_by_default(self):
        main.register(main.RegisterRequest(
            firstName="Luis",
            lastName="Nuevo",
            documentType="CC",
            documentNumber="EMPLOYEE-67890",
            address="Carrera de prueba 456",
            phone="3007654321",
            email="new-employee@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))
        connection = main.get_database()
        another_employee_id = connection.execute(
            "SELECT id FROM users WHERE email = ?",
            ("new-employee@example.test",),
        ).fetchone()["id"]
        connection.close()

        main.update_user(
            another_employee_id,
            main.UserUpdate(role="editor"),
            self.admin,
        )
        connection = main.get_database()
        permissions = main.get_user_service_permissions(connection, another_employee_id)
        connection.close()
        self.assertEqual(set(permissions), set(main.SERVICE_PERMISSIONS))

    def test_upload_service_image_saves_supported_local_image(self):
        image_bytes = b"\x89PNG\r\n\x1a\n" + b"test-image-content"
        image_data = "data:image/png;base64," + base64.b64encode(image_bytes).decode()
        with tempfile.TemporaryDirectory() as upload_dir:
            with patch.object(main, "SERVICE_UPLOAD_DIR", Path(upload_dir)):
                response = main.upload_service_image(
                    main.ServiceImageUploadRequest(imageData=image_data),
                    self.admin,
                )
                image_path = Path(upload_dir) / response["imageUrl"].rsplit("/", 1)[1]
                self.assertEqual(image_path.read_bytes(), image_bytes)
                self.assertTrue(response["imageUrl"].endswith(".png"))

    def test_upload_service_image_rejects_mismatched_format(self):
        image_data = "data:image/png;base64," + base64.b64encode(b"not an image").decode()
        with self.assertRaises(main.HTTPException) as error:
            main.upload_service_image(
                main.ServiceImageUploadRequest(imageData=image_data),
                self.admin,
            )
        self.assertEqual(error.exception.status_code, 400)


if __name__ == "__main__":
    unittest.main()
