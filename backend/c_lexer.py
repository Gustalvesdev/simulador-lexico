from backend.lexer import LexicalError, Token, _is_identifier_part, _is_identifier_start


KEYWORDS = {"int", "if", "else", "while", "for", "return"}
OPERATORS = {
    "=": "OPERADOR_ATRIBUICAO", "+": "OPERADOR_ARITMETICO",
    "-": "OPERADOR_ARITMETICO", "*": "OPERADOR_ARITMETICO",
    "/": "OPERADOR_ARITMETICO", "++": "OPERADOR_INCREMENTO",
    "==": "OPERADOR_COMPARACAO", "<": "OPERADOR_COMPARACAO",
    ">": "OPERADOR_COMPARACAO",
}


def tokenize_c(source: str) -> tuple[list[Token], list[LexicalError]]:
    source = source.replace("\r\n", "\n").replace("\r", "\n")
    tokens: list[Token] = []
    errors: list[LexicalError] = []
    index = 0
    line = column = 1

    def advance() -> None:
        nonlocal index, line, column
        if source[index] == "\n":
            line, column = line + 1, 1
        else:
            column += 1
        index += 1

    def error(start: int, start_line: int, start_column: int, message: str) -> None:
        errors.append({
            "tipo": "ERRO_LEXICO", "lexema": source[start:index],
            "linha": start_line, "coluna": start_column, "mensagem": message,
        })

    while index < len(source):
        char = source[index]
        if char.isspace():
            advance()
            continue
        start, start_line, start_column = index, line, column
        if source.startswith("//", index):
            while index < len(source) and source[index] != "\n":
                advance()
            continue
        if source.startswith("/*", index):
            advance()
            advance()
            while index < len(source) and not source.startswith("*/", index):
                advance()
            if index == len(source):
                error(start, start_line, start_column, "Comentário de bloco sem fechamento.")
            else:
                advance()
                advance()
            continue
        kind = None
        if _is_identifier_start(char):
            advance()
            while index < len(source) and _is_identifier_part(source[index]):
                advance()
            kind = "PALAVRA_RESERVADA" if source[start:index] in KEYWORDS else "IDENTIFICADOR"
        elif "0" <= char <= "9":
            advance()
            while index < len(source) and "0" <= source[index] <= "9":
                advance()
            kind = "LITERAL_INTEIRO"
        elif char == '"':
            advance()
            closed = False
            while index < len(source) and source[index] != "\n":
                if source[index] == '"':
                    advance()
                    closed = True
                    break
                if source[index] == "\\":
                    escape_start, escape_line, escape_column = index, line, column
                    advance()
                    if index < len(source) and source[index] in {'"', "\\"}:
                        advance()
                    else:
                        if index < len(source) and source[index] != "\n":
                            advance()
                        error(escape_start, escape_line, escape_column, "Escape não suportado.")
                else:
                    advance()
            if closed:
                kind = "LITERAL_STRING"
            else:
                error(start, start_line, start_column, "String sem fechamento.")
        elif source[index:index + 2] in OPERATORS:
            kind = OPERATORS[source[index:index + 2]]
            advance()
            advance()
        elif char in OPERATORS:
            kind = OPERATORS[char]
            advance()
        elif char in "(){},;":
            kind = "DELIMITADOR"
            advance()
        else:
            advance()
            error(start, start_line, start_column, f"Caractere não reconhecido: {char!r}.")
        if kind is not None:
            tokens.append({
                "tipo": kind, "lexema": source[start:index],
                "linha": start_line, "coluna": start_column,
            })
    return tokens, errors
