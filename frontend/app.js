const exemplosPython = {
    variavel: 'numero = 10\nprint(numero)',
    aritmetica: 'resultado = 10 + 5\nprint(resultado)',
    condicional: 'numero = 3\nif numero > 0:\n    print("positivo")',
};
const exemplosC = {
    variavel: 'int main() {\n    int numero = 10;\n    return numero;\n}',
    aritmetica: 'int main() {\n    int resultado = 10 + 5 * 2;\n    return resultado;\n}',
    condicional: 'int main() {\n    int numero = 0;\n    for (numero = 0; numero < 3; numero++) {\n        numero = numero + 1;\n    }\n    return numero;\n}',
};
const desafios = {
    python: [
        { titulo: 'Corrija a atribuição', codigo: 'resultado = 2 +', objetivo: 'Complete a atribuição para somar 2 e 3.', validar: (ast) => {
            const node = ast.filhos[0];
            const expr = node?.filhos[0];
            return ast.filhos.length === 1 && node?.tipo === 'ATRIBUICAO' && node.atributos.nome === 'resultado'
                && expr?.tipo === 'OPERACAO_BINARIA' && expr.atributos.operador === '+'
                && expr.filhos[0]?.atributos.valor === '2' && expr.filhos[1]?.atributos.valor === '3';
        } },
        { titulo: 'Corrija o if', codigo: 'if x > 0\n    print(x)', objetivo: 'Corrija o if mantendo a condição e a chamada print(x).', validar: (ast) => {
            const node = ast.filhos[0];
            const condition = node?.filhos[0];
            const call = node?.filhos[1]?.filhos[0]?.filhos[0];
            return ast.filhos.length === 1 && node?.tipo === 'CONDICIONAL'
                && condition?.tipo === 'COMPARACAO' && condition.atributos.operador === '>'
                && condition.filhos[0]?.atributos.nome === 'x' && condition.filhos[1]?.atributos.valor === '0'
                && call?.tipo === 'CHAMADA' && call.filhos[0]?.atributos.nome === 'print'
                && call.filhos[1]?.atributos.nome === 'x' && call.filhos.length === 2;
        } },
    ],
    c: [
        { titulo: 'Corrija a declaração', codigo: 'int x = 1', objetivo: 'Declare x como int inicializado com 1 e finalize o comando.', validar: (ast) => {
            const node = ast.filhos[0];
            return ast.filhos.length === 1 && node?.tipo === 'DECLARACAO'
                && node.atributos.nome === 'x' && node.filhos[0]?.atributos.valor === '1';
        } },
        { titulo: 'Corrija o incremento', codigo: 'int main() {\n    int x = 0;\n    x+;\n    return 0;\n}', objetivo: 'Dentro de main, corrija o comando para incrementar x com ++.', validar: (ast) => {
            const body = ast.filhos[0]?.filhos.at(-1);
            const expr = body?.filhos[1]?.filhos[0];
            return ast.filhos.length === 1 && ast.filhos[0]?.tipo === 'FUNCAO'
                && ast.filhos[0]?.atributos.nome === 'main'
                && body?.filhos[0]?.tipo === 'DECLARACAO'
                && body.filhos[0].atributos.nome === 'x'
                && body.filhos[1]?.tipo === 'EXPRESSAO'
                && expr?.tipo === 'INCREMENTO' && expr.filhos[0]?.atributos.nome === 'x';
        } },
    ],
};

const formulario = document.querySelector('#formulario');
const editor = document.querySelector('#codigo');
const seletor = document.querySelector('#exemplo');
const linguagem = document.querySelector('#linguagem');
const desafio = document.querySelector('#desafio');
const desafioDescricao = document.querySelector('#desafio-descricao');
const desafioResultado = document.querySelector('#desafio-resultado');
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
const modoLista = document.querySelector('#modo-lista');
const modoDiagrama = document.querySelector('#modo-diagrama');
const diagramArea = document.querySelector('#diagrama-area');
const diagram = document.querySelector('#ast-diagram');
const diagramWarning = document.querySelector('#diagrama-aviso');
const traceSection = document.querySelector('#trace-section');
const tracePrevious = document.querySelector('#trace-anterior');
const traceNext = document.querySelector('#trace-proximo');
const tracePosition = document.querySelector('#trace-posicao');
const traceEvent = document.querySelector('#trace-evento');
const traceWarning = document.querySelector('#trace-aviso');
const tacSection = document.querySelector('#tac-section');
const tacOutput = document.querySelector('#tac-output');
let currentAst = null;
let currentTrace = [];
let traceIndex = 0;
let columnOffsets = [];
let lineOffsets = [];
const maxCodeLength = 10000;
let revision = 0;

