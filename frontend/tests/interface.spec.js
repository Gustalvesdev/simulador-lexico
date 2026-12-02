const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.goto('/');
});

test('exibe a interface e permite carregar, substituir e editar exemplos', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    const seletor = page.getByLabel('Carregar exemplo');

    await expect(page.getByRole('heading', { name: 'Simulador Léxico — Python e C' })).toBeVisible();
    await expect(seletor.locator('option')).toHaveCount(4);

    await seletor.selectOption('variavel');
    await expect(editor).toHaveValue('numero = 10\nprint(numero)');

    await seletor.selectOption('aritmetica');
    await expect(editor).toHaveValue('resultado = 10 + 5\nprint(resultado)');

    await seletor.selectOption('condicional');
    await expect(editor).toHaveValue('numero = 3\nif numero > 0:\n    print("positivo")');

    await editor.fill('numero = 20');
    await expect(editor).toHaveValue('numero = 20');
});

test('valida conteúdo vazio ou composto apenas por espaços sem chamar a API', async ({ page }) => {
    let chamadas = 0;
    await page.route('**/api/analisar', async (route) => {
        chamadas += 1;
        await route.continue();
    });

    const editor = page.getByLabel('Edite o código antes de enviar');
    const resultado = page.locator('#resultado');

    for (const codigo of ['', ' \n\t ']) {
        await editor.fill(codigo);
        await page.getByRole('button', { name: 'Solicitar processamento' }).click();
        await expect(resultado).toContainText('Informe um código-fonte');
    }

    expect(chamadas).toBe(0);
});

test('envia o texto editado e exibe os tokens recebidos do backend', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await page.getByLabel('Carregar exemplo').selectOption('variavel');
    await editor.fill('valor = 42');

    const responsePromise = page.waitForResponse((response) =>
        response.url().endsWith('/api/analisar') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    const response = await responsePromise;
    expect(response.status()).toBe(200);
    await expect(page.locator('#resultado')).toHaveText(
        'Análise concluída sem erros léxicos: 3 token(s) identificado(s). Análise sintática concluída com sucesso.',
    );
    await expect(page.locator('#tokens-body tr')).toHaveCount(3);
    await expect(page.locator('#tokens-body')).toContainText('IDENTIFICADOR');
    await expect(page.locator('#tokens-body')).toContainText('OPERADOR_ATRIBUICAO');
    await expect(page.locator('#tokens-body')).toContainText('42');
    await expect(page.locator('#token-counts')).toContainText('LITERAL_INTEIRO: 1');
    await expect(page.locator('#errors-section')).toBeHidden();
    await expect(page.locator('#ast-tree')).toContainText('ATRIBUICAO — nome: valor — linha 1, coluna 1');
    await expect(page.locator('#ast-tree')).toContainText('LITERAL_INTEIRO — valor: 42 — linha 1, coluna 9');
    await expect(page.locator('#tokens-body')).toContainText('42');
    const root = page.locator('#ast-tree details').first();
    await root.locator('summary').first().click();
    await expect(root.locator('ul').first()).toBeHidden();
    await root.locator('summary').first().click();
    await expect(root.locator('ul').first()).toBeVisible();
});

test('exibe tokens parciais e erros léxicos com localização', async ({ page }) => {
    await page.getByLabel('Edite o código antes de enviar').fill('valor = 1 @ outro');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#resultado')).toHaveText(
        'Análise concluída com 4 token(s) e 1 erro(s) léxico(s). Análise sintática não executada.',
    );
    await expect(page.locator('#tokens-body')).toContainText('outro');
    await expect(page.locator('#errors-section')).toBeVisible();
    await expect(page.locator('#errors-list')).toHaveText(
        "Linha 1, coluna 11: Caractere não reconhecido: '@'.",
    );
    await expect(page.locator('#ast-section')).toBeHidden();
    await expect(page.locator('#syntax-errors-section')).toBeHidden();
});

test('distingue erro sintático e mantém os tokens reconhecidos', async ({ page }) => {
    await page.getByLabel('Edite o código antes de enviar').fill('if x > 0\n    print(x)');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#tokens-body')).toContainText('if');
    await expect(page.locator('#errors-section')).toBeHidden();
    await expect(page.locator('#syntax-errors-section')).toBeVisible();
    await expect(page.locator('#syntax-errors-list')).toContainText("Linha 1, coluna 9: Era esperado ':'");
    await expect(page.locator('#ast-section')).toBeHidden();
});

