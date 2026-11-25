# Gramática do subconjunto Python

O símbolo inicial é `programa`. A notação EBNF usa `{ ... }` para repetição
(zero ou mais), `[ ... ]` para opção e `|` para alternativas.

```ebnf
programa       = { comando }, EOF ;
comando        = comando_simples, NEWLINE | composto ;
comando_simples = IDENTIFICADOR, "=", expressao | expressao ;
composto       = condicional | repeticao | funcao ;
condicional    = "if", expressao, ":", corpo, [ "else", ":", corpo ] ;
repeticao      = "while", expressao, ":", corpo ;
funcao         = "def", IDENTIFICADOR, "(", [ parametros ], ")", ":", corpo ;
parametros     = IDENTIFICADOR, { ",", IDENTIFICADOR } ;
corpo          = comando_simples, NEWLINE
               | NEWLINE, INDENT, comando, { comando }, DEDENT ;
expressao      = soma, [ ( "==" | "<" | ">" ), soma ] ;
soma           = produto, { ( "+" | "-" ), produto } ;
produto        = unario, { ( "*" | "/" ), unario } ;
unario         = ( "+" | "-" ), unario | primario ;
primario       = atomo, { "(", [ argumentos ], ")" } ;
atomo          = IDENTIFICADOR | "print" | LITERAL_INTEIRO | LITERAL_STRING
               | "(", expressao, ")" ;
argumentos     = expressao, { ",", expressao } ;
```

`programa`, `comando`, `comando_simples`, `composto`, `condicional`,
`repeticao`, `funcao`, `parametros`, `corpo`, `expressao`, `soma`, `produto`,
`unario`, `primario`, `atomo` e `argumentos` são não terminais. Os demais
símbolos são terminais:

| Terminais | Categorias produzidas pelo scanner |
| --- | --- |
| `if`, `else`, `while`, `def` | `PALAVRA_RESERVADA` |
| `print` | `FUNCAO_BUILTIN` |
| `IDENTIFICADOR`, `LITERAL_INTEIRO`, `LITERAL_STRING` | Categorias de mesmo nome |
| `=` | `OPERADOR_ATRIBUICAO` |
| `+`, `-`, `*`, `/` | `OPERADOR_ARITMETICO` |
| `==`, `<`, `>` | `OPERADOR_COMPARACAO` |
| `(`, `)`, `:`, `,` | `DELIMITADOR` |
| `NEWLINE`, `INDENT`, `DEDENT`, `EOF` | Marcadores estruturais internos, não exibidos como tokens léxicos |

O scanner mantém as categorias e posições da etapa anterior. Os marcadores
estruturais são derivados da posição dos tokens e do texto original, sem
reinterpretar seus lexemas. Quebras dentro de parênteses não encerram comandos.
Linhas vazias e comentários não alteram a indentação. Use apenas espaços na
indentação; cada bloco indentado deve ter ao menos um comando e os recuos devem
corresponder a um nível aberto. A última linha não precisa terminar em quebra.

Da maior para a menor precedência: chamada e parênteses, unários, multiplicação
e divisão, soma e subtração, comparação. Os operadores aritméticos binários
associam à esquerda: `10 - 3 - 2` significa `(10 - 3) - 2`. Uma comparação
por expressão é permitida; comparações encadeadas não fazem parte do recorte.

Exemplos válidos:

```python
resultado = 10 + 5 * 2
if resultado > 0:
    print(resultado)
else:
    print("zero")

def mostrar(valor):
    while valor > 0:
        print(valor)
        valor = valor - 1
```

Exemplos inválidos: `if x > 0` (falta `:` e corpo), `x = 2 +` (falta
operando), `else: print(1)` (não há `if` correspondente) e
`def if(): print(1)` (nome de função deve ser identificador).

Este recorte não é Python completo. Estão fora, entre outros: `return`, `for`,
`elif`, operadores lógicos, ponto e vírgula, números reais, strings com aspas
simples, comparações encadeadas e parâmetros ou argumentos com vírgula final.
Não há execução nem verificação semântica de nomes e tipos; uma chamada
sintaticamente válida não garante que o objeto chamado exista ou seja chamável.
