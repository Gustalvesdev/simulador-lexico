# Validação dos diferenciais

## Comandos

```powershell
docker compose up --build -d --wait
.\.venv\Scripts\python.exe -W error::ResourceWarning -m unittest discover -s backend\tests -v
cd frontend
npm test
cd ..
git diff --check
```

Resultado: **37 testes Python e 22 testes Playwright passaram**. O build Docker
Compose iniciou os serviços, com backend saudável. Os testes incluíram regressão
de Python, C com `for` e `++`, seleção de trechos após emoji e em várias linhas,
diagrama, rastro, TAC, desafios, erros e entrada com 10.000 caracteres.

Um contêiner temporário Python 3.9 executou Gunicorn e serviu o frontend e a
API na mesma origem; página e JavaScript retornaram HTTP 200 e uma análise C
retornou AST e rastro. O contêiner temporário foi encerrado após o teste.

Na primeira execução da interface, alguns testes falharam porque a função de
seleção do código ficou no escopo errado. Ela foi movida para o escopo correto
e a suíte foi executada novamente com sucesso. Um limite inicial de tamanho de
requisição rejeitou JSON com caracteres Unicode escapados; o limite de bytes
foi corrigido e os testes de 10.000 caracteres passaram.

## Limitações da validação

O navegador usado foi Chromium automatizado; leitores de tela reais e outros
navegadores não foram testados. O serviço público foi testado localmente, mas
**nenhum link público foi criado ou verificado**: a publicação depende da conta
e autorização do usuário. C é um subconjunto, TAC cobre apenas atribuições e
expressões descritas no README, e a ferramenta não executa código nem faz
análise semântica.
