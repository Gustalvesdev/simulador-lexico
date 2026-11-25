# Simulador Léxico e Sintático — Python

Aplicação educacional que apresenta as primeiras fases de um compilador para um
subconjunto de Python. O scanner identifica tokens; o parser verifica sua
organização e constrói uma árvore sintática abstrata (AST). A aplicação **não
executa o código nem realiza análise semântica**.

## Subconjunto

- Identificadores ASCII, inteiros e strings com aspas duplas (escapes `\"` e
  `\\`); comentários de linha `#` são ignorados.
- `if`, `else`, `while`, `def`; `print` é classificado como função embutida,
  não como palavra reservada.
- Operadores `=`, `+`, `-`, `*`, `/`, `==`, `<`, `>`; delimitadores `(`,
  `)`, `:`, `,`.
- Atribuições simples, expressões, chamadas, `if`/`else`, `while` e funções
  com parâmetros. Blocos podem ser indentados com espaços ou conter comando
  simples na mesma linha após `:`.
- Limite de 10.000 caracteres Unicode por entrada. O parser também limita o
  profundidade interna de análise a 60 e a profundidade da AST a 80 nós; ao
  ultrapassar esses limites, retorna diagnóstico sintático em vez de travar.
  A profundidade interna depende das regras usadas, não apenas dos parênteses.

Não são suportados Python completo, `return`, `for`, `elif`, operadores
lógicos, comparações encadeadas, números reais, strings de aspas simples,
identificadores Unicode ou escapes além dos citados. A indentação de blocos
deve usar espaços; tabulação na indentação é rejeitada pelo parser. O scanner
continua contando um tab como uma coluna em suas posições.

A [gramática formal](docs/gramatica.md) detalha terminais, não terminais,
precedência, associatividade, exemplos e limites.

## Como funciona

O scanner é manual e percorre os caracteres. O parser, também manual, utiliza
descida recursiva: suas funções reconhecem as regras da gramática e montam os
nós da AST. Para blocos, o scanner fornece marcadores estruturais de linha e
indentação ao parser; eles **não alteram a lista pública de tokens**.

Uma AST simplifica a estrutura do programa: não é a lista linear de tokens nem
uma árvore de derivação completa. Por exemplo, em `x = 10 + 5 * 2`, a AST
coloca a multiplicação como filha da adição, pois `*` tem precedência maior.
O parser mostra o primeiro erro sintático encontrado e não tenta recuperar
múltiplos erros. Se houver erro léxico, o parser não é executado.

Tecnologias: Python/Flask no backend, HTML/CSS/JavaScript e Nginx no frontend,
Docker Compose, `unittest` e Playwright. Nenhum gerador de parser é utilizado.

## Executar

Com Docker Desktop e Docker Compose disponíveis, abra o PowerShell na raiz:

```powershell
docker compose up --build -d --wait
```

Abra <http://localhost:8080>, selecione um exemplo ou digite código e clique em
**Solicitar processamento**. Confira a tabela de tokens e expanda ou recolha
os nós da AST. Edite o código e solicite nova análise; o resultado anterior é
limpo. Erros léxicos e sintáticos aparecem separadamente.

Exemplo válido:

```python
numero = 3
if numero > 0:
    print("positivo")
```

Retire `:` da segunda linha e analise novamente: será exibido erro sintático.
Insira `@` no código para observar erro léxico e a análise sintática não
executada. Para encerrar:

```powershell
docker compose down
```

## API

`POST /api/analisar` recebe `{"codigo": "valor = 10"}`. Com entrada válida,
retorna HTTP 200 e os campos:

