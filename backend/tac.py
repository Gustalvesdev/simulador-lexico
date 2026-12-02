from backend.parser import Node


class UnsupportedTAC(Exception):
    pass


def generate_tac(ast: Node) -> dict[str, object]:
    names: set[str] = set()
    pending = [ast]
    while pending:
        node = pending.pop()
        if "nome" in node["atributos"]:
            names.add(node["atributos"]["nome"])
        pending.extend(node["filhos"])
    lines: list[str] = []
    counter = 0

    def expression(node: Node) -> str:
        nonlocal counter
        if node["tipo"] == "IDENTIFICADOR":
            return node["atributos"]["nome"]
        if node["tipo"] == "LITERAL_INTEIRO":
            return node["atributos"]["valor"]
        if node["tipo"] not in {"OPERACAO_BINARIA", "OPERACAO_UNARIA"}:
            raise UnsupportedTAC(node["tipo"])
        operands = [expression(child) for child in node["filhos"]]
        while f"_t{counter}" in names:
            counter += 1
        temporary = f"_t{counter}"
        counter += 1
        operator = node["atributos"]["operador"]
        value = f"{operator}{operands[0]}" if len(operands) == 1 else f"{operands[0]} {operator} {operands[1]}"
        lines.append(f"{temporary} = {value}")
        return temporary

    try:
        for statement in ast["filhos"]:
            if statement["tipo"] not in {"ATRIBUICAO", "DECLARACAO"} or len(statement["filhos"]) != 1:
                raise UnsupportedTAC(statement["tipo"])
            value = expression(statement["filhos"][0])
            lines.append(f'{statement["atributos"]["nome"]} = {value}')
    except UnsupportedTAC as error:
        return {
            "sucesso": False,
            "instrucoes": [],
            "mensagem": f"TAC não disponível para a construção {error}.",
        }
    return {"sucesso": True, "instrucoes": lines, "mensagem": ""}
