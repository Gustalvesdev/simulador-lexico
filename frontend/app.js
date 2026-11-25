const exemplos = {
    variavel: 'numero = 10\nprint(numero)',
    aritmetica: 'resultado = 10 + 5\nprint(resultado)',
    condicional: 'numero = 3\nif numero > 0:\n    print("positivo")',
};

const formulario = document.querySelector('#formulario');
const editor = document.querySelector('#codigo');
const seletor = document.querySelector('#exemplo');
const botaoEnviar = document.querySelector('#enviar');
const resultado = document.querySelector('#resultado');
const tokensSection = document.querySelector('#tokens-section');
const tokenCounts = document.querySelector('#token-counts');
const tokensBody = document.querySelector('#tokens-body');
const errorsSection = document.querySelector('#errors-section');
const errorsList = document.querySelector('#errors-list');
const syntaxErrorsSection = document.querySelector('#syntax-errors-section');
const syntaxErrorsList = document.querySelector('#syntax-errors-list');
const astSection = document.querySelector('#ast-section');
const astTree = document.querySelector('#ast-tree');
const maxCodeLength = 10000;
let revision = 0;

seletor.addEventListener('change', () => {
    if (exemplos[seletor.value]) {
        revision += 1;
        editor.value = exemplos[seletor.value];
        clearAnalysis();
        resultado.textContent = 'Exemplo carregado. Você pode editá-lo antes de analisar.';
        resultado.dataset.state = 'idle';
    }
});

function clearAnalysis() {
    tokensSection.hidden = true;
    errorsSection.hidden = true;
    syntaxErrorsSection.hidden = true;
    astSection.hidden = true;
    tokenCounts.replaceChildren();
    tokensBody.replaceChildren();
    errorsList.replaceChildren();
    syntaxErrorsList.replaceChildren();
    astTree.replaceChildren();
}

editor.addEventListener('input', () => {
    revision += 1;
    if (!tokensSection.hidden || !errorsSection.hidden || !astSection.hidden
        || !syntaxErrorsSection.hidden || resultado.dataset.state === 'pending') {
        clearAnalysis();
        resultado.textContent = 'Código alterado. Solicite a análise novamente.';
        resultado.dataset.state = 'idle';
    }
});

function isValidToken(token) {
    return token !== null
        && typeof token === 'object'
        && typeof token.tipo === 'string'
        && typeof token.lexema === 'string'
        && Number.isInteger(token.linha)
        && Number.isInteger(token.coluna);
}

function isValidError(error) {
    return isValidToken(error) && typeof error.mensagem === 'string';
}

function addTableCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = String(value);
    row.append(cell);
}

function renderTokens(tokens) {
    const counts = new Map();
    tokens.forEach((token) => counts.set(token.tipo, (counts.get(token.tipo) || 0) + 1));

    counts.forEach((count, type) => {
        const item = document.createElement('li');
        item.textContent = `${type}: ${count}`;
        tokenCounts.append(item);
    });

    if (tokens.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 4;
        cell.textContent = 'Nenhum token encontrado.';
        row.append(cell);
        tokensBody.append(row);
    } else {
        tokens.forEach((token) => {
            const row = document.createElement('tr');
            addTableCell(row, token.tipo);
            addTableCell(row, token.lexema);
            addTableCell(row, token.linha);
            addTableCell(row, token.coluna);
            tokensBody.append(row);
        });
    }

    tokensSection.hidden = false;
}

function renderErrors(errors) {
    errors.forEach((error) => {
        const item = document.createElement('li');
        item.textContent = `Linha ${error.linha}, coluna ${error.coluna}: ${error.mensagem}`;
        errorsList.append(item);
    });
    errorsSection.hidden = errors.length === 0;
}

function isValidSyntaxError(error) {
    return error !== null && typeof error === 'object'
        && error.tipo === 'ERRO_SINTATICO'
        && Number.isInteger(error.linha) && Number.isInteger(error.coluna)
        && typeof error.encontrado === 'string'
        && Array.isArray(error.esperado) && error.esperado.every((item) => typeof item === 'string')
        && typeof error.mensagem === 'string';
}

function isValidAst(root) {
    const pending = [{ node: root, depth: 1 }];
    let count = 0;
    while (pending.length > 0) {
        const { node, depth } = pending.pop();
        count += 1;
        if (count > 20000 || depth > 80 || node === null || typeof node !== 'object'
            || typeof node.tipo !== 'string'
            || !Number.isInteger(node.linha) || !Number.isInteger(node.coluna)
            || !Number.isInteger(node.linha_final) || !Number.isInteger(node.coluna_final)
            || node.atributos === null || typeof node.atributos !== 'object'
            || Array.isArray(node.atributos)
            || !Object.values(node.atributos).every((value) => typeof value === 'string')
            || !Array.isArray(node.filhos)) {
            return false;
        }
        node.filhos.forEach((child) => pending.push({ node: child, depth: depth + 1 }));
    }
    return true;
}

