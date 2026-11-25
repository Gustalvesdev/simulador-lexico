# Etapa 4 — registro técnico para Materiais e Métodos

O protótipo usa scanner manual, parser descendente recursivo manual, backend
Flask, interface HTML/JavaScript e serviços Docker Compose. O corpus de teste
deve incluir programas válidos com precedência, aninhamento, chamadas e blocos,
e entradas inválidas com tokens desconhecidos, operadores sem operando,
estruturas incompletas e indentação inválida. Critérios: resultado esperado,
localização dos erros, coerência da AST com a gramática e manutenção das
funcionalidades léxicas.

```mermaid
flowchart TD
    A[Código digitado] --> B[Validação da entrada]
    B --> C[Análise léxica: tokens e erros]
    C --> D{Há erro léxico?}
    D -- Sim --> F[Apresentar tokens e erros léxicos]
    D -- Não --> E[Análise sintática: AST ou erro]
    E --> G[Apresentar tokens e AST ou erro sintático]
    E -. etapa futura .-> H[Análise semântica: não implementada]
    H -. etapa futura .-> G
```

O registro não comprova novidade ou superioridade sobre outras ferramentas.
A pesquisa e a comparação bibliográfica serão realizadas separadamente;
qualquer afirmação de diferencial deve ser sustentada pelas fontes estudadas.
