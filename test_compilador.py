import unittest

from backend.app import app


class TestCompilador(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def analisar(self, codigo):
        return self.client.post("/api/analisar", json={"codigo": codigo})

    def test_01_atribuicao_valida(self):
        result = self.analisar("x = 10").get_json()
        self.assertTrue(result["lexico"]["sucesso"])
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertEqual(result["sintatico"]["ast"]["filhos"][0]["tipo"], "ATRIBUICAO")

    def test_02_precedencia_multiplicacao_antes_soma(self):
        result = self.analisar("resultado = 10 + 5 * 2").get_json()
        expression = result["sintatico"]["ast"]["filhos"][0]["filhos"][0]
        self.assertEqual(expression["atributos"]["operador"], "+")
        self.assertEqual(expression["filhos"][1]["atributos"]["operador"], "*")

    def test_03_associatividade_subtracao_esquerda(self):
        result = self.analisar("resultado = 10 - 5 - 2").get_json()
        expression = result["sintatico"]["ast"]["filhos"][0]["filhos"][0]
        self.assertEqual(expression["atributos"]["operador"], "-")
        self.assertEqual(expression["filhos"][0]["atributos"]["operador"], "-")

    def test_04_parenteses_alteram_precedencia(self):
        result = self.analisar("resultado = (10 + 5) * 2").get_json()
        expression = result["sintatico"]["ast"]["filhos"][0]["filhos"][0]
        self.assertEqual(expression["atributos"]["operador"], "*")
        self.assertEqual(expression["filhos"][0]["atributos"]["operador"], "+")

    def test_05_if_else_while_e_print(self):
        code = (
            "x = 2\n"
            "if x > 0:\n"
            "    while x > 0:\n"
            "        print(x)\n"
            "        x = x - 1\n"
            "else:\n"
            '    print("zero")'
        )
        result = self.analisar(code).get_json()
        statements = result["sintatico"]["ast"]["filhos"]
        conditional = statements[1]
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertEqual(conditional["tipo"], "CONDICIONAL")
        self.assertEqual(len(conditional["filhos"]), 3)
        self.assertEqual(conditional["filhos"][1]["filhos"][0]["tipo"], "REPETICAO")

    def test_06_erro_lexico_caractere_desconhecido(self):
        result = self.analisar("x = 1 @ 2").get_json()
        self.assertFalse(result["lexico"]["sucesso"])
        self.assertEqual(result["erros"][0]["lexema"], "@")
        self.assertIsNone(result["sintatico"]["sucesso"])

    def test_07_erro_lexico_string_sem_fechamento(self):
        result = self.analisar('texto = "sem fechamento').get_json()
        self.assertFalse(result["lexico"]["sucesso"])
        self.assertIn("sem fechamento", result["erros"][0]["mensagem"])

    def test_08_erro_sintatico_if_sem_dois_pontos(self):
        result = self.analisar("if x > 10 print(x)").get_json()
        error = result["sintatico"]["erros"][0]
        self.assertFalse(result["sintatico"]["sucesso"])
        self.assertEqual(error["esperado"], [":"])
        self.assertEqual((error["linha"], error["coluna"]), (1, 11))

    def test_09_erro_sintatico_operando_ausente(self):
        result = self.analisar("x = 2 +").get_json()
        error = result["sintatico"]["erros"][0]
        self.assertFalse(result["sintatico"]["sucesso"])
        self.assertIn("expressão", error["mensagem"])

    def test_10_erro_sintatico_parentese_nao_fechado(self):
        result = self.analisar("print(x").get_json()
        error = result["sintatico"]["erros"][0]
        self.assertFalse(result["sintatico"]["sucesso"])
        self.assertIn(")", error["esperado"])

    def test_11_borda_somente_comentario(self):
        response = self.analisar("# comentário sem comandos")
        result = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(result["sintatico"]["sucesso"])
        self.assertEqual(result["sintatico"]["ast"]["filhos"], [])

    def test_12_borda_codigo_vazio_rejeitado(self):
        for code in ("", " \t\n"):
            with self.subTest(code=repr(code)):
                response = self.analisar(code)
                self.assertEqual(response.status_code, 400)
                self.assertIn("Informe um código-fonte", response.get_json()["mensagem"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