test('exibe precedência na AST sem interpretar strings como HTML', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByLabel('Edite o código antes de enviar').fill(
        'resultado = 10 + 5 * 2\ntexto = "<img src=x>"',
    );
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    const ast = page.locator('#ast-tree');
    const addition = ast.locator('details').filter({ has: page.locator('summary', { hasText: 'operador: +' }) }).last();
    await expect(addition.locator('ul').first()).toContainText('operador: *');
    await expect(ast).toContainText('<img src=x>');
    await expect(ast.locator('img')).toHaveCount(0);
    await expect(page.locator('#ast-section')).toBeVisible();
});

test('apresenta programa válido com 10000 caracteres sem travar', async ({ page }) => {
    await page.getByLabel('Edite o código antes de enviar').fill('x=1\n'.repeat(2500));
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#ast-section')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('#resultado')).toContainText('7500 token(s)');
    await expect(page.locator('#ast-tree > li > details > ul > li')).toHaveCount(2500);
});

test('verifica limite de caracteres Unicode antes de chamar a API', async ({ page }) => {
    let chamadas = 0;
    await page.route('**/api/analisar', async (route) => {
        chamadas += 1;
        await route.continue();
    });
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('#' + '😀'.repeat(9999));
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#ast-section')).toBeVisible();
    expect(chamadas).toBe(1);

    await editor.fill('#' + '😀'.repeat(10000));
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#resultado')).toContainText('máximo 10000 caracteres');
    expect(chamadas).toBe(1);
});

test('não exibe resultado antigo se o código for editado durante a requisição', async ({ page }) => {
    let releaseResponse;
    const gate = new Promise((resolve) => { releaseResponse = resolve; });
    let receivedRequest;
    const requestReceived = new Promise((resolve) => { receivedRequest = resolve; });
    await page.route('**/api/analisar', async (route) => {
        receivedRequest();
        await gate;
        await route.continue();
    });
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('valor = 10');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await requestReceived;
    await editor.fill('valor = 20');
    releaseResponse();
    await expect(page.getByRole('button', { name: 'Solicitar processamento' })).toBeEnabled();
    await expect(page.locator('#ast-section')).toBeHidden();
    await expect(page.locator('#resultado')).toHaveText('Código alterado. Solicite a análise novamente.');
});

test('limpa resultados quando o código é editado', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('valor = 10');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#tokens-section')).toBeVisible();

    await editor.fill('valor = 20');
    await expect(page.locator('#tokens-section')).toBeHidden();
    await expect(page.locator('#ast-section')).toBeHidden();
    await expect(page.locator('#resultado')).toHaveText(
        'Código alterado. Solicite a análise novamente.',
    );
});

test('apresenta mensagem de validação devolvida pela API', async ({ page }) => {
    await page.route('**/api/analisar', (route) => route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'O campo codigo é obrigatório.' }),
    }));
    await page.getByLabel('Edite o código antes de enviar').fill('entrada');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#resultado')).toHaveText('O campo codigo é obrigatório.');
});

test('trata formato inesperado de resposta sem travar a interface', async ({ page }) => {
    await page.route('**/api/analisar', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: 'null',
    }));
    await page.getByLabel('Edite o código antes de enviar').fill('entrada');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#resultado')).toHaveText(
        'O servidor retornou dados de análise em formato inválido.',
    );
    await expect(page.getByRole('button', { name: 'Solicitar processamento' })).toBeEnabled();
});

test('trata falha de comunicação sem expor detalhes técnicos', async ({ page }) => {
    await page.route('**/api/analisar', (route) => route.abort());
    await page.getByLabel('Edite o código antes de enviar').fill('entrada');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#resultado')).toHaveText(
        'Não foi possível se comunicar com o servidor. Verifique a conexão e tente novamente.',
    );
    await expect(page.getByRole('button', { name: 'Solicitar processamento' })).toBeEnabled();
});

test('apresenta erro genérico para falha inesperada do servidor', async ({ page }) => {
    await page.route('**/api/analisar', (route) => route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Ocorreu um erro inesperado no servidor.' }),
    }));
    await page.getByLabel('Edite o código antes de enviar').fill('entrada');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();

    await expect(page.locator('#resultado')).toHaveText('Ocorreu um erro inesperado no servidor.');
    await expect(page.locator('#resultado')).not.toContainText('Traceback');
});

