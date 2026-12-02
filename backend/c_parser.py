from backend.lexer import Token
from backend.parser import ParseError, Parser, traced


class CParser(Parser):
    def __init__(self, source: str, tokens: list[Token], trace: bool = False):
        lines = source.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        self.tokens = tokens + [{
            "tipo": "EOF", "lexema": "", "linha": len(lines), "coluna": len(lines[-1]) + 1,
        }]
        self.initialize(trace)

    @traced
    def statement(self):
        with self.guard():
            value = self.current["lexema"]
            if value == "{":
                return self.block()
            if value == "if":
                return self.conditional()
            if value == "while":
                return self.loop()
            if value == "for":
                return self.for_loop()
            if value == "return":
                start = self.consume()
                result = self.node("RETORNO", start, [self.expression()])
            elif value == "int":
                result = self.declaration()
            else:
                result = self.simple_statement()
            self.expect(";", "Era esperado ';' ao final do comando")
            return result

    @traced
    def parse(self):
        start = self.current
        statements = []
        while self.current["tipo"] != "EOF":
            if (self.current["lexema"] == "int"
                    and self.tokens[self.index + 1]["tipo"] == "IDENTIFICADOR"
                    and self.tokens[self.index + 2]["lexema"] == "("):
                statements.append(self.function())
            elif self.current["lexema"] == "int":
                statements.append(self.declaration())
                self.expect(";", "Era esperado ';' após a declaração")
            else:
                self.fail(["int"], "Era esperada uma função ou declaração global")
        return self.node("PROGRAMA", start, statements)

    @traced
    def block(self):
        start = self.expect("{", "Era esperado '{' para iniciar o bloco")
        statements = []
        while self.current["lexema"] != "}" and self.current["tipo"] != "EOF":
            statements.append(self.statement())
        self.expect("}", "Era esperado '}' para fechar o bloco")
        return self.node("BLOCO", start, statements)

    @traced
    def declaration(self):
        start = self.expect("int", "Era esperado 'int'")
        name = self.expect_type("IDENTIFICADOR", "identificador", "Era esperado o nome da variável")
        children = []
        if self.current["lexema"] == "=":
            self.consume()
            children.append(self.expression())
        return self.node("DECLARACAO", start, children, {"nome": name["lexema"], "tipo": "int"})

    @traced
    def function(self):
        start = self.consume()
        name = self.expect_type("IDENTIFICADOR", "identificador", "Era esperado o nome da função")
        self.expect("(", "Era esperado '(' após o nome da função")
        parameters = []
        if self.current["lexema"] != ")":
            while True:
                param_start = self.expect("int", "Era esperado 'int' no parâmetro")
                param = self.expect_type("IDENTIFICADOR", "identificador", "Era esperado o nome do parâmetro")
                parameters.append(self.node("PARAMETRO", param_start, attributes={"nome": param["lexema"], "tipo": "int"}))
                if self.current["lexema"] != ",":
                    break
                self.consume()
        self.expect(")", "Era esperado ')' após os parâmetros")
        body = self.block()
        return self.node("FUNCAO", start, parameters + [body], {"nome": name["lexema"], "tipo": "int"})

    @traced
    def conditional(self):
        start = self.consume()
        self.expect("(", "Era esperado '(' após if")
        condition = self.expression()
        self.expect(")", "Era esperado ')' após a condição")
        children = [condition, self.statement()]
        if self.current["lexema"] == "else":
            self.consume()
            children.append(self.statement())
        return self.node("CONDICIONAL", start, children)

    @traced
    def loop(self):
        start = self.consume()
        self.expect("(", "Era esperado '(' após while")
        condition = self.expression()
        self.expect(")", "Era esperado ')' após a condição")
        return self.node("REPETICAO", start, [condition, self.statement()])

    @traced
    def for_loop(self):
        start = self.consume()
        self.expect("(", "Era esperado '(' após for")
        children = []
        for separator, part in ((";", "inicializacao"), (";", "condicao"), (")", "incremento")):
            part_start = self.current
            content = []
            if self.current["lexema"] != separator:
                if part == "inicializacao" and self.current["lexema"] == "int":
                    content.append(self.declaration())
                elif part == "condicao":
                    content.append(self.expression())
                else:
                    content.append(self.simple_statement())
            if content:
                children.append(self.node("PARTE_FOR", part_start, content, {"parte": part}))
            else:
                empty = self.node("PARTE_FOR", part_start, attributes={"parte": part})
                empty["linha_final"], empty["coluna_final"] = part_start["linha"], part_start["coluna"]
                children.append(empty)
            self.expect(separator, f"Era esperado '{separator}' no for")
        children.append(self.statement())
        return self.node("PARA", start, children)

    @traced
    def primary(self):
        start = self.current
        result = super().primary()
        if self.current["lexema"] == "++":
            if result["tipo"] != "IDENTIFICADOR":
                self.fail(["identificador"], "O incremento exige um identificador")
            self.consume()
            result = self.node("INCREMENTO", start, [result], {"operador": "++"})
        return result


def parse_c(source: str, tokens: list[Token], trace: bool = False):
    parser = CParser(source, tokens, trace)
    try:
        ast, errors = parser.parse(), []
    except ParseError as error:
        ast, errors = None, [error.info]
    return ast, errors, {"eventos": parser.events, "truncado": parser.trace_truncated}
