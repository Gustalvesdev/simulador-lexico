# Gramática do subconjunto de C

Este recorte é didático, não é um compilador C completo. O código não é
executado e nomes e tipos não são verificados semanticamente.

```ebnf
programa       = { funcao | declaracao, ";" }, EOF ;
funcao         = "int", IDENTIFICADOR, "(", [ parametros ], ")", bloco ;
parametros     = "int", IDENTIFICADOR, { ",", "int", IDENTIFICADOR } ;
bloco          = "{", { comando }, "}" ;
comando        = bloco | declaracao, ";" | simples, ";" | retorno, ";"
               | condicional | repeticao | para ;
declaracao     = "int", IDENTIFICADOR, [ "=", expressao ] ;
simples        = IDENTIFICADOR, "=", expressao | expressao ;
retorno        = "return", expressao ;
condicional    = "if", "(", expressao, ")", comando, [ "else", comando ] ;
repeticao      = "while", "(", expressao, ")", comando ;
para           = "for", "(", [ declaracao | simples ], ";",
                 [ expressao ], ";", [ simples ], ")", comando ;
expressao      = soma, [ ( "==" | "<" | ">" ), soma ] ;
soma           = produto, { ( "+" | "-" ), produto } ;
produto        = unario, { ( "*" | "/" ), unario } ;
unario         = ( "+" | "-" ), unario | primario ;
primario       = atomo, { "(", [ argumentos ], ")" }, [ "++" ] ;
atomo          = IDENTIFICADOR | LITERAL_INTEIRO | LITERAL_STRING
               | "(", expressao, ")" ;
argumentos     = expressao, { ",", expressao } ;
```

O incremento `++` é aceito somente após um identificador. Comentários `//` e
`/* ... */` são ignorados. Literais de string aceitam escapes `\"` e `\\`.
Operadores compostos são reconhecidos antes dos seus prefixos. A precedência
decresce de chamadas/incremento e parênteses para unários, multiplicação,
adição e comparação; operadores aritméticos binários associam à esquerda.

Não são suportados diretivas `#include`, ponteiros, tipos além de `int`, floats,
C++, comparações encadeadas ou toda a linguagem C. As posições são 1-based e
finais exclusivas, assim como em Python.

```c
int main() {
    int numero = 0;
    for (numero = 0; numero < 3; numero++) {
        numero = numero + 1;
    }
    return numero;
}
```
