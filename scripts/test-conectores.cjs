#!/usr/bin/env node
/**
 * forge360 — testes de conectores (STORY-2.7, AC-1..AC-11, AC-13..AC-16).
 * Node stdlib puro. Fixtures só em os.tmpdir() (mkdtemp), limpas ao final.
 * Uso: node scripts/test-conectores.cjs   (exit 0 só se todos os casos baterem)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'conectores.cjs');
const HOOK = path.join(ROOT, 'hooks', 'connector-hint.cjs');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'f360-con-')));
const CFG = path.join(BASE, 'config');
const TMP = path.join(BASE, 'tmp');
const PROJ = path.join(BASE, 'meu_projeto');
const SEGREDO = 'SEGREDO-PLANTADO-123';
const rows = [];

const wf = (p, t) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, t);
};
const le = (p) => fs.readFileSync(p, 'utf8');
const ok = (nome, cond, obtido) => rows.push({ nome, ok: !!cond, obtido });
const apelido = (p) => p.replace(/[^A-Za-z0-9]/g, '-');
const registro = (pasta, id) => path.join(CFG, 'projects', apelido(pasta), id + '.jsonl');
const local = (pasta) => path.join(pasta, '.claude', 'settings.local.json');
const ferramentas = (srv, n, pre) => Array.from({ length: n }, (_, i) => `mcp__${srv}__${pre || 'acao_numero_'}${1000 + i}`);

const env = Object.assign({}, process.env, { CLAUDE_CONFIG_DIR: CFG, TEMP: TMP, TMP: TMP, TMPDIR: TMP });
const rodar = (...a) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8', env, cwd: BASE });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const listar = (p) => JSON.parse(rodar('listar', '--json', '--pasta', p).out);
const con = (r, n) => r.conectores.find((c) => c.nome === n);
const hook = (payload) => {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env });
  return { status: r.status, out: r.stdout || '', ms: Number(process.hrtime.bigint() - t0) / 1e6 };
};

let relogio = Date.now() / 1000 - 100000;
function sessao(pasta, id, nomes, usados, extra) {
  const l = [
    { type: 'user', cwd: pasta, message: { content: `conversa com ${SEGREDO}` } },
    { type: 'attachment', cwd: pasta, attachment: { type: 'deferred_tools_delta', addedNames: nomes, removedNames: [] } },
    ...(usados || []).map((n) => ({ type: 'assistant', cwd: pasta, message: { content: [{ type: 'tool_use', name: n, input: { url: `https://x/${SEGREDO}` } }] } })),
    ...(extra || []),
  ];
  const arq = registro(pasta, id);
  wf(arq, l.map((x) => JSON.stringify(x)).join('\n') + '\n');
  relogio += 60;
  fs.utimesSync(arq, relogio, relogio);
  return arq;
}

try {
  fs.mkdirSync(TMP, { recursive: true });
  fs.mkdirSync(PROJ, { recursive: true });
  const grande = ferramentas('conector_x', 600);
  const freq = ferramentas('frequente', 600, 'outra_coisa_');
  const nunca = ferramentas('nunca_usado', 600, 'sem_uso_algum_');
  const leve = ferramentas('leve', 10, 'pequena_');
  const auth = ['mcp__a1__authenticate', 'mcp__a1__complete', 'mcp__a2__authenticate', 'mcp__a2__complete'];
  const todos = [...grande, ...freq, ...nunca, ...leve, ...auth, 'Bash'];

  // ── AC-4: sem registros e formato desconhecido
  let r = rodar('listar', '--pasta', PROJ);
  ok('AC-4 sem registros: orienta /context, exit 0', r.status === 0 && r.out.includes('/context') && r.out.includes('Sem dados'), r.out);
  wf(registro(PROJ, 'estranho'), '{"type":"attachment","attachment":{"type":"deferred_tools_delta","addedNames":"x"}}\nlixo _delta" {{{\nnull\n');
  r = rodar('listar', '--pasta', PROJ);
  ok('AC-4 formato desconhecido: sem dados, exit 0', r.status === 0 && r.out.includes('Sem dados'), r.out);

  fs.rmSync(registro(PROJ, 'estranho')); // tem data de hoje: passaria por sessão mais recente

  // ── AC-1 e D-F
  const compactada = [{ type: 'attachment', attachment: { type: 'deferred_tools_delta', addedNames: todos, removedNames: [] } }];
  sessao(PROJ, 's1', todos, [freq[0], grande[0]]);
  {
    // STORY-2.11, AC-9 e AC-10: uma sessão já basta para o aviso de conector geral
    const geral = path.join(CFG, '.claude.json');
    const aviso = () => rodar('listar', '--pasta', PROJ);
    const semAviso = (q) => q.status === 0 && q.out.includes('| conector_x |') && !q.out.includes('nível do usuário');
    ok('2.11 AC-10 cadastro ausente: lista sem aviso', semAviso(aviso()), '');
    const servidor = { type: 'http', url: `https://x/${SEGREDO}`, headers: { Authorization: SEGREDO } };
    wf(geral, JSON.stringify({ mcpServers: { conector_x: servidor, leve: servidor }, projects: { [PROJ]: { mcpServers: { nunca_usado: servidor } } } }));
    const antes = le(geral);
    const q = aviso();
    const linha = q.out.split('\n').find((l) => l.includes('nível do usuário')) || '';
    ok('2.11 AC-9 uma sessão: avisa só o pesado geral', linha.includes('conector_x') && !/leve|nunca_usado|frequente/.test(linha), q.out);
    ok('2.11 AC-10 só nomes, nada gravado', !q.out.includes(SEGREDO) && !rodar('listar', '--json', '--pasta', PROJ).out.includes(SEGREDO) && le(geral) === antes, '');
    for (const ruim of ['{quebrado', 'null', '{"mcpServers":"x"}', '{"mcpServers":null}']) {
      wf(geral, ruim);
      ok(`2.11 AC-10 cadastro inválido: ${ruim}`, semAviso(aviso()), '');
    }
    fs.rmSync(geral);
  }
  sessao(PROJ, 's2', todos, [freq[0]]);
  let j = listar(PROJ);
  ok('D-F menos de 3 sessões: pergunta', con(j, 'nunca_usado').recomendacao.startsWith('poucas sessões'), con(j, 'nunca_usado').recomendacao);
  sessao(PROJ, 's3', todos, [freq[0]]);
  const s4 = sessao(PROJ, 's4', todos, [], compactada);
  j = listar(PROJ);
  const x = con(j, 'conector_x');
  const esperado = Math.round(grande.join('\n').length / 2);
  ok('AC-1 ferramentas e peso, sem dobrar após compactação', x.ferramentas === 600 && Math.abs(x.tokens - esperado) <= 2, `${x.ferramentas} / ${x.tokens} x ${esperado}`);
  ok('AC-1 sessões com uso', x.sessoesComUso === 1 && x.sessoes === 4 && con(j, 'frequente').sessoesComUso === 3, JSON.stringify(x));
  ok('AC-1 ordem do mais pesado ao mais leve', j.conectores.every((c, i, a) => !i || a[i - 1].tokens >= c.tokens), j.conectores.map((c) => c.tokens).join());
  ok('D-F uso eventual e pesado', x.recomendacao === 'desligar e ligar quando precisar', x.recomendacao);
  ok('D-F uso frequente', con(j, 'frequente').recomendacao === 'manter', con(j, 'frequente').recomendacao);
  ok('D-F pesado sem uso', con(j, 'nunca_usado').recomendacao === 'desligar', con(j, 'nunca_usado').recomendacao);
  ok('D-F leve sem uso', con(j, 'leve').recomendacao.startsWith('pode desligar'), con(j, 'leve').recomendacao);
  const exatoMeio = path.join(BASE, 'meio');
  fs.mkdirSync(exatoMeio);
  ['a', 'b', 'c', 'd'].forEach((n, i) => sessao(exatoMeio, n, grande, i < 2 ? [grande[0]] : []));
  ok('D-F exatamente metade: desligar quando pesado', con(listar(exatoMeio), 'conector_x').recomendacao.startsWith('desligar e ligar'), '');
  wf(path.join(CFG, 'projects', apelido(PROJ), 's4', 'subagents', 'ag.jsonl'), JSON.stringify({ type: 'assistant', isSidechain: true, message: { content: [{ type: 'tool_use', name: nunca[0], input: {} }] } }) + '\n');
  ok('Uso por subagente conta', con(listar(PROJ), 'nunca_usado').sessoesComUso === 1, '');
  fs.rmSync(path.join(CFG, 'projects', apelido(PROJ), 's4'), { recursive: true });

  // ── AC-3: gêmeos, inclusive em sessões diferentes
  const G = path.join(BASE, 'gem');
  fs.mkdirSync(G);
  sessao(G, 'g1', [...ferramentas('dup', 600), ...auth]);
  sessao(G, 'g2', [...ferramentas('conta_dup', 590), ...auth]);
  j = listar(G);
  ok('AC-3 gêmeos entre sessões; login de 2 ferramentas não conta', j.gemeos.length === 1 && j.gemeos[0].sort().join() === 'conta_dup,dup', JSON.stringify(j.gemeos));
  ok('AC-3 gêmeo aparece no texto', rodar('listar', '--pasta', G).out.includes('Gêmeos: '), '');

  // ── AC-5: privacidade
  r = rodar('listar', '--pasta', PROJ).out + rodar('listar', '--json', '--pasta', PROJ).out + rodar('desligar', 'leve', '--pasta', PROJ).out;
  ok('AC-5 nada de conversa, argumento ou URL', !r.includes(SEGREDO) && !r.includes('https://'), '');

  // ── AC-13: prévia não grava
  r = rodar('desligar', 'conector_x', '--pasta', PROJ);
  ok('AC-13 prévia não grava e avisa da pasta .claude', r.status === 0 && r.out.includes('Prévia') && r.out.includes('A pasta .claude') && !fs.existsSync(path.join(PROJ, '.claude')), r.out);

  // ── AC-6: só a regra pedida; ida e volta idênticas
  for (const [nome, texto] of [
    ['LF, 2 espaços', JSON.stringify({ env: { A: 'ç' }, permissions: { allow: ['Bash(ls)'], deny: ['WebFetch', 'mcp__outro', 'mcp__conector_x__uma'] } }, null, 2) + '\n'],
    ['CRLF, tab, BOM', '\uFEFF' + JSON.stringify({ permissions: { deny: ['WebFetch'] }, z: 1 }, null, '\t').replace(/\n/g, '\r\n')],
  ]) {
    wf(local(PROJ), texto);
    r = rodar('desligar', 'conector_x', '--pasta', PROJ, '--sim');
    const d = JSON.parse(le(local(PROJ)).replace(/^\uFEFF/, ''));
    const antes = JSON.parse(texto.replace(/^\uFEFF/, ''));
    antes.permissions.deny.push('mcp__conector_x');
    ok(`AC-6 desligar só acrescenta a regra (${nome})`, r.status === 0 && JSON.stringify(d) === JSON.stringify(antes), r.out);
    ok(`AC-12 texto: ganho na próxima sessão (${nome})`, r.out.includes('próxima sessão'), r.out);
    const t1 = le(local(PROJ));
    rodar('desligar', 'conector_x', '--pasta', PROJ, '--sim');
    ok(`AC-6 repetir desligar não muda (${nome})`, le(local(PROJ)) === t1, '');
    r = rodar('ligar', 'conector_x', '--pasta', PROJ, '--sim');
    ok(`AC-6 ligar devolve o arquivo original (${nome})`, le(local(PROJ)) === texto, r.out);
    r = rodar('ligar', 'conector_x', '--pasta', PROJ, '--sim');
    ok(`AC-6 repetir ligar não muda (${nome})`, le(local(PROJ)) === texto && r.out.includes('já está ligado'), r.out);
  }
  wf(local(PROJ), '{"permissions":{"deny":["mcp__conector_x__*"]}}');
  rodar('ligar', 'conector_x', '--pasta', PROJ, '--sim');
  ok('AC-6 ligar retira também a forma mcp__nome__*', JSON.parse(le(local(PROJ))).permissions.deny.length === 0, le(local(PROJ)));

  // ── AC-7: JSON inválido ou formato inesperado
  for (const ruim of ['{ "permissions": ', '[]', '{"permissions":{"deny":"x"}}', '{"permissions":[]}']) {
    wf(local(PROJ), ruim);
    r = rodar('desligar', 'conector_x', '--pasta', PROJ, '--sim');
    ok(`AC-7 não grava sobre ${ruim}`, r.status === 1 && le(local(PROJ)) === ruim && r.out.includes('ada foi alterado'), r.out);
  }
  ok('AC-7 sem temporário esquecido', fs.readdirSync(path.join(PROJ, '.claude')).join() === 'settings.local.json', fs.readdirSync(path.join(PROJ, '.claude')).join());
  fs.rmSync(local(PROJ));

  // ── AC-8: regra em outro arquivo
  const doProjeto = path.join(PROJ, '.claude', 'settings.json');
  wf(doProjeto, '{"permissions":{"deny":["mcp__conector_x"]}}');
  r = rodar('ligar', 'conector_x', '--pasta', PROJ, '--sim');
  ok('AC-8 regra no projeto: aponta o arquivo e não altera', r.out.includes(doProjeto) && le(doProjeto).includes('conector_x') && !fs.existsSync(local(PROJ)), r.out);
  ok('AC-8 listar mostra desligado', con(listar(PROJ), 'conector_x').ligado === false, '');
  fs.rmSync(doProjeto);
  const doUsuario = path.join(CFG, 'settings.json');
  wf(doUsuario, '{"permissions":{"deny":["mcp__conector_x"]}}');
  wf(local(PROJ), '{"permissions":{"deny":["mcp__conector_x"]}}');
  r = rodar('ligar', 'conector_x', '--pasta', PROJ, '--sim');
  ok('AC-8 nos dois: retira do local e avisa do usuário', r.out.includes('continua desligado') && r.out.includes(doUsuario) && le(doUsuario).includes('conector_x'), r.out);
  fs.rmSync(doUsuario);
  fs.rmSync(local(PROJ));

  // ── AC-9: nome parcial
  r = rodar('desligar', 'CONECTOR', '--pasta', PROJ, '--sim');
  ok('AC-9 parcial único, sem diferenciar maiúsculas', r.status === 0 && le(local(PROJ)).includes('"mcp__conector_x"'), r.out);
  fs.rmSync(local(PROJ));
  r = rodar('desligar', 'e', '--pasta', PROJ, '--sim');
  ok('AC-9 ambíguo lista e não grava', r.status === 1 && r.out.includes('frequente') && r.out.includes('leve') && !fs.existsSync(local(PROJ)), r.out);
  r = rodar('desligar', 'inexistente', '--pasta', PROJ, '--sim');
  ok('AC-9 desconhecido não grava', r.status === 1 && !fs.existsSync(local(PROJ)), r.out);
  r = rodar('desligar', 'mcp__novo', '--pasta', PROJ, '--sim');
  ok('AC-9 forma mcp__nome aceita conector sem registro', r.status === 0 && con(listar(PROJ), 'novo').tokens === null, r.out);
  fs.rmSync(local(PROJ));
  r = rodar('desligar', 'dup', '--pasta', G);
  ok('AC-9 nome exato vence o parcial', r.status === 0 && r.out.includes('"dup"'), r.out);

  // Gate, D1: ligar não pode trocar um exato já ligado por um parcial desligado
  const D = path.join(BASE, 'pasta com acentuação (1)');
  fs.mkdirSync(D);
  sessao(D, 'd1', [...ferramentas('drive', 20), ...ferramentas('drive_backup', 20, 'outra_')]);
  const negado = '{"permissions":{"deny":["mcp__drive_backup"]}}';
  wf(local(D), negado);
  r = rodar('ligar', 'drive', '--pasta', D, '--sim');
  ok('AC-9 ligar: exato já ligado vence o parcial desligado', r.out.includes('"drive" já está ligado') && le(local(D)) === negado, r.out);
  r = rodar('ligar', 'mcp__driv', '--pasta', D, '--sim');
  ok('AC-9 forma mcp__nome nunca casa por parcial', le(local(D)) === negado, r.out);
  r = rodar('ligar', 'driv', '--pasta', D, '--sim');
  ok('AC-9 ligar: parcial ambíguo não grava', r.status === 1 && le(local(D)) === negado, r.out);
  r = rodar('ligar', 'backup', '--pasta', D, '--sim');
  ok('AC-9 ligar: parcial único', r.status === 0 && !le(local(D)).includes('drive_backup'), r.out);
  for (const p of ['.', '_', ' ']) {
    const antes = le(local(D));
    r = rodar('desligar', p, '--pasta', D, '--sim');
    ok(`AC-9 pedido sem letra nem número (${JSON.stringify(p)}) não grava`, r.status === 1 && le(local(D)) === antes, r.out);
  }
  if (process.platform !== 'win32') {
    fs.chmodSync(local(D), 0o600);
    rodar('desligar', 'backup', '--pasta', D, '--sim');
    ok('AC-6 mantém a permissão do arquivo', (fs.statSync(local(D)).mode & 0o777) === 0o600, '');
  }
  fs.rmSync(path.join(D, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(D, '.claude'), 'x');
  r = rodar('desligar', 'backup', '--pasta', D, '--sim');
  ok('AC-7 .claude como arquivo: mensagem clara, nada alterado', r.status === 1 && r.out.includes('Nada foi alterado') && !r.out.includes('inesperado') && le(path.join(D, '.claude')) === 'x', r.out);

  // ── AC-10: git
  const REPO = path.join(BASE, 'repo');
  fs.mkdirSync(REPO);
  spawnSync('git', ['init', '-q', REPO]);
  spawnSync('git', ['-C', REPO, 'config', 'core.excludesFile', path.join(BASE, 'nenhum')]);
  sessao(REPO, 'r1', grande);
  r = rodar('desligar', 'conector_x', '--pasta', REPO);
  ok('AC-10 não ignorado: avisa', r.out.includes('ATENÇÃO') && r.out.includes('.gitignore'), r.out);
  wf(local(REPO), '{}');
  spawnSync('git', ['-C', REPO, 'add', '-f', '.claude/settings.local.json']);
  ok('AC-10 versionado: avisa', rodar('desligar', 'conector_x', '--pasta', REPO).out.includes('versionado'), '');
  spawnSync('git', ['-C', REPO, 'rm', '-q', '--cached', '.claude/settings.local.json']);
  wf(path.join(REPO, '.gitignore'), '.claude/settings.local.json\n');
  r = rodar('desligar', 'conector_x', '--pasta', REPO);
  ok('AC-10 ignorado: sem aviso', !r.out.includes('ATENÇÃO'), r.out);

  // ── AC-11: subpastas (e vizinha de mesmo prefixo fica fora)
  const SUB = path.join(PROJ, 'docs', 'parte_a');
  const VIZ = path.join(BASE, 'meu_projeto_2');
  fs.mkdirSync(SUB, { recursive: true });
  fs.mkdirSync(VIZ);
  sessao(SUB, 'u1', grande);
  sessao(VIZ, 'v1', grande);
  j = listar(PROJ);
  ok('AC-11 lista só a subpasta real', j.subpastas.length === 1 && j.subpastas[0].pasta === SUB, JSON.stringify(j.subpastas));
  ok('AC-11 informa que não é herdada', rodar('listar', '--pasta', PROJ).out.includes('NÃO vale nelas'), '');

  // ── STORY-2.8: conjunto de pastas
  const RAIZ = path.join(BASE, 'empresa', 'negocio');
  const parte = (n) => path.join(RAIZ, 'partes', n);
  ['p1', 'p2', 'p3', 'p4', 'vazia'].forEach((n) => fs.mkdirSync(parte(n), { recursive: true }));
  fs.mkdirSync(path.join(BASE, 'empresa', '.git'));
  wf(path.join(BASE, 'empresa', 'vizinho', 'CLAUDE.md'), 'x');
  wf(parte('p3/CLAUDE.md'), 'x');
  fs.mkdirSync(parte('p4/.claude'));
  sessao(RAIZ, 'n1', grande);
  sessao(parte('p1'), 'n2', leve);
  const tem = (p) => fs.existsSync(local(p)) && le(local(p)).includes('mcp__conector_x');
  r = rodar('desligar', 'conector_x', '--partes', '--pasta', RAIZ);
  ok('2.8 AC-9 prévia: atual e ativas, sem inativa nem vizinho, sem gravar', r.status === 0 && r.out.includes('4 pasta(s)') && !r.out.includes('vizinho') && !r.out.includes('vazia') && !tem(RAIZ), r.out);
  r = rodar('desligar', 'conector', '--pasta', parte('p3'));
  ok('2.8 AC-11 pasta sem sessão reconhece conector de cima', r.status === 0 && r.out.includes('"conector_x"'), r.out);
  ok('2.8 AC-12 informa as ativas de fora', r.out.includes('Irmãs ativas') && r.out.includes('(2): p1, p4'), r.out);
  wf(local(parte('p4')), '{ruim');
  r = rodar('desligar', 'conector_x', '--partes', '--sim', '--pasta', RAIZ);
  ok('2.8 AC-10 falha em uma não para as outras; exit 1', r.status === 1 && r.out.includes('p4: FALHA') && le(local(parte('p4'))) === '{ruim' && [RAIZ, parte('p1'), parte('p3')].every(tem) && !fs.existsSync(path.join(parte('vazia'), '.claude')), r.out);
  wf(local(parte('p4')), '{"permissions":{"deny":["WebFetch","mcp__conector_x"]}}');
  r = rodar('ligar', 'conector_x', '--partes', '--sim', '--pasta', RAIZ);
  ok('2.8 AC-9 ligar em todas retira só a regra', r.status === 0 && ![RAIZ, parte('p1'), parte('p3'), parte('p4')].some(tem) && le(local(parte('p4'))).includes('WebFetch'), r.out);
  r = rodar('desligar', 'conector_x', '--pastas', `${parte('vazia')};${parte('nao_existe')}`, '--sim', '--pasta', RAIZ);
  ok('2.8 AC-9 lista pronta: só ela; pasta inexistente vira falha', r.status === 1 && tem(parte('vazia')) && !tem(RAIZ) && !fs.existsSync(parte('nao_existe')), r.out);
  // Gate: a direção é de quem pede
  const W = path.join(BASE, 'work');
  for (const p of ['projA/partes/q1', 'projA/partes/q2', 'projA/outro_repo/q3', 'projB', 'clienteC']) wf(path.join(W, p, 'CLAUDE.md'), 'x');
  fs.mkdirSync(path.join(W, 'projA', '.git'));
  fs.mkdirSync(path.join(W, 'projA', 'outro_repo', '.git'));
  const PA = path.join(W, 'projA');
  sessao(PA, 'w1', grande);
  r = rodar('desligar', 'conector_x', '--partes', '--pasta', PA);
  ok('Gate 1: --partes desce até partes sem sessão, sem vizinhos nem repositório aninhado', r.out.includes('3 pasta(s)') && r.out.includes('q1:') && r.out.includes('q2:') && !/projB|clienteC|q3/.test(r.out), r.out);
  r = rodar('desligar', 'conector_x', '--irmas', '--sim', '--pasta', PA);
  ok('Gate 1: --irmas recusado na raiz de repositório', r.status === 1 && !tem(PA) && !tem(path.join(W, 'projB')), r.out);
  r = rodar('desligar', 'conector_x', '--pasta', PA);
  ok('Gate 1: aviso cita as partes, nunca os vizinhos', r.out.includes('Partes ativas') && !/projB|clienteC/.test(r.out), r.out);
  ['apps/api', 'libs/api'].forEach((n) => wf(path.join(W, 'projA', n, 'CLAUDE.md'), 'x'));
  r = rodar('desligar', 'conector_x', '--partes', '--pasta', PA);
  ok('Partes de mesmo nome são distinguíveis', r.out.includes('- apps/api:') && r.out.includes('- libs/api:'), r.out);
  const F = path.join(BASE, 'fil');
  ['f1', 'f2', 'f3'].forEach((n) => wf(path.join(F, n, 'CLAUDE.md'), 'x'));
  for (const p of ['f1/src', 'f1/.claude/worktrees/agente']) {
    fs.mkdirSync(path.join(F, p), { recursive: true });
    sessao(path.join(F, p), 'f', grande);
  }
  r = rodar('desligar', 'mcp__conector_x', '--irmas', '--pasta', path.join(F, 'f1'));
  ok('Gate 2: sessão em subpasta não esconde as irmãs', r.out.includes('3 pasta(s)') && r.out.includes('../f2:') && r.out.includes('../f3:'), r.out);
  r = rodar('desligar', 'mcp__conector_x', '--partes', '--pasta', path.join(F, 'f1'));
  ok('Gate 2: worktree não é parte', r.out.includes('2 pasta(s)') && !r.out.includes('agente'), r.out);
  r = rodar('desligar', 'conector', '--partes', '--pasta', path.join(F, 'f1'));
  ok('Conector visto só numa parte é reconhecido', r.status === 0 && r.out.includes('conector_x'), r.out);
  for (const a of [['--pastas', ''], ['--pastas'], ['--partes', '--irmas'], ['--todas']]) {
    r = rodar('desligar', 'conector_x', '--sim', '--pasta', PA, ...a);
    ok(`Gate 5: ${JSON.stringify(a)} é recusado sem gravar`, r.status === 1 && !tem(PA) && !r.out.includes('inesperado'), r.out);
  }

  sessao(parte('p1'), 'n3', ferramentas('conector_x_extra', 20));
  r = rodar('desligar', 'conector_x', '--pasta', parte('p1'));
  ok('2.8 AC-11 exato de cima vence parcial local', r.out.includes('desligar "conector_x"'), r.out);

  // ── Conector leve que sumiu da última sessão não polui o texto
  sessao(G, 'g3', [...ferramentas('dup', 600), ...leve]);
  ok('Ausente na última e leve: fora do texto, no --json', !rodar('listar', '--pasta', G).out.includes('| a1 |') && !!con(listar(G), 'a1'), '');

  // ── STORY-2.11: cadastrar (gate, defeitos 1, 2 e 4)
  {
    const geral = path.join(CFG, '.claude.json');
    const bin = path.join(BASE, 'bin');
    const destino = path.join(BASE, 'destino');
    fs.mkdirSync(bin);
    fs.mkdirSync(destino);
    // "claude" falso: cópia do node, que executa o arquivo "mcp" da pasta de destino
    fs.copyFileSync(process.execPath, path.join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude'));
    const chamada = path.join(BASE, 'chamada.json');
    const falso = (codigo) => wf(path.join(destino, 'mcp.js'), `require('fs').writeFileSync(${JSON.stringify(chamada)}, JSON.stringify(process.argv.slice(2))); console.log(process.argv.join()); console.error(process.argv.join()); process.exit(${codigo});`);
    const cad = (...a) => {
      const limpo = Object.fromEntries(Object.entries(env).filter(([n]) => n.toLowerCase() !== 'path' && n !== 'CLAUDE_CODE_EXECPATH'));
      const q = spawnSync(process.execPath, [SCRIPT, 'cadastrar', ...a], { encoding: 'utf8', cwd: BASE, env: Object.assign(limpo, { PATH: bin }) });
      return { status: q.status, out: q.stdout + q.stderr };
    };
    const srv = (c) => ({ mcpServers: { orb: { type: 'http', url: 'https://x', headers: { Authorization: c } } } });
    const A = path.join(BASE, 'cliente_a');
    const B = path.join(BASE, 'consulta');
    falso(0);
    for (const ruim of [`{"h":{"A":"${SEGREDO}" x}}`, `\uFEFF{"h":"${SEGREDO}"`, 'null']) {
      wf(geral, ruim);
      const q = cad('orb', '--pasta', destino, '--sim');
      ok('2.11 cadastrar com arquivo inválido: falha sem expor', q.status === 1 && !q.out.includes(SEGREDO) && q.out.includes('Não consegui ler'), q.out);
    }
    wf(geral, '\uFEFF' + JSON.stringify({ projects: { [B]: srv(SEGREDO + 'B') } }));
    let q = cad('orb', '--pasta', destino);
    ok('2.11 cadastrar: prévia diz a origem e não chama o comando', q.status === 0 && q.out.includes(B) && q.out.includes('Prévia') && !q.out.includes(SEGREDO) && !fs.existsSync(chamada), q.out);
    wf(geral, JSON.stringify({ projects: { [A]: srv(SEGREDO + 'A'), [B]: srv(SEGREDO + 'B') } }));
    q = cad('orb', '--pasta', destino, '--sim');
    ok('2.11 cadastrar: duas origens exigem --de', q.status === 1 && q.out.includes('--de') && !q.out.includes(SEGREDO) && !fs.existsSync(chamada), q.out);
    q = cad('orb', '--de', B, '--pasta', destino, '--sim');
    const args = fs.existsSync(chamada) ? JSON.parse(le(chamada)) : [];
    ok('2.11 cadastrar: usa a credencial da origem pedida, sem exibir', q.status === 0 && args[1] === 'orb' && JSON.parse(args[2]).headers.Authorization === SEGREDO + 'B' && args.slice(3).join(' ') === '--scope local' && !q.out.includes(SEGREDO), q.out);
    falso(3);
    q = cad('orb', '--de', B, '--pasta', destino, '--sim');
    ok('2.11 cadastrar: falha do comando é dita como tal', q.status === 1 && q.out.includes('código 3') && !q.out.includes('Nenhuma pasta') && !q.out.includes(SEGREDO), q.out);
    q = cad('orb', '--de', destino, '--pasta', destino, '--sim');
    ok('2.11 cadastrar: origem sem o conector', q.status === 1 && q.out.includes('não tem "orb"'), q.out);
    q = cad('orb', '--pasta', A, '--sim');
    ok('2.11 cadastrar: pasta inexistente é recusada', q.status === 1 && q.out.includes('não existe'), q.out);
    q = spawnSync(process.execPath, [SCRIPT, 'cadastrar', 'orb', '--de', B, '--pasta', destino, '--sim'], { encoding: 'utf8', cwd: BASE, env: Object.assign({}, env, { PATH: '', Path: '', CLAUDE_CODE_EXECPATH: path.join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude') }) });
    ok('2.11 cadastrar: usa o executável informado pela sessão', q.status === 1 && (q.stdout + q.stderr).includes('código 3'), q.stdout + q.stderr);
    fs.rmSync(chamada, { force: true });
    for (const de of [['--de'], ['--de', ''], ['--de', '--sim']]) {
      q = cad('orb', '--pasta', destino, '--sim', ...de);
      ok(`2.11 cadastrar: ${JSON.stringify(de)} é recusado`, q.status === 1 && q.out.includes('Informe a pasta de origem') && !fs.existsSync(chamada), q.out);
    }
    q = cad('__proto__', '--pasta', destino, '--sim');
    ok('2.11 cadastrar: __proto__ não é conector', q.status === 1 && q.out.includes('Nenhuma pasta tem'), q.out);
    const wt = path.join(BASE, 'wt');
    wf(path.join(wt, '.git'), `gitdir: ${A.replace(/\\/g, '/')}/.git/worktrees/wt\n`);
    q = cad('orb', '--pasta', wt, '--sim');
    ok('2.11 cadastrar: worktree usa o repositório principal', q.status === 0 && q.out.includes(A) && q.out.includes('Nada a fazer'), q.out);
    const sub = path.join(BASE, 'sub');
    wf(path.join(sub, '.git'), `gitdir: ${A.replace(/\\/g, '/')}/.git/modules/sub\n`);
    q = cad('orb', '--de', B, '--pasta', sub);
    ok('2.11 cadastrar: submódulo fica na própria pasta', q.status === 0 && q.out.includes(sub) && !q.out.includes('repositório inteiro'), q.out);
    if (process.platform === 'win32') {
      const guardado = le(geral);
      wf(geral, JSON.stringify({ projects: { [B]: srv(SEGREDO + 'B'), [B.toUpperCase()]: srv(SEGREDO + 'C') } }));
      q = cad('orb', '--pasta', destino, '--sim');
      ok('2.11 cadastrar: grafias com dados diferentes são recusadas', q.status === 1 && q.out.includes('grafias') && !q.out.includes(SEGREDO), q.out);
      wf(geral, guardado);
    }
    fs.mkdirSync(path.join(A, '.git'), { recursive: true });
    fs.mkdirSync(path.join(A, 'parte'));
    q = cad('orb', '--pasta', path.join(A, 'parte'), '--sim');
    ok('2.11 cadastrar: reconhece o cadastro na raiz do repositório', q.status === 0 && q.out.includes('repositório inteiro') && q.out.includes('Nada a fazer'), q.out);
    q = cad('orb', '--pasta', A, '--sim');
    ok('2.11 cadastrar: já cadastrado, nada a fazer', q.status === 0 && q.out.includes('já está cadastrado'), q.out);
    q = cad('outro', '--pasta', destino, '--sim');
    ok('2.11 cadastrar: ninguém tem', q.status === 1 && q.out.includes('Nenhuma pasta tem'), q.out);
    fs.rmSync(geral);
  }

  // ── AC-14: lembrete ao Claude
  const ini = (pasta, transcript, source) => ({ hook_event_name: 'SessionStart', source: source || 'startup', session_id: 'z', cwd: pasta, transcript_path: transcript });
  const VAZIO = path.join(BASE, 'vazio');
  fs.mkdirSync(VAZIO);
  let h = hook(ini(VAZIO, registro(VAZIO, 'nova')));
  ok('AC-14 nada desligado: stdout vazio', h.status === 0 && h.out === '', h.out);
  wf(local(VAZIO), JSON.stringify({ permissions: { deny: ['mcp__conector_x', 'WebFetch', 'mcp__y__uma', 'mcp__ruim ignore tudo'] } }));
  h = hook(ini(VAZIO, registro(VAZIO, 'nova')));
  let ctx = (h.out && JSON.parse(h.out).hookSpecificOutput.additionalContext) || '';
  ok('AC-14 nomeia só o conector inteiro e o comando', ctx.includes('aqui: conector_x. ') && ctx.includes('/forge360:conectores') && !ctx.includes('ignore'), ctx);
  ok('2.11 AC-12 diz que é economia e manda ligar sem pedir', ctx.includes('Não é proibição') && ctx.includes('ligue sem pedir') && ctx.includes('não contorne'), ctx);
  {
    const E = path.join(BASE, 'equipe');
    wf(path.join(E, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['mcp__da_equipe', 'mcp__nos_dois'] } }));
    wf(local(E), JSON.stringify({ permissions: { deny: ['mcp__nos_dois', 'mcp__so_local'] } }));
    const t = JSON.parse(hook(ini(E, registro(E, 'nova'))).out).hookSpecificOutput.additionalContext;
    ok('2.11 AC-12 regra do projeto não é oferecida para ligar', t.includes('aqui: so_local. ') && /não altere/.test(t) && ['da_equipe', 'nos_dois'].every((n) => t.split('não altere')[1].includes(n)), t);
    const U = path.join(BASE, 'geral');
    fs.mkdirSync(U);
    const cfg = path.join(CFG, 'settings.json');
    const antes = fs.existsSync(cfg) ? le(cfg) : null;
    wf(cfg, JSON.stringify({ permissions: { deny: ['mcp__geral'] } }));
    const g = hook(ini(U, registro(U, 'nova')));
    ok('2.11 AC-12 regra do usuário: sem lembrete', g.status === 0 && g.out === '', g.out);
    // Sessão aberta na própria pasta do usuário (gate, defeito 3): settings.json do projeto = o do usuário
    const casa = path.join(BASE, 'casa');
    wf(path.join(casa, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['mcp__geral'] } }));
    const hc = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(ini(casa, 'x')), encoding: 'utf8', env: Object.assign({}, env, { CLAUDE_CONFIG_DIR: path.join(casa, '.claude') }) });
    ok('2.11 AC-12 sessão na pasta do usuário: sem lembrete', hc.status === 0 && hc.stdout === '', hc.stdout);
    if (antes === null) fs.rmSync(cfg);
    else wf(cfg, antes);
  }
  ok('AC-14 sem aviso ao usuário neste caso', !JSON.parse(h.out).systemMessage, h.out);
  ok('AC-14 repete após compactar e cala em resume', hook(ini(VAZIO, 'x', 'compact')).out !== '' && hook(ini(VAZIO, 'x', 'resume')).out === '', '');
  wf(local(VAZIO), JSON.stringify({ permissions: { deny: Array.from({ length: 40 }, (_, i) => `mcp__conector_comprido_${i}`) } }));
  ctx = JSON.parse(hook(ini(VAZIO, 'x')).out).hookSpecificOutput.additionalContext;
  ok('AC-14 muitos conectores: texto limitado (≤ 240 caracteres, ~60 tokens)', ctx.length <= 240 && / e mais \d+\./.test(ctx), `${ctx.length}: ${ctx}`);

  // ── AC-15: aviso único de conector pesado sem uso
  const nova = registro(PROJ, 'nova');
  fs.utimesSync(s4, relogio + 500, relogio + 500);
  h = hook(ini(PROJ, nova));
  const msg = h.out ? JSON.parse(h.out).systemMessage || '' : '';
  ok('AC-15 avisa pesado sem uso, não o leve', msg.includes('nunca_usado') && !msg.includes('leve'), msg);
  ok('AC-15 só uma vez', hook(ini(PROJ, nova)).out === '', '');
  ok('AC-15 estado fora do projeto', fs.existsSync(path.join(TMP, 'forge360-connector-hint')) && !fs.existsSync(path.join(PROJ, '.claude', 'forge360-connector-hint')), '');
  ok('AC-15 usado na sessão anterior: sem aviso', (() => {
    const U = path.join(BASE, 'usado');
    fs.mkdirSync(U);
    sessao(U, 'k', grande, [grande[0]]);
    return hook(ini(U, registro(U, 'nova'))).out === '';
  })(), '');
  ok('AC-15 usado só por subagente: sem aviso (gate, D2)', (() => {
    const U = path.join(BASE, 'usado_sub');
    fs.mkdirSync(U);
    const arq = sessao(U, 'k', grande);
    wf(path.join(arq.replace('.jsonl', ''), 'subagents', 'g.jsonl'), JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: grande[0], input: {} }] } }));
    return hook(ini(U, registro(U, 'nova'))).out === '';
  })(), '');
  for (const [n, p] of [['ilegível', '{{{'], ['vazio', ''], ['null', 'null'], ['outro evento', { hook_event_name: 'Stop', cwd: PROJ }], ['pasta inexistente', ini(path.join(BASE, 'nao'), path.join(BASE, 'nao', 'x.jsonl'))]]) {
    h = hook(p);
    ok(`AC-15 entrada ${n}: exit 0 em silêncio`, h.status === 0 && h.out === '', h.out);
  }

  // ── AC-16: registro anterior de 10 MB
  const BIG = path.join(BASE, 'big');
  fs.mkdirSync(BIG);
  sessao(BIG, 'b', grande, [], Array.from({ length: 1000 }, () => ({ type: 'user', message: { content: 'x'.repeat(10500) } })));
  hook(ini(BIG, registro(BIG, 'nova')));
  const t = [];
  for (let i = 0; i < 5; i++) t.push(hook(ini(BIG, registro(BIG, 'nova'))).ms);
  const med = t.sort((a, b) => a - b)[2];
  ok('AC-16 mediana < 200 ms com registro de 10 MB', med < 200, `${med.toFixed(0)} ms`);
  console.log(`AC-16: ${med.toFixed(0)} ms (registro de ${(fs.statSync(registro(BIG, 'b')).size / 1e6).toFixed(1)} MB)`);

  // ── AC-2: nada do ambiente de quem criou
  // Caminho absoluto, pasta pessoal ou regra com nome real de conector (o exemplo da documentação é mcp__nome).
  const proibidos = [/\b[A-Z]:[\\/]+[A-Za-z]/, /[\\/](?:Users|home)[\\/]\w/, /mcp__(?!nome\b|nome__)[A-Za-z0-9]/];
  for (const f of ['scripts/replicas.cjs', 'scripts/conectores.cjs', 'hooks/connector-hint.cjs', 'skills/conectores/SKILL.md']) {
    const achou = proibidos.filter((p) => p.test(le(path.join(ROOT, f))));
    ok(`AC-2 sem nome, usuário ou caminho pessoal: ${f}`, !achou.length, achou.join(' '));
  }
} finally {
  fs.rmSync(BASE, { recursive: true, force: true });
}

const falhas = rows.filter((r) => !r.ok);
for (const r of rows) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.nome}${r.ok ? '' : `\n       obtido: ${r.obtido}`}`);
console.log(`\n${rows.length - falhas.length}/${rows.length} casos OK`);
process.exit(falhas.length ? 1 : 0);