test('mantém texto ao trocar linguagem e analisa o exemplo de C', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('texto preservado');
    await page.getByLabel('Linguagem').selectOption('c');
    await expect(editor).toHaveValue('texto preservado');
    await page.getByLabel('Carregar exemplo').selectOption('condicional');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#tokens-body')).toContainText('++');
    await expect(page.locator('#ast-tree')).toContainText('PARA');
    await expect(page.locator('#resultado')).toContainText('Análise sintática concluída com sucesso');
});

test('seleciona trecho correto de token e nó após emoji', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('texto = "😀"\nx = 2 + 3');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await page.locator('#tokens-body').getByRole('button', { name: 'x', exact: true }).click();
    expect(await editor.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))).toBe('x');
    const assignment = page.locator('#ast-tree details').filter({
        has: page.locator('summary', { hasText: 'ATRIBUICAO — nome: x' }),
    }).last();
    await assignment.getByRole('button', { name: 'Selecionar trecho' }).first().click();
    expect(await editor.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))).toBe('x = 2 + 3');
});

test('seleciona token depois de emoji na mesma linha e trecho multilinha', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await page.getByLabel('Linguagem').selectOption('c');
    await editor.fill('int main() {\n  f("😀", 42);\n  return 0;\n}');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await page.locator('#tokens-body').getByRole('button', { name: '42', exact: true }).click();
    expect(await editor.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))).toBe('42');
    const functionNode = page.locator('#ast-tree details').filter({
        has: page.locator('summary', { hasText: 'FUNCAO — nome: main' }),
    }).last();
    await functionNode.getByRole('button', { name: 'Selecionar trecho' }).first().click();
    expect(await editor.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd)))
        .toBe('int main() {\n  f("😀", 42);\n  return 0;\n}');
});

test('diagrama permite selecionar nó e mantém lista como alternativa', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await editor.fill('x = 2 + 3');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await page.getByRole('button', { name: 'Diagrama' }).click();
    await expect(page.locator('#ast-diagram g')).toHaveCount(5);
    await page.locator('#ast-diagram g[aria-label^="ATRIBUICAO"]').click();
    expect(await editor.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))).toBe('x = 2 + 3');
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await expect(page.locator('#ast-tree')).toBeVisible();
});

test('rastro navega e TAC respeita precedência', async ({ page }) => {
    await page.getByLabel('Edite o código antes de enviar').fill('x = 2 + 3 * 4');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#trace-posicao')).toContainText('1 de');
    await page.getByRole('button', { name: 'Próximo' }).click();
    await expect(page.locator('#trace-posicao')).toContainText('2 de');
    await expect(page.locator('#tac-output')).toHaveText('_t0 = 3 * 4\n_t1 = 2 + _t0\nx = _t1');
});

test('desafio rejeita programa válido incorreto e aceita solução', async ({ page }) => {
    const editor = page.getByLabel('Edite o código antes de enviar');
    await page.getByLabel('Escolha um desafio').selectOption('0');
    await editor.fill('resultado = 2 + 4');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#desafio-resultado')).toContainText('ainda não foram atendidos');
    await editor.fill('resultado = 2 + 3');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#desafio-resultado')).toContainText('Desafio concluído');
});

test('desafio em C valida incremento e informa erros', async ({ page }) => {
    await page.getByLabel('Linguagem').selectOption('c');
    await page.getByLabel('Escolha um desafio').selectOption('1');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#desafio-resultado')).toContainText('Ainda há erro');
    await page.getByLabel('Edite o código antes de enviar').fill('int main() {\n    int x = 0;\n    x++;\n    return 0;\n}');
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await expect(page.locator('#desafio-resultado')).toContainText('Desafio concluído');
});

test('diagrama grande informa limite sem apagar a lista', async ({ page }) => {
    await page.getByLabel('Edite o código antes de enviar').fill('x=1\n'.repeat(101));
    await page.getByRole('button', { name: 'Solicitar processamento' }).click();
    await page.getByRole('button', { name: 'Diagrama' }).click();
    await expect(page.locator('#diagrama-aviso')).toContainText('até 200 nós');
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await expect(page.locator('#ast-tree > li > details > ul > li')).toHaveCount(101);
});
