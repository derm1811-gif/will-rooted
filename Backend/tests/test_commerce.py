import asyncio
import json
import os
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from urllib.error import URLError
from unittest.mock import MagicMock, patch

from fastapi import Request as FastAPIRequest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class CommerceTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.stack.enter_context(patch.object(main, "DATABASE", Path(temp_dir.name) / "commerce.sqlite3"))
        self.stack.enter_context(patch.object(main, "DATABASE_URL", ""))
        self.stack.enter_context(patch.dict(os.environ, {
            "ADMIN_EMAIL": "",
            "ADMIN_PASSWORD": "",
            "WOMPI_ENV": "sandbox",
            "WOMPI_PRIVATE_KEY": "private-test-key",
            "WOMPI_EVENTS_SECRET": "events-test-secret",
            "FRONTEND_URL": "http://localhost:5173",
            "PAYMENT_MODE": "wompi",
        }))
        main.startup()
        main.register(main.RegisterRequest(
            firstName="Ana",
            lastName="Cliente",
            documentType="CC",
            documentNumber="CLIENT-12345",
            address="Calle de prueba 123",
            phone="3001234567",
            email="client@example.test",
            password="OriginalPass1!",
            dataConsent=True,
        ))
        connection = main.get_database()
        self.user = connection.execute(
            "SELECT * FROM users WHERE email = ?",
            ("client@example.test",),
        ).fetchone()
        connection.close()
        self.admin = {"id": -1, "role": "admin"}
        self.product = main.create_product(main.ProductRequest(
            name="Producto de prueba",
            category="Prueba",
            description="Descripción de producto de prueba.",
            priceCop=12500,
            stock=5,
            imageIndex=0,
        ), self.admin)

    def create_order(self, quantity=2):
        return main.create_order(
            main.OrderCreateRequest(
                customerName="Ana Cliente",
                customerEmail="client@example.test",
                customerPhone="3001234567",
                deliveryAddress="Carrera 10 # 20-30",
                city="Bogotá",
                department="Cundinamarca",
                items=[
                    {
                        "itemType": "product",
                        "itemId": self.product["id"],
                        "quantity": quantity,
                        "unitPriceCop": 1,
                    },
                ],
            ),
            self.user,
        )

    def mock_wompi_response(self, link_id="link-test-123"):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps({
            "data": {"id": link_id},
        }).encode()
        return patch.object(main, "urlopen", return_value=response)

    def start_payment(self, order_id):
        with self.mock_wompi_response():
            return main.start_payment(main.PaymentRequest(orderId=order_id), self.user)

    def signed_event(self, link_id, status, amount_in_cents):
        data = {
            "transaction": {
                "id": "transaction-test-1",
                "status": status,
                "currency": "COP",
                "amount_in_cents": amount_in_cents,
                "payment_link_id": link_id,
            },
        }
        timestamp = 1_800_000_000
        properties = ["transaction.id", "transaction.status", "transaction.amount_in_cents"]
        signed_text = "".join(
            main.nested_event_value(data, property_path)
            for property_path in properties
        ) + str(timestamp) + "events-test-secret"
        checksum = main.hashlib.sha256(signed_text.encode()).hexdigest()
        return {
            "event": "transaction.updated",
            "environment": "test",
            "timestamp": timestamp,
            "data": data,
            "signature": {"properties": properties, "checksum": checksum},
        }

    def send_webhook(self, event, checksum_header=None):
        body = json.dumps(event).encode()
        headers = [(b"content-type", b"application/json")]
        if checksum_header:
            headers.append((b"x-event-checksum", checksum_header.encode()))
        scope = {
            "type": "http",
            "method": "POST",
            "path": "/payments/wompi/webhook",
            "headers": headers,
        }
        sent = False

        async def receive():
            nonlocal sent
            if sent:
                return {"type": "http.request", "body": b"", "more_body": False}
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        return asyncio.run(main.wompi_webhook(FastAPIRequest(scope, receive)))

    def product_stock(self):
        connection = main.get_database()
        row = connection.execute(
            "SELECT stock FROM products WHERE id = ?",
            (self.product["id"],),
        ).fetchone()
        connection.close()
        return row["stock"]

    def test_order_uses_server_price_and_payment_reserves_stock_once(self):
        order = self.create_order()
        self.assertEqual(order["totalCop"], 25000)
        self.assertEqual(self.product_stock(), 5)

        payment = self.start_payment(order["id"])
        self.assertEqual(payment["paymentUrl"], "https://checkout.wompi.co/l/link-test-123")
        self.assertEqual(self.product_stock(), 3)

        repeated_payment = self.start_payment(order["id"])
        self.assertEqual(repeated_payment["paymentUrl"], payment["paymentUrl"])
        self.assertEqual(self.product_stock(), 3)

    def test_simulated_payment_approves_order_without_wompi_and_excludes_revenue(self):
        order = self.create_order()
        with patch.dict(os.environ, {"PAYMENT_MODE": "simulated"}):
            payment = main.start_payment(main.PaymentRequest(orderId=order["id"]), self.user)

        self.assertTrue(payment["simulated"])
        self.assertEqual(payment["paymentStatus"], "APPROVED")
        self.assertEqual(payment["paymentProvider"], "simulated")
        self.assertNotIn("paymentUrl", payment)
        self.assertEqual(self.product_stock(), 3)

        connection = main.get_database()
        saved = connection.execute(
            "SELECT status, payment_status, payment_provider FROM orders WHERE id = ?",
            (order["id"],),
        ).fetchone()
        connection.close()
        self.assertEqual(saved["status"], "confirmed")
        self.assertEqual(saved["payment_status"], "APPROVED")
        self.assertEqual(saved["payment_provider"], "simulated")

        report = main.admin_order_report(user=self.admin)
        self.assertEqual(report["paidOrders"], 1)
        self.assertEqual(report["revenueCop"], 0)

        with patch.dict(os.environ, {"PAYMENT_MODE": "simulated"}):
            with self.assertRaises(main.HTTPException) as error:
                main.start_payment(main.PaymentRequest(orderId=order["id"]), self.user)
        self.assertEqual(error.exception.status_code, 409)

    def test_approved_webhook_confirms_order_and_is_idempotent(self):
        order = self.create_order()
        self.start_payment(order["id"])
        event = self.signed_event("link-test-123", "APPROVED", 2500000)

        result = self.send_webhook(event)
        self.assertEqual(result["message"], "Evento de Wompi procesado")
        self.send_webhook(event)
        self.send_webhook(self.signed_event("link-test-123", "DECLINED", 2500000))

        connection = main.get_database()
        saved = connection.execute(
            "SELECT status, payment_status FROM orders WHERE id = ?",
            (order["id"],),
        ).fetchone()
        payment = connection.execute(
            "SELECT status FROM payments WHERE order_id = ?",
            (order["id"],),
        ).fetchone()
        connection.close()
        self.assertEqual(saved["status"], "confirmed")
        self.assertEqual(saved["payment_status"], "APPROVED")
        self.assertEqual(payment["status"], "APPROVED")
        self.assertEqual(self.product_stock(), 3)

    def test_invalid_webhook_signature_does_not_change_stock_or_order(self):
        order = self.create_order()
        self.start_payment(order["id"])
        event = self.signed_event("link-test-123", "APPROVED", 2500000)
        event["signature"]["checksum"] = "0" * 64

        with self.assertRaises(main.HTTPException) as error:
            self.send_webhook(event)
        self.assertEqual(error.exception.status_code, 401)
        self.assertEqual(self.product_stock(), 3)

        connection = main.get_database()
        saved = connection.execute(
            "SELECT payment_status FROM orders WHERE id = ?",
            (order["id"],),
        ).fetchone()
        connection.close()
        self.assertEqual(saved["payment_status"], "PENDING")

    def test_declined_webhook_releases_stock_once(self):
        order = self.create_order()
        self.start_payment(order["id"])
        event = self.signed_event("link-test-123", "DECLINED", 2500000)

        self.send_webhook(event)
        self.send_webhook(event)

        connection = main.get_database()
        saved = connection.execute(
            "SELECT status, payment_status, inventory_reserved FROM orders WHERE id = ?",
            (order["id"],),
        ).fetchone()
        connection.close()
        self.assertEqual(saved["status"], "cancelled")
        self.assertEqual(saved["payment_status"], "DECLINED")
        self.assertFalse(saved["inventory_reserved"])
        self.assertEqual(self.product_stock(), 5)

    def test_expired_reservation_is_released_before_reusing_payment_link(self):
        order = self.create_order()
        self.start_payment(order["id"])
        connection = main.get_database()
        connection.execute(
            "UPDATE orders SET reservation_expires_at = ? WHERE id = ?",
            ("2000-01-01T00:00:00+00:00", order["id"]),
        )
        connection.commit()
        connection.close()

        with self.assertRaises(main.HTTPException) as error:
            self.start_payment(order["id"])
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(self.product_stock(), 5)

    def test_wompi_connection_failure_releases_inventory(self):
        order = self.create_order()
        with patch.object(main, "urlopen", side_effect=URLError("offline")):
            with self.assertRaises(main.HTTPException) as error:
                main.start_payment(main.PaymentRequest(orderId=order["id"]), self.user)

        self.assertEqual(error.exception.status_code, 502)
        self.assertEqual(self.product_stock(), 5)
        connection = main.get_database()
        saved = connection.execute(
            "SELECT payment_status, status FROM orders WHERE id = ?",
            (order["id"],),
        ).fetchone()
        connection.close()
        self.assertEqual(saved["payment_status"], "ERROR")
        self.assertEqual(saved["status"], "cancelled")

    def test_webhook_rejects_a_mismatched_amount(self):
        order = self.create_order()
        self.start_payment(order["id"])
        event = self.signed_event("link-test-123", "APPROVED", 1)

        with self.assertRaises(main.HTTPException) as error:
            self.send_webhook(event)
        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(self.product_stock(), 3)

    def test_service_without_numeric_price_stays_visible_but_cannot_be_purchased(self):
        created = main.create_service(main.ServiceRequest(
            destination="Destino de prueba",
            category="Naturaleza",
            title="Experiencia por cotizar",
            description="Experiencia para validar la cotización manual.",
            duration="1 día",
            price="Consultar",
            imageIndex=0,
        ), self.admin)

        services = main.list_services(None)
        listed = next(service for service in services if service["id"] == created["id"])
        self.assertIsNone(listed["priceCop"])
        with self.assertRaises(main.HTTPException) as error:
            main.create_order(
                main.OrderCreateRequest(
                    customerName="Ana Cliente",
                    customerEmail="client@example.test",
                    customerPhone="3001234567",
                    items=[
                        main.OrderItemRequest(
                            itemType="service",
                            itemId=created["id"],
                            quantity=1,
                        ),
                    ],
                ),
                self.user,
            )
        self.assertEqual(error.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