function renderAstNode(node) {
    const item = document.createElement('li');
    const label = [
        node.tipo,
        ...Object.entries(node.atributos).map(([key, value]) => `${key}: ${value}`),
        `linha ${node.linha}, coluna ${node.coluna}`,
    ].join(' — ');
    if (node.filhos.length === 0) {
        item.textContent = label;
    } else {
        const details = document.createElement('details');
        details.open = true;
        const summary = document.createElement('summary');
        summary.textContent = label;
        const children = document.createElement('ul');
        node.filhos.forEach((child) => children.append(renderAstNode(child)));
        details.append(summary, children);
        item.append(details);
    }
    return item;
}

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    clearAnalysis();

    if (!editor.value.trim()) {
        resultado.textContent = 'Informe um código-fonte antes de solicitar a análise.';
        resultado.dataset.state = 'error';
        editor.focus();
        return;
    }
    if (Array.from(editor.value).length > maxCodeLength) {
        resultado.textContent = 'O código-fonte deve ter no máximo 10000 caracteres.';
        resultado.dataset.state = 'error';
        editor.focus();
        return;
    }

    const submittedRevision = revision;
    const codigo = editor.value;
    botaoEnviar.disabled = true;
    resultado.textContent = 'Analisando código...';
    resultado.dataset.state = 'pending';

    try {
        let resposta;
        try {
            resposta = await fetch('/api/analisar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigo }),
            });
        } catch {
            if (submittedRevision !== revision) return;
            resultado.textContent = 'Não foi possível se comunicar com o servidor. Verifique a conexão e tente novamente.';
            resultado.dataset.state = 'error';
            return;
        }
        if (submittedRevision !== revision) return;

        let dados;
        try {
            dados = await resposta.json();
        } catch {
            if (submittedRevision !== revision) return;
            resultado.textContent = 'O servidor retornou uma resposta inválida. Tente novamente.';
            resultado.dataset.state = 'error';
            return;
        }
        if (submittedRevision !== revision) return;

        if (!resposta.ok) {
            resultado.textContent = dados !== null
                && typeof dados === 'object'
                && typeof dados.mensagem === 'string'
                ? dados.mensagem
                : 'Não foi possível processar a solicitação.';
            resultado.dataset.state = 'error';
            return;
        }

        if (
            dados === null
            || typeof dados !== 'object'
            || typeof dados.sucesso !== 'boolean'
            || !Array.isArray(dados.tokens)
            || !dados.tokens.every(isValidToken)
            || !Array.isArray(dados.erros)
            || !dados.erros.every(isValidError)
            || dados.sucesso !== (dados.erros.length === 0)
            || dados.sintatico === null || typeof dados.sintatico !== 'object'
            || !Array.isArray(dados.sintatico.erros)
            || !dados.sintatico.erros.every(isValidSyntaxError)
            || (dados.erros.length > 0 && (
                dados.sintatico.sucesso !== null || dados.sintatico.ast !== null
                || dados.sintatico.erros.length !== 0
            ))
            || (dados.erros.length === 0 && (
                typeof dados.sintatico.sucesso !== 'boolean'
                || dados.sintatico.sucesso !== (dados.sintatico.erros.length === 0)
                || (dados.sintatico.sucesso ? !isValidAst(dados.sintatico.ast) : dados.sintatico.ast !== null)
            ))
        ) {
            resultado.textContent = 'O servidor retornou dados de análise em formato inválido.';
            resultado.dataset.state = 'error';
            return;
        }

        renderTokens(dados.tokens);
        renderErrors(dados.erros);

        if (dados.erros.length > 0) {
            resultado.textContent = `Análise concluída com ${dados.tokens.length} token(s) e ${dados.erros.length} erro(s) léxico(s). Análise sintática não executada.`;
            resultado.dataset.state = 'error';
        } else if (!dados.sintatico.sucesso) {
            dados.sintatico.erros.forEach((error) => {
                const item = document.createElement('li');
                item.textContent = `Linha ${error.linha}, coluna ${error.coluna}: ${error.mensagem}`;
                syntaxErrorsList.append(item);
            });
            syntaxErrorsSection.hidden = false;
            resultado.textContent = `Análise léxica concluída sem erros. A análise sintática encontrou ${dados.sintatico.erros.length} erro(s).`;
            resultado.dataset.state = 'error';
        } else {
            astTree.append(renderAstNode(dados.sintatico.ast));
            astSection.hidden = false;
            resultado.textContent = dados.tokens.length > 0
                ? `Análise concluída sem erros léxicos: ${dados.tokens.length} token(s) identificado(s). Análise sintática concluída com sucesso.`
                : 'Análise concluída sem erros léxicos. Nenhum token foi encontrado. Análise sintática concluída com sucesso.';
            resultado.dataset.state = 'success';
        }
    } finally {
        botaoEnviar.disabled = false;
    }
});
