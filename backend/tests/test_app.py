import unittest
from unittest.mock import patch

from werkzeug.exceptions import InternalServerError

from backend.app import app, erro_interno


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_hello_route_remains_available(self):
        response = self.client.get("/api/hello")

        self.assertEqual(response.status_code, 200)
        self.assertIn("Hello, World!", response.get_json()["message"])

    def test_valid_code_returns_tokenized_result(self):
        response = self.client.post(
            "/api/analisar",
            json={"codigo": "numero = 10"},
        )

        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertEqual(
            {key: result[key] for key in ("sucesso", "tokens", "erros")},
            {
                "sucesso": True,
                "tokens": [
                    {"tipo": "IDENTIFICADOR", "lexema": "numero", "linha": 1, "coluna": 1},
                    {"tipo": "OPERADOR_ATRIBUICAO", "lexema": "=", "linha": 1, "coluna": 8},
                    {"tipo": "LITERAL_INTEIRO", "lexema": "10", "linha": 1, "coluna": 10},
                ],
                "erros": [],
            },
        )
        self.assertEqual(result["lexico"], {key: result[key] for key in ("sucesso", "tokens", "erros")})
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertEqual(result["sintatico"]["ast"]["tipo"], "PROGRAMA")
        self.assertEqual(result["sintatico"]["erros"], [])

    def test_lexical_error_returns_partial_tokens_and_errors(self):
        with patch("backend.app.parse") as parser:
            response = self.client.post(
                "/api/analisar",
                json={"codigo": "valor = 1 @ outro"},
            )
            parser.assert_not_called()

        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertFalse(result["sucesso"])
        self.assertEqual(
            [token["lexema"] for token in result["tokens"]],
            ["valor", "=", "1", "outro"],
        )
        self.assertEqual(
            result["erros"],
            [{
                "tipo": "ERRO_LEXICO",
                "lexema": "@",
                "linha": 1,
                "coluna": 11,
                "mensagem": "Caractere não reconhecido: '@'.",
            }],
        )
        self.assertEqual(result["sintatico"], {"sucesso": None, "ast": None, "erros": []})

    def test_syntax_error_keeps_lexical_success_and_tokens(self):
        response = self.client.post("/api/analisar", json={"codigo": "if x > 0\n    print(x)"})

        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertTrue(result["sucesso"])
        self.assertEqual(result["tokens"], result["lexico"]["tokens"])
        self.assertFalse(result["sintatico"]["sucesso"])
        self.assertIsNone(result["sintatico"]["ast"])
        error = result["sintatico"]["erros"][0]
        self.assertEqual((error["linha"], error["coluna"]), (1, 9))
        self.assertIn(":", error["esperado"])

    def test_code_limit_counts_unicode_characters(self):
        for code, expected_status in (("#" + "😀" * 9999, 200), ("#" + "😀" * 10000, 400)):
            with self.subTest(length=len(code)):
                response = self.client.post("/api/analisar", json={"codigo": code})
                self.assertEqual(response.status_code, expected_status)
                if expected_status == 400:
                    self.assertIn("10000", response.get_json()["mensagem"])

    def test_comment_only_code_produces_empty_program(self):
        response = self.client.post("/api/analisar", json={"codigo": "# comentário"})
        result = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertEqual(result["sintatico"]["ast"]["filhos"], [])

    def test_many_shallow_statements_do_not_exceed_depth_limit(self):
        response = self.client.post("/api/analisar", json={"codigo": "x=1\n" * 2500})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["sintatico"]["sucesso"])
        self.assertEqual(len(response.get_json()["sintatico"]["ast"]["filhos"]), 2500)

    def test_empty_code_is_rejected(self):
        for codigo in ("", " \t\n"):
            with self.subTest(codigo=codigo):
                response = self.client.post("/api/analisar", json={"codigo": codigo})

                self.assertEqual(response.status_code, 400)
                self.assertIn("Informe um código-fonte", response.get_json()["mensagem"])

    def test_missing_or_non_text_code_is_rejected(self):
        for body in ({}, {"codigo": 10}, {"codigo": None}):
            with self.subTest(body=body):
                response = self.client.post("/api/analisar", json=body)

                self.assertEqual(response.status_code, 400)
                self.assertIn("codigo", response.get_json()["mensagem"])

    def test_non_json_and_invalid_json_are_rejected(self):
        non_json = self.client.post("/api/analisar", data="codigo=numero")
        invalid_json = self.client.post(
            "/api/analisar",
            data="{",
            content_type="application/json",
        )

        self.assertEqual(non_json.status_code, 415)
        self.assertEqual(invalid_json.status_code, 400)
        self.assertIn("JSON", invalid_json.get_json()["mensagem"])

    def test_json_with_non_object_body_is_rejected(self):
        response = self.client.post("/api/analisar", json=["numero = 10"])

        self.assertEqual(response.status_code, 400)
        self.assertIn("JSON", response.get_json()["mensagem"])

    def test_internal_error_message_does_not_expose_details(self):
        with app.test_request_context():
            response, status = erro_interno(InternalServerError("internal detail"))

        self.assertEqual(status, 500)
        self.assertEqual(
            response.get_json(),
            {"mensagem": "Ocorreu um erro inesperado no servidor."},
        )


if __name__ == "__main__":
    unittest.main()
