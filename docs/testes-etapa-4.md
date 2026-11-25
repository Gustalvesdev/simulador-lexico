# Registro de testes — etapa 4

## Comandos e resultados

Executados a partir da raiz do projeto, no Windows:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend\tests -v
docker compose up --build -d --wait
docker compose ps
cd frontend
npm test
cd ..
git diff --check
```

- **28 testes Python passaram:** scanner, parser e API, incluindo regressão do
  contrato léxico, precedência, aninhamento, posições, erros e limites.
- **14 testes Playwright passaram** com Chromium contra a aplicação servida
  pelo Docker Compose: interface, AST expansível, erros distintos, preservação
  dos tokens, edição, estados de falha, tamanho de entrada e tela pequena.
- O build dos serviços foi executado e ambos iniciaram; o backend passou no
  healthcheck. Uma requisição de análise via proxy Nginx retornou sucesso
  léxico e sintático e uma AST `PROGRAMA`.
- O código com 10.000 caracteres `x=1` repetido 2.500 vezes foi validado pela
  API e apresentado no navegador com 7.500 tokens e 2.500 comandos na AST.
  O tempo depende do equipamento e do navegador.
- A proteção contra aninhamento excessivo foi verificada também no Python 3.9
  do contêiner: retornou erro didático em vez de interromper o serviço.
- Uma falha inicial de conexão ao Docker ocorreu porque o Docker Desktop estava
  parado; após iniciá-lo, o build, os serviços e os testes de interface
  passaram.

## Limitações da validação

A validação de interface foi automatizada no Chromium; não foram testados
outros navegadores ou leitores de tela reais. O Compose foi reconstruído com
cache disponível, não em outra máquina ou instalação totalmente limpa.
O parser informa apenas o primeiro erro sintático e não realiza análise
semântica. Pesquisa e comparação bibliográfica não foram realizadas nesta
etapa.
