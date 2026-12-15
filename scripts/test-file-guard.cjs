#!/usr/bin/env node
/**
 * forge360 — testes do hook file-guard (STORY-2.6, AC-8..AC-13, AC-15).
 * Node stdlib puro. Fixtures só em os.tmpdir() (mkdtemp), limpas ao final.
 * O hook filho roda com TEMP/TMP/TMPDIR e HOME/USERPROFILE numa subpasta da fixture, e a raiz em outra.
 * Uso: node scripts/test-file-guard.cjs   (exit 0 só se todos os casos baterem; 1 caso contrário)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOOK = path.join(ROOT, 'hooks', 'file-guard.cjs');
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'f360-fg-'));
const R = path.join(BASE, 'raiz');
const R2 = path.join(BASE, 'raiz2'); // vizinha de mesmo prefixo
const R3 = path.join(BASE, 'raiz3'); // package.json na própria raiz
const TMP = path.join(BASE, 'tmp');
const HOME = path.join(BASE, 'home');
const FORA = path.join(BASE, 'fora');
const win = process.platform === 'win32';
const rows = [];

const mk = (...p) => fs.mkdirSync(path.join(...p), { recursive: true });
const wf = (p, t) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, t || 'x');
};

// ── fixture ──
[R, R2, R3, TMP, FORA, path.join(HOME, '.claude')].forEach((d) => mk(d));
mk(R, 'EXISTE');
wf(path.join(R, 'EXISTE', 'velho.txt'));
mk(R, 'PROJ', '.git');
mk(R, 'PROJ', 'src');
mk(R, 'PROJ', 'tests');
wf(path.join(R, 'DART', 'pubspec.yaml'));
wf(path.join(R, 'PY', 'pyproject.toml'));
wf(path.join(R3, 'package.json'));
// pasta funda: dir + "\ARQ12345.TXT" passa de 180
let fundo = path.join(R, 'FUNDA');
mk(fundo);
for (let i = 0; fundo.length + 20 <= 185; i++) {
  fundo = path.join(fundo, 'NIVEL_COM_24_CARACTERES' + (i % 10));
  mk(fundo);
}

function rodar(payload, raizes, extra) {
  const env = Object.assign({}, process.env, {
    TEMP: TMP, TMP: TMP, TMPDIR: TMP, HOME: HOME, USERPROFILE: HOME,
    CLAUDE_PLUGIN_OPTION_RAIZES_ARQUIVO: raizes === undefined ? R : raizes,
  }, extra || {});
  if (raizes === null) delete env.CLAUDE_PLUGIN_OPTION_RAIZES_ARQUIVO;
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [HOOK], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
    env,
  });
  return { status: r.status, out: r.stdout || '', ms: Number(process.hrtime.bigint() - t0) / 1e6 };
}

const W = (p) => ({ tool_name: 'Write', tool_input: { file_path: p }, cwd: R });
const B = (cmd, cwd, tool) => ({ tool_name: tool || 'Bash', tool_input: { command: cmd }, cwd: cwd || R });

function decisao(res) {
  try {
    return JSON.parse(res.out).hookSpecificOutput;
  } catch {
    return null;
  }
}

// passa: exit 0 e stdout vazio.
function passa(nome, payload, raizes, extra) {
  const r = rodar(payload, raizes, extra);
  rows.push({ nome, esperado: 'exit 0, stdout vazio', obtido: `exit ${r.status}, stdout ${r.out ? JSON.stringify(r.out.slice(0, 80)) : 'vazio'}`, ok: r.status === 0 && r.out === '' });
}
// pergunta: exit 0, JSON ask, motivo [forge360] com todos os trechos e nenhum dos proibidos.
function pergunta(nome, payload, trechos, proibidos, raizes, extra) {
  const r = rodar(payload, raizes, extra);
  const d = decisao(r);
  const mot = d && d.permissionDecisionReason ? d.permissionDecisionReason : '';
  const faltam = (trechos || []).filter((t) => !mot.includes(t));
  const demais = (proibidos || []).filter((t) => mot.includes(t));
  const ok = r.status === 0 && !!d && d.hookEventName === 'PreToolUse' && d.permissionDecision === 'ask' && mot.startsWith('[forge360]') && !faltam.length && !demais.length;
  rows.push({ nome, esperado: 'exit 0 + ask' + (trechos && trechos.length ? ` com ${trechos.map((t) => `"${t}"`).join(', ')}` : ''), obtido: `exit ${r.status}, ${d ? d.permissionDecision : 'sem JSON'}` + (faltam.length ? ` (faltou: ${faltam.join(', ')})` : '') + (demais.length ? ` (não devia ter: ${demais.join(', ')})` : ''), ok });
}

const e = (...p) => path.join(R, 'EXISTE', ...p);
const sub = (nome) => path.join(R, nome);

try {
  // ── AC-8
  pergunta('AC-8 Write em pasta inexistente', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova', path.join(R, 'NOVA'), '/arquivar']);
  pergunta('AC-8 duas pastas novas citam as duas', W(path.join(R, 'N1', 'N2', 'ARQ.TXT')), [path.join(R, 'N1'), path.join(R, 'N1', 'N2')]);

  // ── AC-9
  pergunta('AC-9 minúsculas', W(e('arq.txt')), ['minúsculas', '"arq.txt"'], ['pasta nova']);
  pergunta('AC-9 acento', W(e('AÇÃO.TXT')), ['acento']);
  pergunta('AC-9 acento minúsculo cita os dois', W(e('ação.txt')), ['acento', 'minúsculas']);
  pergunta('AC-9 caractere não permitido', W(e('A@B.TXT')), ['caractere não permitido']);
  pergunta('AC-9 preposição DE (espaço)', W(e('CONTRATO DE X.TXT')), ['preposição (DE)']);
  pergunta('AC-9 preposição DO (hífen)', W(e('CONTRATO-DO-X.TXT')), ['preposição (DO)']);
  pergunta('AC-9 preposição DA (sublinhado)', W(e('X_DA_Y.TXT')), ['preposição (DA)']);
  pergunta('AC-9 preposição DOS', W(e('DOS X.TXT')), ['preposição (DOS)']);
  passa('AC-9 DAS não é preposição vetada', W(e('GUIA DAS.TXT')));
  passa('AC-9 preposição dentro de palavra passa', W(e('DADOS_MODA_DEDO.TXT')));
  pergunta('AC-9 mais de 40 caracteres', W(e('A'.repeat(37) + '.TXT')), ['41 caracteres (limite 40)']);
  passa('AC-9 exatamente 40 caracteres', W(e('A'.repeat(36) + '.TXT')));
  pergunta('AC-9 caminho acima de 180', W(path.join(fundo, 'ARQ12345.TXT')), ['limite 180']);
  passa('AC-9 nome correto', W(e('RELATORIO_01.TXT')));
  passa('AC-9 extensão minúscula fora da regra de maiúsculas', W(e('ARQ.txt')));
  passa('AC-9 vírgula entre dígitos (D-L)', W(e('COMP_83326_CAL_75,38_100818.TXT')));
  pergunta('AC-9 vírgula fora de dígitos', W(e('A,B.TXT')), ['caractere não permitido']);
  pergunta('AC-9 vírgula em pasta nova', W(path.join(R, 'NOVA,1', 'X.TXT')), ['pasta "NOVA,1"', 'caractere não permitido']);
  pergunta('AC-9 pasta nova acima de 25', W(path.join(R, 'P'.repeat(26), 'X.TXT')), ['26 caracteres (limite 25)']);
  pergunta('AC-9 pasta nova minúscula', W(path.join(R, 'nova', 'X.TXT')), ['pasta "nova"', 'minúsculas']);
  pergunta('AC-9 pasta nova com 25 não cita limite', W(path.join(R, 'P'.repeat(25), 'X.TXT')), ['pasta nova'], ['limite 25']);
  pergunta('AC-9 várias violações juntas', W(e('ação de x@.txt')), ['acento', 'minúsculas', 'caractere não permitido', 'preposição (DE)']);

  // ── AC-10
  passa('AC-10 arquivo que já existe com nome fora da regra', W(e('velho.txt')));
  passa('AC-10 destino fora da raiz', W(path.join(FORA, 'NOVA', 'arq.txt')));
  passa('AC-10 raiz vizinha de mesmo prefixo (R2)', W(path.join(R2, 'NOVA', 'arq.txt')));
  passa('AC-10 pasta temporária do SO', W(path.join(TMP, 'NOVA', 'arq.txt')), R + ';' + TMP);
  passa('AC-10 ~/.claude', W(path.join(HOME, '.claude', 'nova', 'arq.txt')), R + ';' + HOME);
  passa('AC-10 raízes não configuradas (vazia)', W(path.join(R, 'NOVA', 'arq.txt')), '');
  passa('AC-10 raízes não configuradas (ausente)', W(path.join(R, 'NOVA', 'arq.txt')), null);
  passa('AC-10 payload ilegível', '{{ não é json', R);
  passa('AC-10 stdin vazio', '', R);
  passa('AC-10 payload sem file_path', { tool_name: 'Write', tool_input: {}, cwd: R });
  passa('AC-10 a própria raiz', W(R));
  passa('AC-10 ferramenta sem relação', { tool_name: 'Read', tool_input: { file_path: path.join(R, 'NOVA', 'a.txt') }, cwd: R });

  // ── raízes: formatos
  pergunta('Raiz com barra final', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], R + path.sep);
  pergunta('Raiz com barra normal final', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], R.replace(/\\/g, '/') + '/');
  pergunta('Duas raízes separadas por ;', W(path.join(R3, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], FORA + ';' + R3);
  pergunta('Raiz com espaços ao redor do ;', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], FORA + ' ; ' + R);
  pergunta('Package.json na própria raiz não torna projeto', W(path.join(R3, 'NOVA', 'ARQ.TXT')), ['pasta nova'], ['projeto de código'], R3);
  if (win) {
    pergunta('Windows: raiz em minúsculas', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], R.toLowerCase());
    pergunta('Windows: caminho em maiúsculas', W(path.join(R, 'NOVA', 'ARQ.TXT').toUpperCase()), ['pasta nova'], [], R.toLowerCase());
    passa('Windows: arquivo existente em outra caixa', W(e('VELHO.TXT')));
    const drv = R.match(/^([A-Za-z]):/);
    if (drv) {
      const gb = '/' + drv[1].toLowerCase() + R.slice(2).replace(/\\/g, '/');
      pergunta('Windows: file_path no formato /x/ do Git Bash', W(gb + '/NOVA/ARQ.TXT'), ['pasta nova']);
      pergunta('Windows: raiz no formato /x/ do Git Bash', W(path.join(R, 'NOVA', 'ARQ.TXT')), ['pasta nova'], [], gb);
      pergunta('Windows: mkdir com caminho /x/', B('mkdir ' + gb + '/NOVA'), ['pasta nova']);
    }
    pergunta('Windows: raiz UNC', W('\\\\servidor\\share\\RAIZ\\NOVA\\ARQ.TXT'), ['pasta nova'], [], '\\\\servidor\\share\\RAIZ');
    passa('Windows: caminho UNC fora das raízes', W('\\\\servidor\\share\\OUTRA\\nova\\a.txt'));
  }

  // ── AC-11
  passa('AC-11 projeto: arquivo camelCase em pasta existente', W(path.join(R, 'PROJ', 'src', 'meuArquivo.ts')));
  pergunta('AC-11 projeto: pasta nova fora da lista', W(path.join(R, 'PROJ', 'src', 'RELATORIOS', 'a.ts')), ['projeto de código', 'RELATORIOS'], ['arquivo "']);
  passa('AC-11 projeto: pasta padrão (coverage)', W(path.join(R, 'PROJ', 'coverage', 'a.json')));
  passa('AC-11 projeto: pasta padrão em outra caixa (Docs)', W(path.join(R, 'PROJ', 'Docs', 'meuDoc.md')));
  passa('AC-11 projeto: pasta iniciada por ponto', W(path.join(R, 'PROJ', '.cache', 'a.bin')));
  passa('AC-11 projeto: dentro de node_modules', W(path.join(R, 'PROJ', 'node_modules', 'pacote', 'sub', 'a.js')));
  passa('AC-11 projeto: dentro de dist', W(path.join(R, 'PROJ', 'dist', 'x', 'a.js')));
  pergunta('AC-11 projeto: pasta padrão + pasta de fora cita só a de fora', W(path.join(R, 'PROJ', 'tests', 'e2e', 'a.ts')), ['e2e']);
  passa('AC-11 projeto pubspec: pasta lib', W(path.join(R, 'DART', 'lib', 'a.dart')));
  pergunta('AC-11 projeto pubspec: pasta de fora', W(path.join(R, 'DART', 'NOVOS', 'a.dart')), ['NOVOS']);
  passa('AC-11 projeto pyproject: pasta tests', W(path.join(R, 'PY', 'tests', 'a.py')));
  for (const n of ['package.json', 'CLAUDE.md', 'MEMORY.md', 'PLANO_DE_ACAO.md', 'ROADMAP.md', 'README.md', '.gitignore', 'readme.md']) {
    passa(`AC-11 fora de projeto: nome de ferramenta ${n}`, W(e(n)));
  }

  // ── AC-12 (shell)
  pergunta('AC-12 mkdir X', B('mkdir NOVA1'), ['pasta nova', path.join(R, 'NOVA1')]);
  pergunta('AC-12 mkdir -p "A/B"', B('mkdir -p "A/B"'), [path.join(R, 'A'), path.join(R, 'A', 'B')]);
  pergunta('AC-12 md X', B('md NOVA2', R, 'PowerShell'), ['pasta nova']);
  pergunta('AC-12 cd sub && mkdir X', B('cd EXISTE && mkdir NOVA3'), [path.join(R, 'EXISTE', 'NOVA3')]);
  pergunta('AC-12 New-Item -ItemType Directory -Path X', B('New-Item -ItemType Directory -Path NOVA4', R, 'PowerShell'), [path.join(R, 'NOVA4')]);
  pergunta('AC-12 New-Item -Path . -Name X -ItemType Directory', B('New-Item -Path . -Name NOVA5 -ItemType Directory', R, 'PowerShell'), [path.join(R, 'NOVA5')]);
  pergunta('AC-12 mkdir com vários argumentos', B('mkdir EXISTE NOVA6 NOVA7'), ['NOVA6', 'NOVA7']);
  pergunta('AC-12 mkdir com vários argumentos não cita a existente', B('mkdir EXISTE NOVA6'), ['NOVA6'], [path.join(R, 'EXISTE') + ',']);
  pergunta('AC-12 mkdir -m com valor e pasta nova', B('mkdir -m 755 NOVA8'), ['NOVA8'], ['755']);
  passa('AC-12 mkdir -m com valor e pasta existente', B('mkdir -m 755 EXISTE'));
  passa('AC-12 mkdir -pv existente', B('mkdir -pv EXISTE'));
  pergunta('AC-12 mkdir minúsculo cita a regra de nome', B('mkdir nova9'), ['minúsculas']);
  pergunta('AC-12 caminho absoluto', B('mkdir "' + path.join(R, 'NOVA10') + '"', FORA), ['NOVA10']);
  pergunta('AC-12 mkdir após ; e &&', B('ls; echo oi && mkdir NOVA11'), ['NOVA11']);
  // redirecionamentos e comentários não viram nomes de pasta
  for (const c of ['mkdir -p EXISTE 2>/dev/null', 'mkdir -p EXISTE 2>&1', 'mkdir -p EXISTE >/dev/null 2>&1', 'mkdir EXISTE > out.txt', 'mkdir EXISTE >> out.txt', 'mkdir -p EXISTE # nota', 'mkdir EXISTE &> log.txt', 'mkdir EXISTE > "saida nova.txt"', 'mkdir EXISTE # nota\nls']) {
    passa('AC-12 redirecionamento/comentário: ' + c.replace('\n', ' <NL> '), B(c));
  }
  passa('AC-12 New-Item com 2>$null', B('New-Item -ItemType Directory -Path EXISTE 2>$null', R, 'PowerShell'));
  pergunta('AC-12 redirecionamento não esconde pasta nova', B('mkdir NOVA20 2>/dev/null && mkdir NOVA21'), ['NOVA20', 'NOVA21'], ['null']);
  pergunta('AC-12 comentário vale só até o fim da linha', B('mkdir EXISTE # nota\nmkdir NOVA22'), ['NOVA22']);
  pergunta('AC-12 # no meio da palavra não é comentário', B('mkdir NOVA#23'), ['NOVA#23']);
  pergunta('AC-12 > entre aspas não corta', B('mkdir "NOVA24 > X"'), ['NOVA24 > X']);
  pergunta('AC-12 # entre aspas não corta', B('mkdir "NOVA25 # X"'), ['NOVA25 # X']);
  passa('AC-12 pasta que já existe', B('mkdir EXISTE'));
  passa('AC-12 mkdir -p existente aninhada', B('mkdir -p EXISTE'));
  passa('AC-12 mkdir "$DIR"', B('mkdir "$DIR"'));
  passa('AC-12 mkdir com expansão no meio', B('mkdir NOVA_$X'));
  passa('AC-12 mkdir com curinga', B('mkdir NOVA*'));
  passa('AC-12 New-Item -ItemType File', B('New-Item -ItemType File -Path NOVO.TXT', R, 'PowerShell'));
  passa('AC-12 New-Item Directory com variável', B('New-Item -ItemType Directory -Path $d', R, 'PowerShell'));
  passa('AC-12 echo "mkdir X"', B('echo "mkdir NOVA12"'));
  passa('AC-12 ls', B('ls -la'));
  passa('AC-12 mkdir fora da raiz', B('mkdir NOVA13', FORA));
  passa('AC-12 mkdir na pasta temporária', B('mkdir NOVA14', TMP));
  passa('AC-12 comando vazio', B(''));
  if (win) passa('Windows: mkdir existente em outra caixa', B('mkdir existe'));

  // desempenho (NFR-5): entradas grandes COM mkdir, para não passarem só pela saída rápida
  const html = '<div class="a">texto</div>\n'.repeat(7000);
  const lento = (nome, cmd, ask) => {
    const r = rodar(B(cmd), R);
    const d = decisao(r);
    rows.push({ nome, esperado: (ask ? 'ask' : 'vazio') + ' em < 1000 ms', obtido: `exit ${r.status}, ${d ? 'ask' : 'vazio'}, ${r.ms.toFixed(0)} ms`, ok: r.status === 0 && !!d === ask && r.ms < 1000 });
    console.log(`  [tempo] ${nome}: ${r.ms.toFixed(0)} ms (${(cmd.length / 1024).toFixed(0)} KB)`);
  };
  lento('Desempenho: heredoc ~200 KB com HTML e mkdir NOVA', 'cat <<EOF > x.html\n' + html + 'EOF\nmkdir NOVA30', true);
  lento('Desempenho: 100000 de ">" entre aspas com mkdir', 'mkdir EXISTE; echo "' + '">'.repeat(100000) + '"', false);
  lento('Desempenho: 100000 de < e > soltos com mkdir', 'mkdir EXISTE; echo ' + 'a>b<c '.repeat(30000), false);
  lento('Desempenho: muitos descritores com mkdir', 'mkdir NOVA31 ' + '2>&1 '.repeat(40000), true);

  // ── AC-13: constantes iguais no hook e na taxonomia
  const guard = require(HOOK);
  const tax = fs.readFileSync(path.join(ROOT, 'skills', 'arquivar', 'taxonomia.md'), 'utf8');
  const m = tax.match(/(\d+) caracteres por pasta, (\d+) por arquivo[^,]*, (\d+) no caminho/);
  const doc = m ? m.slice(1).map(Number) : [];
  const hook = [guard.LIMITE_PASTA, guard.LIMITE_ARQUIVO, guard.LIMITE_CAMINHO];
  rows.push({ nome: 'AC-13 limites 25/40/180 iguais no hook e em taxonomia.md', esperado: '25,40,180 nos dois', obtido: `hook ${hook} | taxonomia ${doc}`, ok: hook.join() === '25,40,180' && doc.join() === hook.join() });

  // ── AC-15: mediana de 5 execuções
  const mediana = (p) => {
    const t = [];
    for (let i = 0; i < 5; i++) t.push(rodar(p, R).ms);
    return t.sort((a, b) => a - b)[2];
  };
  const mp = mediana(W(e('RELATORIO_01.TXT')));
  const ma = mediana(W(path.join(R, 'NOVA', 'ARQ.TXT')));
  rows.push({ nome: 'AC-15 mediana do caso que passa < 200 ms', esperado: '< 200 ms', obtido: `${mp.toFixed(0)} ms`, ok: mp < 200 });
  rows.push({ nome: 'AC-15 mediana do caso ask < 200 ms', esperado: '< 200 ms', obtido: `${ma.toFixed(0)} ms`, ok: ma < 200 });
} finally {
  fs.rmSync(BASE, { recursive: true, force: true });
}

const falhas = rows.filter((r) => !r.ok);
for (const r of rows) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.nome}${r.ok ? '' : `\n       esperado: ${r.esperado}\n       obtido:   ${r.obtido}`}`);
console.log(rows.filter((r) => r.nome.startsWith('AC-15')).map((r) => r.obtido).join(' / '));
console.log(`\n${rows.length - falhas.length}/${rows.length} casos OK`);
process.exit(falhas.length ? 1 : 0);
