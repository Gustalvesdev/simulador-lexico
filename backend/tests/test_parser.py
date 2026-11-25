import unittest

from backend.lexer import tokenize
from backend.parser import parse


class ParserTestCase(unittest.TestCase):
    def parse_code(self, code):
        tokens, lexical_errors = tokenize(code)
        self.assertEqual(lexical_errors, [])
        return parse(code, tokens)

    def test_precedence_associativity_and_parentheses(self):
        ast, errors = self.parse_code(
            "a = 2 + 3 * 4\nb = 10 - 3 - 2\nc = (10 + 5) * 2"
        )
        self.assertEqual(errors, [])
        first, second, third = [node["filhos"][0] for node in ast["filhos"]]
        self.assertEqual(first["atributos"]["operador"], "+")
        self.assertEqual(first["filhos"][1]["atributos"]["operador"], "*")
        self.assertEqual(second["atributos"]["operador"], "-")
        self.assertEqual(second["filhos"][0]["atributos"]["operador"], "-")
        self.assertEqual(third["atributos"]["operador"], "*")
        self.assertEqual(third["filhos"][0]["atributos"]["operador"], "+")
        self.assertEqual((first["linha"], first["coluna"], first["coluna_final"]), (1, 5, 14))
        product = first["filhos"][1]
        self.assertEqual((product["coluna"], product["coluna_final"]), (9, 14))

    def test_nested_constructs_calls_and_positions(self):
        code = (
            "def mostrar(valor, limite):\n"
            "    while valor > limite:\n"
            "        if valor == 2:\n"
            '            print("dois")\n'
            "        else:\n"
            "            valor = valor - 1\n"
            "mostrar(3, 0)"
        )
        ast, errors = self.parse_code(code)
        self.assertEqual(errors, [])
        function, call = ast["filhos"]
        self.assertEqual(function["tipo"], "FUNCAO")
        self.assertEqual(function["atributos"]["nome"], "mostrar")
        self.assertEqual([n["tipo"] for n in function["filhos"]], ["PARAMETRO", "PARAMETRO", "BLOCO"])
        loop = function["filhos"][-1]["filhos"][0]
        conditional = loop["filhos"][1]["filhos"][0]
        self.assertEqual((loop["tipo"], conditional["tipo"]), ("REPETICAO", "CONDICIONAL"))
        self.assertEqual(len(conditional["filhos"]), 3)
        self.assertEqual((conditional["linha"], conditional["coluna"]), (3, 9))
        self.assertEqual((conditional["linha_final"], conditional["coluna_final"]), (6, 30))
        self.assertEqual(call["filhos"][0]["tipo"], "CHAMADA")

    def test_inline_block_multiline_expression_comments_and_unary(self):
        code = 'if (1 +\n    2) > -3: print("ok") # comentário\n# ignorado\nx = +1'
        ast, errors = self.parse_code(code)
        self.assertEqual(errors, [])
        self.assertEqual([item["tipo"] for item in ast["filhos"]], ["CONDICIONAL", "ATRIBUICAO"])
        self.assertEqual(ast["filhos"][0]["filhos"][0]["filhos"][1]["tipo"], "OPERACAO_UNARIA")

    def test_empty_and_comment_only_program(self):
        for code in ("", "# comentário", "\n  # comentário\n"):
            with self.subTest(code=code):
                ast, errors = self.parse_code(code)
                self.assertEqual(errors, [])
                self.assertEqual(ast["tipo"], "PROGRAMA")
                self.assertEqual(ast["filhos"], [])

    def test_invalid_syntax_reports_expected_found_and_position(self):
        cases = [
            ("if x > 0\n    print(x)", 1, 9, "':'"),
            ("x = 2 +", 1, 8, "expressão"),
            ("else: print(1)", 1, 1, "expressão"),
            ("def if(): print(1)", 1, 5, "nome da função"),
            ("print(1", 1, 8, "')'"),
            ("if x:\nprint(x)", 2, 1, "bloco indentado"),
            ("if x:\n    x = 1\n  x = 2", 3, 3, "indentação"),
            ("if x:\n\tprint(x)", 2, 1, "indentação"),
            ("x = 1 < 2 < 3", 1, 11, "fim do comando"),
        ]
        for code, line, column, message in cases:
            with self.subTest(code=code):
                ast, errors = self.parse_code(code)
                self.assertIsNone(ast)
                self.assertEqual(len(errors), 1)
                self.assertEqual((errors[0]["linha"], errors[0]["coluna"]), (line, column))
                self.assertIn(message, errors[0]["mensagem"])
                self.assertIn("encontrado", errors[0])
                self.assertIsInstance(errors[0]["esperado"], list)

    def test_deep_input_is_reported_instead_of_crashing(self):
        for code in (
            "x = " + "-" * 500 + "1",
            "x = " + "1+" * 500 + "1",
            "x = " + "(" * 500 + "1" + ")" * 500,
        ):
            with self.subTest(code=code[:20]):
                ast, errors = self.parse_code(code)
                self.assertIsNone(ast)
                self.assertIn("limite", errors[0]["mensagem"])


if __name__ == "__main__":
    unittest.main()