seletor.addEventListener('change', () => {
    const exemplos = linguagem.value === 'c' ? exemplosC : exemplosPython;
    if (exemplos[seletor.value]) {
        revision += 1;
        editor.value = exemplos[seletor.value];
        clearAnalysis();
        resultado.textContent = 'Exemplo carregado. Você pode editá-lo antes de analisar.';
        resultado.dataset.state = 'idle';
    }
});

function populateChallenges() {
    desafio.replaceChildren(new Option('Sem desafio', ''));
    desafios[linguagem.value].forEach((item, index) => desafio.add(new Option(item.titulo, String(index))));
    desafioDescricao.textContent = 'Escolha um desafio para carregar o código e a tarefa.';
    desafioResultado.textContent = '';
}

linguagem.addEventListener('change', () => {
    revision += 1;
    clearAnalysis();
    seletor.value = '';
    populateChallenges();
    document.querySelector('#ajuda').textContent = linguagem.value === 'c'
        ? 'Subconjunto C: int, funções, if/else, while, for e ++. Limite: 10.000 caracteres. O código não é executado nem validado semanticamente.'
        : 'Subconjunto Python: atribuições, expressões, chamadas, if/else, while e def. Use espaços para indentar blocos. Limite: 10.000 caracteres. O código não é executado nem validado semanticamente.';
    resultado.textContent = 'Linguagem alterada. O código foi preservado; solicite uma nova análise.';
    resultado.dataset.state = 'idle';
});

desafio.addEventListener('change', () => {
    const item = desafios[linguagem.value][Number(desafio.value)];
    desafioResultado.textContent = '';
    if (desafio.value === '' || !item) {
        desafioDescricao.textContent = 'Escolha um desafio para carregar o código e a tarefa.';
        return;
    }
    editor.value = item.codigo;
    desafioDescricao.textContent = item.objetivo;
    revision += 1;
    clearAnalysis();
    resultado.textContent = 'Desafio carregado. Edite o código e solicite a análise.';
    resultado.dataset.state = 'idle';
});
populateChallenges();

function clearAnalysis() {
    tokensSection.hidden = true;
    errorsSection.hidden = true;
    syntaxErrorsSection.hidden = true;
    astSection.hidden = true;
    traceSection.hidden = true;
    tacSection.hidden = true;
    tokenCounts.replaceChildren();
    tokensBody.replaceChildren();
    errorsList.replaceChildren();
    syntaxErrorsList.replaceChildren();
    astTree.replaceChildren();
    diagram.replaceChildren();
    currentAst = null;
    currentTrace = [];
    desafioResultado.textContent = '';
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
    const sourceLines = editor.value.split('\n');
    let offset = 0;
    columnOffsets = sourceLines.map((line) => {
        const columns = [0];
        for (const character of line) columns.push(columns[columns.length - 1] + character.length);
        return columns;
    });
    lineOffsets = sourceLines.map((line) => {
        const start = offset;
        offset += line.length + 1;
        return start;
    });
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
            const cell = document.createElement('td');
            cell.append(sourceButton(token.lexema, token));
            row.append(cell);
            addTableCell(row, token.linha);
            addTableCell(row, token.coluna);
            tokensBody.append(row);
        });
    }

    tokensSection.hidden = false;
}

function positionOffset(line, column) {
    const columns = columnOffsets[line - 1] || [0];
    return (lineOffsets[line - 1] || 0) + columns[Math.min(column - 1, columns.length - 1)];
}

function sourceRange(item) {
    const start = positionOffset(item.linha, item.coluna);
    const end = item.linha_final !== undefined
        ? positionOffset(item.linha_final, item.coluna_final)
        : start + item.lexema.length;
    return [start, Math.max(start, end)];
}