```json
{
  "sucesso": true,
  "tokens": [
    {"tipo": "IDENTIFICADOR", "lexema": "valor", "linha": 1, "coluna": 1},
    {"tipo": "OPERADOR_ATRIBUICAO", "lexema": "=", "linha": 1, "coluna": 7},
    {"tipo": "LITERAL_INTEIRO", "lexema": "10", "linha": 1, "coluna": 9}
  ],
  "erros": [],
  "lexico": {
    "sucesso": true,
    "tokens": [
      {"tipo": "IDENTIFICADOR", "lexema": "valor", "linha": 1, "coluna": 1},
      {"tipo": "OPERADOR_ATRIBUICAO", "lexema": "=", "linha": 1, "coluna": 7},
      {"tipo": "LITERAL_INTEIRO", "lexema": "10", "linha": 1, "coluna": 9}
    ],
    "erros": []
  },
  "sintatico": {
    "sucesso": true,
    "ast": {
      "tipo": "PROGRAMA", "linha": 1, "coluna": 1,
      "linha_final": 1, "coluna_final": 11, "atributos": {},
      "filhos": [
        {
          "tipo": "ATRIBUICAO", "linha": 1, "coluna": 1,
          "linha_final": 1, "coluna_final": 11, "atributos": {"nome": "valor"},
          "filhos": [
            {
              "tipo": "LITERAL_INTEIRO", "linha": 1, "coluna": 9,
              "linha_final": 1, "coluna_final": 11,
              "atributos": {"valor": "10"}, "filhos": []
            }
          ]
        }
      ]
    },
    "erros": []
  }
}
```

Os campos originais `sucesso`, `tokens` e `erros` mantêm significado **léxico**,
mesmo diante de erro sintático. `lexico` repete esses dados. Quando há erro
léxico, os tokens parciais são preservados e `sintatico` contém `sucesso: null`,
`ast: null` e `erros: []`. Quando há erro sintático, `sintatico.sucesso` é
`false`, `ast` é `null` e `erros` contém o primeiro diagnóstico, com `tipo`,
`linha`, `coluna`, `encontrado`, `esperado` e `mensagem`. Ambos os tipos de erro
de análise retornam HTTP 200.

JSON ausente recebe HTTP 415; JSON inválido, campo ausente/não textual, código
vazio ou entrada acima do limite recebem HTTP 400. `GET /api/hello` continua
disponível. O frontend usa o proxy Nginx em `/api/`.

### Formato da AST

Cada nó contém `tipo`, `atributos`, `filhos`, `linha`, `coluna`, `linha_final`
e `coluna_final`. Posições são 1-based; a posição final é **exclusiva** e
apontada depois do último lexema do nó. Quebras CRLF e CR são normalizadas para
LF na contagem de linhas. Os atributos são textos: `nome` para atribuição,
função, parâmetro ou identificador; `valor` para literal, preservando o lexema
original; `operador` para operações e comparações.

Tipos: `PROGRAMA`, `ATRIBUICAO`, `EXPRESSAO`, `CONDICIONAL`, `REPETICAO`,
`FUNCAO`, `PARAMETRO`, `BLOCO`, `CHAMADA`, `IDENTIFICADOR`,
`LITERAL_INTEIRO`, `LITERAL_STRING`, `OPERACAO_UNARIA`, `OPERACAO_BINARIA` e
`COMPARACAO`. A ordem dos filhos é a ordem da construção: em atribuições, o
valor; em operações, os operandos; em chamadas, o alvo seguido dos argumentos;
em condicionais, condição, bloco e bloco `else` opcional; em laços, condição
e bloco; em funções, parâmetros seguidos do bloco.

## Testes

No PowerShell, na raiz, usando Python com os requisitos do backend instalados:

```powershell
python -m pip install -r backend\requirements.txt
python -m unittest discover -s backend\tests -v
```

Com o ambiente virtual local, se já existir:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend\tests -v
```

Para interface, com Docker Compose em execução e Node.js instalado:

```powershell
cd frontend
npm ci
npx playwright install chromium
npm test
cd ..
```

Os resultados e limitações da validação são registrados em
[testes da etapa 4](docs/testes-etapa-4.md). O registro anterior permanece em
[testes da etapa 3](docs/testes-etapa-3.md). Os métodos e o fluxograma ficam em
[métodos da etapa 4](docs/metodos-etapa-4.md).
