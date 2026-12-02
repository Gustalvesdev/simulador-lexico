from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import InternalServerError

from backend.lexer import tokenize
from backend.parser import parse, parse_traced
from backend.c_lexer import tokenize_c
from backend.c_parser import parse_c
from backend.tac import generate_tac

app = Flask(__name__, static_folder=None)
CORS(app) # Permite que o frontend se comunique com o backend

MAX_CODE_LENGTH = 10000
app.config["MAX_CONTENT_LENGTH"] = 150000
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@app.get("/")
def pagina():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/app.js")
def script():
    return send_from_directory(FRONTEND_DIR, "app.js")


@app.route('/api/hello', methods=['GET'])
def hello():
    return jsonify({"message": "Hello, World! O Backend em Python está rodando e conectado!"})


@app.route('/api/analisar', methods=['POST'])
def analisar():
    if not request.is_json:
        return jsonify({"mensagem": "Envie os dados no formato JSON."}), 415

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        return jsonify({"mensagem": "O corpo da requisição JSON é inválido."}), 400

    codigo = dados.get("codigo")
    if not isinstance(codigo, str):
        return jsonify({"mensagem": "O campo 'codigo' é obrigatório e deve ser texto."}), 400
    if not codigo.strip():
        return jsonify({"mensagem": "Informe um código-fonte antes de solicitar o processamento."}), 400
    if len(codigo) > MAX_CODE_LENGTH:
        return jsonify({"mensagem": f"O código-fonte deve ter no máximo {MAX_CODE_LENGTH} caracteres."}), 400
    linguagem = dados.get("linguagem", "python")
    if linguagem not in ("python", "c"):
        return jsonify({"mensagem": "Linguagem não suportada. Escolha Python ou C."}), 400
    mostrar_rastro = dados.get("rastro", False)
    if not isinstance(mostrar_rastro, bool):
        return jsonify({"mensagem": "O campo 'rastro' deve ser verdadeiro ou falso."}), 400

    tokens, erros = tokenize_c(codigo) if linguagem == "c" else tokenize(codigo)
    rastro = None
    if erros:
        sintatico = {"sucesso": None, "ast": None, "erros": []}
    else:
        if linguagem == "c":
            ast, erros_sintaticos, rastro = parse_c(codigo, tokens, mostrar_rastro)
        elif mostrar_rastro:
            ast, erros_sintaticos, rastro = parse_traced(codigo, tokens)
        else:
            ast, erros_sintaticos = parse(codigo, tokens)
        sintatico = {
            "sucesso": not erros_sintaticos,
            "ast": ast,
            "erros": erros_sintaticos,
        }
    result = {
        "sucesso": not erros,
        "tokens": tokens,
        "erros": erros,
        "lexico": {"sucesso": not erros, "tokens": tokens, "erros": erros},
        "sintatico": sintatico,
    }
    if mostrar_rastro:
        result["rastro"] = rastro
    if not erros and sintatico["sucesso"]:
        result["tac"] = generate_tac(ast)
    return jsonify(result)


@app.errorhandler(InternalServerError)
def erro_interno(_error):
    return jsonify({"mensagem": "Ocorreu um erro inesperado no servidor."}), 500


@app.errorhandler(413)
def corpo_grande(_error):
    return jsonify({"mensagem": "O tamanho da requisição excede o limite permitido."}), 413


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
