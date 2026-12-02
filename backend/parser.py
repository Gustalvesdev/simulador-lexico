from __future__ import annotations

from contextlib import contextmanager
from functools import wraps
from typing import Iterator, TypedDict

from backend.lexer import Token, structural_tokens


class Node(TypedDict):
    tipo: str
    linha: int
    coluna: int
    linha_final: int
    coluna_final: int
    atributos: dict[str, str]
    filhos: list[Node]


class SyntaxErrorInfo(TypedDict):
    tipo: str
    linha: int
    coluna: int
    encontrado: str
    esperado: list[str]
    mensagem: str


class ParseError(Exception):
    def __init__(self, info: SyntaxErrorInfo):
        super().__init__(info["mensagem"])
        self.info = info


def traced(method):
    @wraps(method)
    def wrapper(self, *args, **kwargs):
        self.record("entrada", method.__name__)
        try:
            result = method(self, *args, **kwargs)
        except ParseError:
            self.record("falha", method.__name__)
            raise
        self.record("saida", method.__name__)
        return result
    return wrapper


class Parser:
    MAX_DEPTH = 60
    MAX_AST_DEPTH = 80

    def __init__(self, source: str, tokens: list[Token], trace: bool = False):
        self.tokens = structural_tokens(source, tokens)
        self.initialize(trace)

    def initialize(self, trace: bool) -> None:
        self.index = 0
        self.depth = 0
        self.last_real: Token | None = None
        self.node_depths: dict[int, int] = {}
        self.trace_enabled = trace
        self.events: list[dict[str, object]] = []
        self.trace_truncated = False

    def record(self, action: str, rule: str, token: Token | None = None) -> None:
        if not self.trace_enabled:
            return
        if len(self.events) >= 1000:
            self.trace_truncated = True
            return
        token = token or self.current
        self.events.append({
            "acao": action, "regra": rule, "tipo": token["tipo"],
            "lexema": token["lexema"], "linha": token["linha"], "coluna": token["coluna"],
        })

    @property
    def current(self) -> Token:
        return self.tokens[self.index]

    def fail(self, expected: list[str], explanation: str) -> None:
        token = self.current
        labels = {
            "EOF": "fim do código",
            "NEWLINE": "fim da linha",
            "INDENT": "indentação",
            "DEDENT": "fim do bloco",
            "INDENTACAO_INVALIDA": "indentação inválida",
        }
        found = labels.get(token["tipo"], repr(token["lexema"]))
        if token["tipo"] == "INDENTACAO_INVALIDA":
            explanation = "Use espaços na indentação e retorne a um nível de recuo já aberto"
        message = f"{explanation}; encontrado {found}."
        raise ParseError({
            "tipo": "ERRO_SINTATICO",
            "linha": token["linha"],
            "coluna": token["coluna"],
            "encontrado": found,
            "esperado": expected,
            "mensagem": message,
        })

    @contextmanager
    def guard(self) -> Iterator[None]:
        self.depth += 1
        try:
            if self.depth > self.MAX_DEPTH:
                self.fail([], "A construção ultrapassa o limite de aninhamento do analisador")
            yield
        finally:
            self.depth -= 1

    def consume(self) -> Token:
        token = self.current
        self.record("consumo", "", token)
        self.index += 1
        if token["tipo"] not in {"NEWLINE", "INDENT", "DEDENT", "EOF", "INDENTACAO_INVALIDA"}:
            self.last_real = token
        return token

    def expect(self, value: str, explanation: str) -> Token:
        if self.current["lexema"] != value or not value:
            self.fail([value], explanation)
        return self.consume()

    def expect_type(self, kind: str, label: str, explanation: str) -> Token:
        if self.current["tipo"] != kind:
            self.fail([label], explanation)
        return self.consume()

    def node(
        self,
        kind: str,
        start: Token,
        children: list[Node] | None = None,
        attributes: dict[str, str] | None = None,
    ) -> Node:
        children = children or []
        node_depth = 1 + max((self.node_depths[id(child)] for child in children), default=0)
        if node_depth > self.MAX_AST_DEPTH:
            self.fail([], "A árvore ultrapassa o limite de profundidade do analisador")
        end = self.last_real or start
        result: Node = {
            "tipo": kind,
            "linha": start["linha"],
            "coluna": start["coluna"],
            "linha_final": end["linha"],
            "coluna_final": end["coluna"] + len(end["lexema"]),
            "atributos": attributes or {},
            "filhos": children,
        }
        self.node_depths[id(result)] = node_depth
        return result

    @traced
    def parse(self) -> Node:
        start = self.current
        statements = []
        while self.current["tipo"] != "EOF":
            statements.append(self.statement())
        return self.node("PROGRAMA", start, statements)

    @traced
    def statement(self) -> Node:
        with self.guard():
            if self.current["lexema"] == "if":
                return self.conditional()
            if self.current["lexema"] == "while":
                return self.loop()
            if self.current["lexema"] == "def":
                return self.function()
            result = self.simple_statement()
            self.expect_type("NEWLINE", "fim da linha", "Era esperado o fim do comando")
            return result

    def simple_statement(self) -> Node:
        start = self.current
        if (
            start["tipo"] == "IDENTIFICADOR"
            and self.tokens[self.index + 1]["lexema"] == "="
        ):
            name = self.consume()
            self.consume()
            value = self.expression()
            return self.node("ATRIBUICAO", start, [value], {"nome": name["lexema"]})
        expression = self.expression()
        return self.node("EXPRESSAO", start, [expression])

    def suite(self) -> Node:
        if self.current["tipo"] != "NEWLINE":
            start = self.current
            statement = self.simple_statement()
            self.expect_type("NEWLINE", "fim da linha", "Era esperado o fim do comando")
            return self.node("BLOCO", start, [statement])
        self.consume()
        self.expect_type("INDENT", "bloco indentado", "Era esperado um bloco indentado após ':'")
        start = self.current
        statements = []
        while self.current["tipo"] not in {"DEDENT", "EOF"}:
            statements.append(self.statement())
        if not statements:
            self.fail(["comando"], "Era esperado ao menos um comando no bloco")
        self.expect_type("DEDENT", "fim do bloco", "Era esperado o fim do bloco")
        return self.node("BLOCO", start, statements)

    @traced
    def conditional(self) -> Node:
        start = self.consume()
        condition = self.expression()
        self.expect(":", "Era esperado ':' após a condição do if")
        children = [condition, self.suite()]
        if self.current["lexema"] == "else":
            self.consume()
            self.expect(":", "Era esperado ':' após else")
            children.append(self.suite())
        return self.node("CONDICIONAL", start, children)

    @traced
    def loop(self) -> Node:
        start = self.consume()
        condition = self.expression()
        self.expect(":", "Era esperado ':' após a condição do while")
        return self.node("REPETICAO", start, [condition, self.suite()])

    @traced
    def function(self) -> Node:
        start = self.consume()
        name = self.expect_type("IDENTIFICADOR", "identificador", "Era esperado o nome da função")
        self.expect("(", "Era esperado '(' após o nome da função")
        parameters = []
        if self.current["lexema"] != ")":
            while True:
                parameter = self.expect_type(
                    "IDENTIFICADOR", "identificador", "Era esperado o nome de um parâmetro"
                )
                parameters.append(self.node("PARAMETRO", parameter, attributes={"nome": parameter["lexema"]}))
                if self.current["lexema"] != ",":
                    break
                self.consume()
        self.expect(")", "Era esperado ')' após os parâmetros")
        self.expect(":", "Era esperado ':' após os parâmetros")
        body = self.suite()
        return self.node("FUNCAO", start, parameters + [body], {"nome": name["lexema"]})

    @traced
    def expression(self) -> Node:
        start = self.current
        left = self.sum()
        if self.current["lexema"] in {"==", "<", ">"}:
            operator = self.consume()["lexema"]
            right = self.sum()
            left = self.node("COMPARACAO", start, [left, right], {"operador": operator})
        return left

    @traced
    def sum(self) -> Node:
        start = self.current
        left = self.product()
        while self.current["lexema"] in {"+", "-"}:
            operator = self.consume()["lexema"]
            right = self.product()
            left = self.node("OPERACAO_BINARIA", start, [left, right], {"operador": operator})
        return left

    @traced
    def product(self) -> Node:
        start = self.current
        left = self.unary()
        while self.current["lexema"] in {"*", "/"}:
            operator = self.consume()["lexema"]
            right = self.unary()
            left = self.node("OPERACAO_BINARIA", start, [left, right], {"operador": operator})
        return left

    @traced
    def unary(self) -> Node:
        with self.guard():
            if self.current["lexema"] in {"+", "-"}:
                start = self.consume()
                operand = self.unary()
                return self.node("OPERACAO_UNARIA", start, [operand], {"operador": start["lexema"]})
            return self.primary()

    @traced
    def primary(self) -> Node:
        start = self.current
        if start["tipo"] in {"IDENTIFICADOR", "FUNCAO_BUILTIN"}:
            self.consume()
            result = self.node("IDENTIFICADOR", start, attributes={"nome": start["lexema"]})
        elif start["tipo"] in {"LITERAL_INTEIRO", "LITERAL_STRING"}:
            self.consume()
            result = self.node(start["tipo"], start, attributes={"valor": start["lexema"]})
        elif start["lexema"] == "(":
            with self.guard():
                self.consume()
                result = self.expression()
                self.expect(")", "Era esperado ')' para fechar a expressão")
        else:
            self.fail(
                ["identificador", "inteiro", "string", "("],
                "Era esperada uma expressão",
            )
        while self.current["lexema"] == "(":
            self.consume()
            arguments = []
            if self.current["lexema"] != ")":
                while True:
                    with self.guard():
                        arguments.append(self.expression())
                    if self.current["lexema"] != ",":
                        break
                    self.consume()
            self.expect(")", "Era esperado ')' após os argumentos")
            result = self.node("CHAMADA", start, [result] + arguments)
        return result


def parse(source: str, tokens: list[Token]) -> tuple[Node | None, list[SyntaxErrorInfo]]:
    try:
        return Parser(source, tokens).parse(), []
    except ParseError as error:
        return None, [error.info]


def parse_traced(source: str, tokens: list[Token]):
    parser = Parser(source, tokens, trace=True)
    try:
        ast, errors = parser.parse(), []
    except ParseError as error:
        ast, errors = None, [error.info]
    return ast, errors, {"eventos": parser.events, "truncado": parser.trace_truncated}
