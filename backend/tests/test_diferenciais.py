import unittest

from backend.app import app
from backend.c_lexer import tokenize_c
from backend.c_parser import parse_c
from backend.lexer import tokenize
from backend.parser import parse, parse_traced
from backend.tac import generate_tac


class CTestCase(unittest.TestCase):
    def test_function_for_increment_comments_and_positions(self):
        source = (
            "int main() {\n"
            "    int numero = 0; /* comentario\n       outro */\n"
            "    for (numero = 0; numero < 3; numero++) {\n"
            "        numero = numero + 1; // comentario\n"
            "    }\n"
            "    return numero;\n"
            "}"
        )
        tokens, errors = tokenize_c(source)
        self.assertEqual(errors, [])
        increment = next(token for token in tokens if token["lexema"] == "++")
        self.assertEqual(increment["tipo"], "OPERADOR_INCREMENTO")
        self.assertEqual((increment["linha"], increment["coluna"]), (4, 40))
        ast, errors, _ = parse_c(source, tokens)
        self.assertEqual(errors, [])
        function = ast["filhos"][0]
        self.assertEqual(function["atributos"]["nome"], "main")
        self.assertEqual([n["tipo"] for n in function["filhos"][-1]["filhos"]],
                         ["DECLARACAO", "PARA", "RETORNO"])

    def test_invalid_c_inputs_report_errors(self):
        for source in ("int main() { int x = 1 }", "int main() { return 1;", "int main() { 1++; }", "x++;"):
            with self.subTest(source=source):
                tokens, lex_errors = tokenize_c(source)
                self.assertEqual(lex_errors, [])
                ast, errors, _ = parse_c(source, tokens)
                self.assertIsNone(ast)
                self.assertTrue(errors)
        _, errors = tokenize_c("/* comentario sem fim")
        self.assertIn("sem fechamento", errors[0]["mensagem"])

    def test_if_while_and_function_arguments(self):
        code = "int f(int x) { while (x > 0) { if (x == 2) x++; else x = x - 1; } return f(x); }"
        tokens, errors = tokenize_c(code)
        self.assertEqual(errors, [])
        ast, errors, _ = parse_c(code, tokens)
        self.assertEqual(errors, [])
        self.assertEqual(ast["filhos"][0]["tipo"], "FUNCAO")


class DifferentialsTestCase(unittest.TestCase):
    def test_trace_is_real_and_does_not_change_ast(self):
        code = "x = 2 + 3"
        tokens, _ = tokenize(code)
        ast, errors = parse(code, tokens)
        traced_ast, traced_errors, trace = parse_traced(code, tokens)
        self.assertEqual((ast, errors), (traced_ast, traced_errors))
        self.assertIn("entrada", [event["acao"] for event in trace["eventos"]])
        self.assertIn("3", [event["lexema"] for event in trace["eventos"] if event["acao"] == "consumo"])

    def test_trace_records_failure_and_truncation(self):
        for code, expected in (("x = ", "falha"), ("x=1\n" * 1000, "truncado")):
            tokens, _ = tokenize(code)
            _, errors, trace = parse_traced(code, tokens)
            if expected == "falha":
                self.assertTrue(errors)
                self.assertIn("falha", [e["acao"] for e in trace["eventos"]])
            else:
                self.assertFalse(errors)
                self.assertTrue(trace["truncado"])
                self.assertEqual(len(trace["eventos"]), 1000)

    def test_tac_precedence_collision_and_unsupported(self):
        code = "_t0 = 1\nresultado = 10 + 5 * 2"
        tokens, _ = tokenize(code)
        ast, errors = parse(code, tokens)
        self.assertEqual(errors, [])
        self.assertEqual(generate_tac(ast)["instrucoes"], [
            "_t0 = 1", "_t1 = 5 * 2", "_t2 = 10 + _t1", "resultado = _t2",
        ])
        tokens, _ = tokenize("x = 2\nprint(x)")
        ast, _ = parse("x = 2\nprint(x)", tokens)
        result = generate_tac(ast)
        self.assertFalse(result["sucesso"])
        self.assertEqual(result["instrucoes"], [])
        tokens, _ = tokenize_c("int x = 2 + 3;")
        ast, errors, _ = parse_c("int x = 2 + 3;", tokens)
        self.assertEqual(errors, [])
        self.assertEqual(generate_tac(ast)["instrucoes"], ["_t0 = 2 + 3", "x = _t0"])

    def test_api_language_selection_and_trace(self):
        client = app.test_client()
        response = client.post("/api/analisar", json={
            "codigo": "int main() { int x = 0; x++; return x; }",
            "linguagem": "c", "rastro": True,
        })
        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertTrue(result["rastro"]["eventos"])
        self.assertFalse(result["tac"]["sucesso"])
        for language in ("cpp", None, ["c"]):
            self.assertEqual(client.post("/api/analisar", json={"codigo": "x", "linguagem": language}).status_code, 400)
        self.assertEqual(client.post("/api/analisar", json={"codigo": "x", "rastro": "sim"}).status_code, 400)

    def test_public_page_static_and_request_limit(self):
        client = app.test_client()
        for path in ("/", "/app.js"):
            response = client.get(path)
            self.assertEqual(response.status_code, 200)
            response.close()
        response = client.post("/api/analisar", data=b"x" * 150001, content_type="application/json")
        self.assertEqual(response.status_code, 413)
        self.assertIn("limite", response.get_json()["mensagem"])

    def test_empty_for_sections_are_zero_length(self):
        code = "int main() { for (;;) { x++; } return 0; }"
        tokens, errors = tokenize_c(code)
        self.assertEqual(errors, [])
        ast, errors, _ = parse_c(code, tokens)
        self.assertEqual(errors, [])
        loop = ast["filhos"][0]["filhos"][0]["filhos"][0]
        for part in loop["filhos"][:3]:
            self.assertEqual((part["linha"], part["coluna"]), (part["linha_final"], part["coluna_final"]))


if __name__ == "__main__":
    unittest.main()