function selectSource(item) {
    const [start, end] = sourceRange(item);
    document.querySelectorAll('[data-source-start]').forEach((element) => {
        const otherStart = Number(element.dataset.sourceStart);
        const otherEnd = Number(element.dataset.sourceEnd);
        element.classList.toggle('selected-source', otherStart < end && start < otherEnd);
    });
    editor.scrollIntoView({ block: 'center', behavior: 'smooth' });
    editor.focus();
    editor.setSelectionRange(start, end);
}

function markRange(element, item) {
    const [start, end] = sourceRange(item);
    element.dataset.sourceStart = String(start);
    element.dataset.sourceEnd = String(end);
}

function sourceButton(label, item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'source-link';
    button.textContent = label;
    markRange(button, item);
    button.addEventListener('click', () => selectSource(item));
    return button;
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

function isValidTrace(trace) {
    return trace === null || (
        trace !== null && typeof trace === 'object'
        && typeof trace.truncado === 'boolean' && Array.isArray(trace.eventos)
        && trace.eventos.every((event) => event !== null && typeof event === 'object'
            && typeof event.acao === 'string' && typeof event.regra === 'string'
            && typeof event.tipo === 'string' && typeof event.lexema === 'string'
            && Number.isInteger(event.linha) && Number.isInteger(event.coluna))
    );
}

function isValidTac(tac) {
    return tac !== null && typeof tac === 'object' && typeof tac.sucesso === 'boolean'
        && Array.isArray(tac.instrucoes) && tac.instrucoes.every((item) => typeof item === 'string')
        && typeof tac.mensagem === 'string';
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
        item.append(sourceButton(label, node));
    } else {
        const details = document.createElement('details');
        details.open = true;
        const summary = document.createElement('summary');
        summary.textContent = label;
        const select = sourceButton('Selecionar trecho', node);
        const children = document.createElement('ul');
        node.filhos.forEach((child) => children.append(renderAstNode(child)));
        details.append(summary, select, children);
        item.append(details);
    }
    return item;
}

function renderDiagram(root) {
    diagram.replaceChildren();
    const nodes = [];
    const edges = [];
    let nextLeaf = 0;
    function walk(node, depth) {
        const children = node.filhos.map((child) => walk(child, depth + 1));
        const x = children.length ? (children[0].x + children[children.length - 1].x) / 2 : nextLeaf++ * 200 + 100;
        const entry = { node, x, y: depth * 90 + 35 };
        nodes.push(entry);
        children.forEach((child) => edges.push([entry, child]));
        return entry;
    }
    const pending = [root];
    let count = 0;
    while (pending.length) {
        const node = pending.pop();
        count += 1;
        if (count > 200) break;
        pending.push(...node.filhos);
    }
    if (count > 200) {
        diagramWarning.textContent = 'O diagrama aceita até 200 nós. Use a lista para consultar a árvore completa.';
        diagram.setAttribute('width', '0');
        diagram.setAttribute('height', '0');
        return;
    }
    diagramWarning.textContent = 'Selecione um nó para destacar seu trecho no código.';
    walk(root, 0);
    const ns = 'http://www.w3.org/2000/svg';
    diagram.setAttribute('width', String(Math.max(200, nextLeaf * 200)));
    diagram.setAttribute('height', String(Math.max(...nodes.map((node) => node.y)) + 55));
    edges.forEach(([parent, child]) => {
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', parent.x); line.setAttribute('y1', parent.y + 22);
        line.setAttribute('x2', child.x); line.setAttribute('y2', child.y - 22);
        line.setAttribute('stroke', '#526078');
        diagram.append(line);
    });
    nodes.forEach(({ node, x, y }) => {
        const group = document.createElementNS(ns, 'g');
        const label = `${node.tipo}${node.atributos.nome ? `: ${node.atributos.nome}` : ''}${node.atributos.operador ? `: ${node.atributos.operador}` : ''}${node.atributos.valor ? `: ${node.atributos.valor}` : ''}`;
        group.setAttribute('tabindex', '0');
        group.setAttribute('role', 'button');
        group.setAttribute('aria-label', `${label}, linha ${node.linha}, coluna ${node.coluna}`);
        markRange(group, node);
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', x - 90); rect.setAttribute('y', y - 22);
        rect.setAttribute('width', '180'); rect.setAttribute('height', '44'); rect.setAttribute('rx', '6');
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', x); text.setAttribute('y', y + 5);
        text.setAttribute('text-anchor', 'middle');
        text.textContent = label.length > 23 ? `${label.slice(0, 20)}...` : label;
        const title = document.createElementNS(ns, 'title');
        title.textContent = label;
        group.append(title, rect, text);
        group.addEventListener('click', () => selectSource(node));
        group.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectSource(node); }
        });
        diagram.append(group);
    });
}

