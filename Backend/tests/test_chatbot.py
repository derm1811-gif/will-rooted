import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


class ChatbotTests(unittest.TestCase):
    def test_missing_gemini_key_returns_service_unavailable(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            with self.assertRaises(main.HTTPException) as error:
                main.call_gemini("¿Qué servicios ofrecen?", [], [])
        self.assertEqual(error.exception.status_code, 503)

    def test_chatbot_request_normalizes_message(self):
        request = main.ChatbotRequest(message="  ¿Qué   servicios ofrecen?  ")
        self.assertEqual(request.message, "¿Qué servicios ofrecen?")

    def test_chatbot_request_rejects_blank_message(self):
        with self.assertRaises(ValueError):
            main.ChatbotRequest(message="   ")


if __name__ == "__main__":
    unittest.main()