modoLista.addEventListener('click', () => {
    astTree.hidden = false; diagramArea.hidden = true;
    modoLista.setAttribute('aria-pressed', 'true'); modoDiagrama.setAttribute('aria-pressed', 'false');
});
modoDiagrama.addEventListener('click', () => {
    if (currentAst) renderDiagram(currentAst);
    astTree.hidden = true; diagramArea.hidden = false;
    modoLista.setAttribute('aria-pressed', 'false'); modoDiagrama.setAttribute('aria-pressed', 'true');
});

function showTrace() {
    const event = currentTrace[traceIndex];
    tracePosition.textContent = `${traceIndex + 1} de ${currentTrace.length}`;
    traceEvent.textContent = `${event.acao}: ${event.regra || event.tipo} ${event.lexema || ''} — linha ${event.linha}, coluna ${event.coluna}`;
    tracePrevious.disabled = traceIndex === 0;
    traceNext.disabled = traceIndex === currentTrace.length - 1;
}
tracePrevious.addEventListener('click', () => { traceIndex -= 1; showTrace(); });
traceNext.addEventListener('click', () => { traceIndex += 1; showTrace(); });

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
                body: JSON.stringify({ codigo, linguagem: linguagem.value, rastro: true }),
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
            || !isValidTrace(dados.rastro)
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
                || (dados.sintatico.sucesso && !isValidTac(dados.tac))
            ))
        ) {
            resultado.textContent = 'O servidor retornou dados de análise em formato inválido.';
            resultado.dataset.state = 'error';
            return;
        }

        renderTokens(dados.tokens);
        renderErrors(dados.erros);
        if (dados.rastro && Array.isArray(dados.rastro.eventos) && dados.rastro.eventos.length) {
            currentTrace = dados.rastro.eventos;
            traceIndex = 0;
            traceWarning.textContent = dados.rastro.truncado ? 'Rastro limitado aos primeiros 1000 eventos.' : '';
            traceSection.hidden = false;
            showTrace();
        }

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
            currentAst = dados.sintatico.ast;
            astTree.append(renderAstNode(dados.sintatico.ast));
            if (!diagramArea.hidden) renderDiagram(currentAst);
            astSection.hidden = false;
            if (dados.tac) {
                tacOutput.textContent = dados.tac.sucesso ? dados.tac.instrucoes.join('\n') || 'Nenhuma instrução.' : dados.tac.mensagem;
                tacSection.hidden = false;
            }
            if (desafio.value !== '') {
                const item = desafios[linguagem.value][Number(desafio.value)];
                desafioResultado.textContent = item.validar(currentAst)
                    ? 'Desafio concluído: os critérios foram atendidos.'
                    : 'Código analisado, mas os critérios do desafio ainda não foram atendidos.';
            }
            resultado.textContent = dados.tokens.length > 0
                ? `Análise concluída sem erros léxicos: ${dados.tokens.length} token(s) identificado(s). Análise sintática concluída com sucesso.`
                : 'Análise concluída sem erros léxicos. Nenhum token foi encontrado. Análise sintática concluída com sucesso.';
            resultado.dataset.state = 'success';
        }
        if (desafio.value !== '' && (!dados.sintatico || !dados.sintatico.sucesso)) {
            desafioResultado.textContent = 'Ainda há erro na análise. Revise o código e tente novamente.';
        }
    } finally {
        botaoEnviar.disabled = false;
    }
});
