#!/usr/bin/env node
/**
 * forge360 — testes dos hooks de governança (STORY-2.1, AC-1..AC-14, AC-18; AC-15/AC-17).
 * Node stdlib puro. Fixtures em os.tmpdir() (mkdtemp), limpas ao final; o repo real nunca é fixture.
 * Upstream real dos casos AC-18: clone de um bare local (nenhum envio real é feito).
 * O literal do subcomando de push NÃO aparece no código: é montado em runtime (CLAUDE.md).
 * Uso: node scripts/test-hooks.cjs   (exit 0 só se todos os casos baterem; 1 caso contrário)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PA = path.join(ROOT, 'hooks', 'push-authority.cjs');
const GE = path.join(ROOT, 'hooks', 'gate-enforcer.cjs');
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'f360-hooks-'));
const P = 'pu' + 'sh'; // subcomando montado em runtime
const SHIPPER = 'forge360:shipper';

const rows = [];
let seq = 0;

// Ambiente limpo: sem sinais de autoridade/override herdados da sessão.
function envBase(extra) {
  const e = Object.assign({}, process.env, { GIT_CEILING_DIRECTORIES: BASE });
  delete e.FORGE_ACTIVE_AGENT;
  delete e.FORGE_GATE_OVERRIDE;
  return Object.assign(e, extra || {});
}

function rodar(hook, payload, extraEnv, limiteMs) {
  const input = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [hook], {
    input,
    encoding: 'utf8',
    env: envBase(extraEnv),
    timeout: limiteMs ? limiteMs + 4000 : undefined,
  });
  const ms = Date.now() - t0;
  // limiteMs (D5): estourar o limite derruba o status para -1 e o caso falha.
  const lento = !!limiteMs && ms >= limiteMs;
  return { status: lento ? -1 : r.status, err: (r.stderr || '') + (lento ? ` [demorou ${ms} ms]` : '') };
}

function payload(cmd, o) {
  o = o || {};
  const p = { tool_name: o.tool || 'Bash', tool_input: { command: cmd }, cwd: o.cwd || BASE };
  if (o.agent) p.agent_type = o.agent;
  return p;
}

// Registra um caso: esperado = exit (+ trechos exigidos no stderr).
function caso(nome, res, exit, ...trechos) {
  const faltam = trechos.filter((t) => !res.err.includes(t));
  const ok = res.status === exit && faltam.length === 0;
  const esperado = `exit ${exit}` + (trechos.length ? ` + ${trechos.map((t) => `"${t}"`).join(', ')}` : '');
  const obtido = `exit ${res.status}` + (faltam.length ? ` (faltou: ${faltam.map((t) => `"${t}"`).join(', ')})` : '');
  rows.push({ nome, esperado, obtido, ok });
}

const fwd = (p) => p.replace(/\\/g, '/');

// ── fixtures git ─────────────────────────────────────────────────────────────
function git(dir, ...args) {
  return execFileSync(
    'git',
    ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
}
function escrever(dir, files) {
  for (const [rel, txt] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, txt);
  }
}
function commit(dir, subject, files) {
  if (files) escrever(dir, files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', subject);
}
function novoDir(prefixo) {
  const d = path.join(BASE, `${prefixo}${++seq}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
}
function repo(files, subject) {
  const d = novoDir('r');
  git(d, 'init', '-q', '-b', 'main');
  commit(d, subject, files);
  return d;
}
// Repo de trabalho com upstream real: seed -> bare -> clone (sem envio).
function repoUpstream(files) {
  const seed = repo(files, 'chore: seed');
  const bare = path.join(BASE, `b${++seq}.git`);
  execFileSync('git', ['clone', '-q', '--bare', seed, bare], { stdio: 'pipe' });
  const work = path.join(BASE, `w${++seq}`);
  execFileSync('git', ['clone', '-q', bare, work], { stdio: 'pipe' });
  return work;
}

function story(status, gate) {
  return `# STORY\n\n**Status:** ${status}\n\n## Gate\n\n${gate}\n\n## Dependências\n\n- nenhuma\n`;
}
const PASS = '**Veredito: PASS** — ok (2026-12-03)';
const CONC = '**Veredito: CONCERNS** — ressalvas (2026-12-03)';
const st = (id, status, gate) => ({ [`docs/stories/${id}.story.md`]: story(status, gate) });

function gate(dir, cmd, o) {
  o = o || {};
  const p = payload(cmd, { cwd: dir, tool: o.tool, agent: o.agent === undefined ? SHIPPER : o.agent });
  return rodar(GE, p, o.env);
}
const pushIn = (dir) => `git -C "${fwd(dir)}" ${P}`;

// ── AC-1: hooks.json ─────────────────────────────────────────────────────────
{
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8'));
  const g = j.hooks.PreToolUse[0];
  const cmds = g.hooks.map((h) => h.command);
  const ordem = cmds[0].includes('push-authority.cjs') && cmds[1].includes('gate-enforcer.cjs');
  rows.push({
    nome: 'AC-1 hooks.json: matcher + ordem',
    esperado: 'Bash|PowerShell; push-authority antes de gate-enforcer',
    obtido: `${g.matcher}; ordem ${ordem ? 'ok' : 'errada'}`,
    ok: g.matcher === 'Bash|PowerShell' && ordem,
  });
}

// ── push-authority ───────────────────────────────────────────────────────────
caso('AC-1 PowerShell sem shipper bloqueia', rodar(PA, payload(`git ${P} origin main`, { tool: 'PowerShell' })), 2);
caso('AC-2 Bash com agent_type shipper libera', rodar(PA, payload(`git ${P} origin main`, { agent: SHIPPER })), 0);
caso('AC-2 PowerShell com agent_type shipper libera', rodar(PA, payload(`git ${P} origin main`, { tool: 'PowerShell', agent: SHIPPER })), 0);
caso('AC-2 gh pr com shipper libera', rodar(PA, payload('gh pr create', { agent: SHIPPER })), 0);

caso('AC-3 sem agent_type bloqueia (Art. II, shipper)', rodar(PA, payload(`git ${P}`)), 2, 'Art. II', 'shipper');
caso('AC-3 agent_type builder bloqueia', rodar(PA, payload(`git ${P}`, { agent: 'forge360:builder' })), 2, 'Art. II');
caso('AC-3 agent_type sem namespace "shipper" bloqueia', rodar(PA, payload(`git ${P}`, { agent: 'shipper' })), 2);
const spoofs = [
  ['prefixo', `FORGE_ACTIVE_AGENT=shipper git ${P}`],
  ['echo', `echo FORGE_ACTIVE_AGENT=shipper ; git ${P}`],
  ['export', `export FORGE_ACTIVE_AGENT=shipper; git ${P}`],
  ['$env: PowerShell', `$env:FORGE_ACTIVE_AGENT='shipper'; git ${P}`],
];
for (const [rot, cmd] of spoofs) {
  caso(`AC-3 spoof ${rot} não autoriza`, rodar(PA, payload(cmd, { tool: rot.startsWith('$') ? 'PowerShell' : 'Bash' })), 2, 'Art. II');
}
caso('AC-3 spoof com agent_type de outro agente', rodar(PA, payload(`FORGE_ACTIVE_AGENT=shipper git ${P}`, { agent: 'forge360:builder' })), 2);
caso('AC-4 env FORGE_ACTIVE_AGENT=shipper não autoriza', rodar(PA, payload(`git ${P}`), { FORGE_ACTIVE_AGENT: 'shipper' }), 2, 'Art. II');

// AC-5: detectados -> 2 (e também pelo gate: com shipper o push-authority libera)
const detectados = [
  `git ${P} origin main`,
  `git -C "F:/x/y" ${P}`,
  `git -C F:/x/y ${P}`,
  `git -c http.sslVerify=false ${P}`,
  `git --git-dir=.git ${P}`,
  `git --git-dir .git --work-tree . ${P}`,
  `git --no-pager ${P}`,
  `/usr/bin/git ${P}`,
  `git.exe ${P}`,
  `& "C:/Program Files/Git/cmd/git.exe" ${P}`,
  `cd x && git ${P}`,
  `bash -c "git ${P}"`,
  'gh pr create',
  'gh pr merge 1',
  'gh api repos/o/r/pulls/1/merge -X PUT',
  'gh api -X POST repos/o/r/pulls -f title=x',
];
for (const c of detectados) {
  caso(`AC-5 detecta: ${c}`, rodar(PA, payload(c, { tool: c.startsWith('&') ? 'PowerShell' : 'Bash' })), 2);
}
// AC-6: não detectados -> 0
const naoDetectados = [
  'ls -la',
  'git status',
  `git stash ${P} -m wip`,
  'git commit -m "fix ' + P + '"',
  `git log --grep ${P}`,
  'gh pr view 1',
  'gh pr list',
  'gh api repos/o/r/pulls',
];
for (const c of naoDetectados) {
  caso(`AC-6 ignora: ${c}`, rodar(PA, payload(c)), 0);
}
caso('AC-14 payload ilegível: push-authority', rodar(PA, '{não é json'), 0);
caso('AC-14 payload ilegível: gate-enforcer', rodar(GE, '{não é json'), 0);

// ── gate-enforcer ────────────────────────────────────────────────────────────
const antiga = st('1.1', 'Done', PASS);

// AC-7
for (const [rot, status, g] of [
  ['InReview + PASS', 'InReview', PASS],
  ['InReview + CONCERNS', 'InReview', CONC],
  ['Done + PASS', 'Done', PASS],
  ['formato **Veredito:** PASS', 'InReview', '**Veredito:** PASS'],
]) {
  const d = repo(st('2.1', status, g), 'feat: x [STORY-2.1]');
  caso(`AC-7 ${rot} libera`, gate(d, pushIn(d)), 0);
}
// AC-8: furo da revisão
{
  const d = repo(Object.assign({}, antiga, st('2.1', 'InProgress', '{sem veredito}')), 'feat: x [STORY-2.1]');
  caso('AC-8 story antiga PASS + 2.1 InProgress bloqueia (Art. III, 2.1)', gate(d, pushIn(d)), 2, 'Art. III', '2.1');
}
// AC-9
{
  const d = repo(antiga, 'feat: sem id');
  caso('AC-9 HEAD sem ID bloqueia (convenção + override)', gate(d, pushIn(d)), 2, '[STORY-x.y]', 'FORGE_GATE_OVERRIDE');
  const d2 = repo(antiga, 'feat: x [STORY-9.9]');
  caso('AC-9 ID sem story bloqueia citando o arquivo', gate(d2, pushIn(d2)), 2, 'docs/stories/9.9.story.md');
}
// AC-10
for (const [rot, status, g] of [
  ['FAIL com "PASS" no texto', 'InReview', '**Veredito: FAIL** — não atinge PASS'],
  ['PASS seguido de FAIL (a última vale)', 'InReview', '**Veredito: PASS** — antes\n\n**Veredito: FAIL** — depois'],
  ['placeholder com espaços PASS | CONCERNS | FAIL', 'InReview', '`**Veredito: PASS | CONCERNS | FAIL**`'],
  ['PASS e depois placeholder', 'InReview', '**Veredito: PASS** — antes\n\n`**Veredito: PASS|CONCERNS|FAIL**`'],
  ['placeholder PASS|CONCERNS|FAIL', 'InReview', '`**Veredito: PASS|CONCERNS|FAIL**`'],
  ['PASS solto, sem "Veredito:"', 'InReview', 'tudo PASS'],
  ['Draft + PASS', 'Draft', PASS],
  ['Ready + PASS', 'Ready', PASS],
  ['InProgress + PASS', 'InProgress', PASS],
]) {
  const d = repo(st('2.1', status, g), 'feat: x [STORY-2.1]');
  caso(`AC-10 ${rot} bloqueia`, gate(d, pushIn(d)), 2, 'Art. III');
}
// AC-10 (rodadas): FAIL seguido de PASS/CONCERNS libera (a última vale)
for (const [rot, g] of [
  ['FAIL seguido de PASS', '**Veredito: FAIL** — antes\n\n**Veredito: PASS** — depois'],
  ['FAIL seguido de CONCERNS', '**Veredito: FAIL** — antes\n\n**Veredito: CONCERNS** — depois'],
]) {
  const d = repo(st('2.1', 'InReview', g), 'feat: x [STORY-2.1]');
  caso(`AC-10 ${rot} libera (a última vale)`, gate(d, pushIn(d)), 0);
}
// AC-11
{
  const ambas = Object.assign({}, st('2.1', 'InReview', PASS), st('2.2', 'Done', CONC));
  const d = repo(ambas, 'feat: x [STORY-2.1][STORY-2.2]');
  caso('AC-11 dois IDs, ambos passam', gate(d, pushIn(d)), 0);
  const uma = Object.assign({}, st('2.1', 'InReview', PASS), st('2.2', 'InProgress', PASS));
  const d2 = repo(uma, 'feat: x [STORY-2.1][STORY-2.2]');
  caso('AC-11 dois IDs, um falha (cita 2.2)', gate(d2, pushIn(d2)), 2, '2.2');
}
// AC-12
{
  const d = repo({ 'README.md': 'x' }, 'feat: x [STORY-2.1]');
  caso('AC-12 sem docs/stories/ libera + aviso', gate(d, pushIn(d)), 0, 'docs/stories/ ausente');
  const f = repo(st('2.1', 'InProgress', ''), 'feat: x [STORY-2.1]');
  caso('AC-12 override no comando (Bash)', gate(f, `FORGE_GATE_OVERRIDE=1 ${pushIn(f)}`), 0, 'FORGE_GATE_OVERRIDE');
  caso('AC-12 override no comando (PowerShell)', gate(f, `$env:FORGE_GATE_OVERRIDE='1'; ${pushIn(f)}`, { tool: 'PowerShell' }), 0, 'FORGE_GATE_OVERRIDE');
  caso('AC-12 override no ambiente', gate(f, pushIn(f), { env: { FORGE_GATE_OVERRIDE: '1' } }), 0, 'FORGE_GATE_OVERRIDE');
  caso('AC-12 push não autorizado: gate libera (autoridade é do push-authority)', gate(f, pushIn(f), { agent: null }), 0);
  const semRepo = novoDir('nr');
  fs.mkdirSync(path.join(semRepo, 'docs', 'stories'), { recursive: true });
  caso('AC-12 cwd não é repo: libera + aviso', gate(semRepo, pushIn(semRepo)), 0, 'git log falhou');
  const vazio = novoDir('vz');
  git(vazio, 'init', '-q', '-b', 'main');
  fs.mkdirSync(path.join(vazio, 'docs', 'stories'), { recursive: true });
  caso('AC-12 repo sem commits: libera + aviso', gate(vazio, pushIn(vazio)), 0, 'git log falhou');
}
// AC-13: -C e cd
{
  const bom = repo(st('2.1', 'InReview', PASS), 'feat: x [STORY-2.1]');
  const ruim = repo(st('2.1', 'InProgress', ''), 'feat: x [STORY-2.1]');
  const fora = novoDir('fora'); // cwd do payload, sem stories
  const g = (cmd, d) => gate(d || fora, cmd);
  caso('AC-13 -C aponta repo ruim -> 2', g(pushIn(ruim)), 2, 'Art. III');
  caso('AC-13 -C aponta repo bom -> 0', g(pushIn(bom)), 0);
  caso('AC-13 cd && repo ruim -> 2', g(`cd "${fwd(ruim)}" && git ${P}`), 2, 'Art. III');
  caso('AC-13 cd && repo bom -> 0', g(`cd "${fwd(bom)}" && git ${P}`), 0);
  caso('AC-13 cd ; repo ruim -> 2', g(`cd ${fwd(ruim)}; git ${P}`), 2, 'Art. III');
  caso('AC-13 Set-Location repo ruim -> 2', gate(fora, `Set-Location "${ruim}"; git ${P}`, { tool: 'PowerShell' }), 2, 'Art. III');
  caso('AC-13 Set-Location repo bom -> 0', gate(fora, `Set-Location "${bom}"; git ${P}`, { tool: 'PowerShell' }), 0);
  if (process.platform === 'win32') {
    const gb = (p) => p.replace(/^([A-Za-z]):/, (_, l) => `/${l.toLowerCase()}`).replace(/\\/g, '/');
    caso('AC-13 cd com caminho Git Bash (/c/...) repo ruim -> 2', g(`cd "${gb(ruim)}" && git ${P}`), 2, 'Art. III');
    caso('AC-13 cd com caminho Git Bash (/c/...) repo bom -> 0', g(`cd "${gb(bom)}" && git ${P}`), 0);
  }
  caso('AC-13 -C relativo ao cwd do payload', g(`git -C ${path.basename(ruim)} ${P}`, BASE), 2, 'Art. III');
  caso('AC-13 cd + -C relativo (resolve contra o cd)', g(`cd "${fwd(BASE)}" && git -C ${path.basename(ruim)} ${P}`), 2, 'Art. III');
  caso('AC-13 cd + -C relativo, repo bom', g(`cd "${fwd(BASE)}" && git -C ${path.basename(bom)} ${P}`), 0);
}

// Gate 1 (D1, D2, D4, D5 e variações baratas): detecção robusta; sem shipper -> 2
const extras = [
  ['D1 gh -R antes de pr', 'gh -R o/r pr create'],
  ['D1 gh --repo antes de pr', 'gh --repo o/r pr merge 1'],
  ['D1 gh --repo= antes de pr', 'gh --repo=o/r pr create'],
  ['D1 gh opção entre pr e create', 'gh pr -R o/r create'],
  ['D1 gh --repo= entre pr e merge', 'gh pr --repo=o/r merge 1'],
  ['D2 -c com aspas no meio', `git -c user.name="A B" ${P}`],
  ['D2 -c com aspas simples e espaço', `git -c core.editor='vim -f' ${P}`],
  ['D2 -C entre aspas + -c com aspas no meio', `git -C "a b" -c user.name="A B" ${P}`],
  ['D4 cd&&cd sem espaços', `cd a&&cd b&&git ${P}`],
  ['D4 cd;cd sem espaços', `cd a;cd b;git ${P}`],
  ['continuação com barra', `git \\\n${P}`],
  ['continuação com crase (PowerShell)', `git \`\n${P}`],
  ['subcomando entre aspas', `git "${P}" origin main`],
  ['gh api -XPOST', 'gh api -XPOST repos/o/r/pulls -f title=x'],
  ['gh api -XPUT merge', 'gh api -XPUT repos/o/r/pulls/1/merge'],
  ['gh api --method=POST', 'gh api --method=POST repos/o/r/pulls'],
  ['aspa solta antes do push', `echo don't; git ${P}`],
  ['R1 redirecionamento colado ao subcomando (/dev/null)', `git ${P}>/dev/null`],
  ['R1 redirecionamento colado ao subcomando (arquivo)', `git ${P}>out.txt`],
  ['R1 2>&1 colado', `git ${P} origin main 2>&1`],
  ['R1 2>&1 com espaço, depois pipe', `git ${P} > out.txt 2>&1 | tee x`],
  ['R1 >> colado, com -C', `git -C a ${P}>>log.txt`],
  ['R1 redirecionamento de erro com espaço', `git ${P} 2> err.txt`],
];
for (const [rot, c] of extras) caso(`${rot}: ${c.replace(/\n/g, '\\n')}`, rodar(PA, payload(c)), 2);
caso('D2 -c com aspas não gera falso positivo (git status)', rodar(PA, payload('git -c user.name="A B" status')), 0);
caso('D1 gh -R ... pr view não detecta', rodar(PA, payload('gh -R o/r pr view 1')), 0);
caso('D5 git + 100x "-c " termina em < 1 s e não detecta', rodar(PA, payload('git ' + '-c '.repeat(100)), null, 1000), 0);
caso('D5 git + 100x "-C " termina em < 1 s e não detecta', rodar(PA, payload('git ' + '-C '.repeat(100)), null, 1000), 0);
caso('D5 50 KB de texto sem push (< 1 s)', rodar(PA, payload('x '.repeat(25000)), null, 1000), 0);
caso('D5 50 KB de opções seguidas do push detecta (< 1 s)', rodar(PA, payload('git ' + '-c a=b '.repeat(7000) + P), null, 1000), 2);
caso('D5 gate-enforcer, 50 KB sem push (< 1 s)', rodar(GE, payload('git ' + '-c '.repeat(16000)), null, 1000), 0);
caso('R3 "gh " x 16000 (< 1 s)', rodar(PA, payload('gh '.repeat(16000)), null, 1000), 0);
caso('R3 "gh -x " x 16000 (< 1 s)', rodar(PA, payload('gh ' + '-x '.repeat(16000)), null, 1000), 0);
caso('R3 "gh api " x 8000 (< 1 s)', rodar(PA, payload('gh api '.repeat(8000)), null, 1000), 0);
caso('R3 "git -c " x 16000 (git como valor; < 1 s)', rodar(PA, payload('git -c '.repeat(16000)), null, 1000), 0);
caso('R3 "cd a;" x 8000 + palavras entre aspas (< 1 s)', rodar(PA, payload('cd a;'.repeat(8000) + 'echo "a b" '.repeat(4000)), null, 1000), 0);
caso('R3 gate-enforcer, "gh " x 16000 (< 1 s)', rodar(GE, payload('gh '.repeat(16000)), null, 1000), 0);

// R5: cd/-C com expansão ou pasta inexistente é ignorado; vale a última base válida (cwd, story reprovada -> 2)
{
  const ruim = repo(st('2.1', 'InProgress', ''), 'feat: x [STORY-2.1]');
  const casosR5 = [
    ['cd "$(git rev-parse --show-toplevel)" &&', `cd "$(git rev-parse --show-toplevel)" && git ${P}`],
    ['cd $(git rev-parse --show-toplevel) &&', `cd $(git rev-parse --show-toplevel) && git ${P}`],
    ['cd $dir &&', `cd $dir && git ${P}`],
    ['cd com crase', `cd \`pwd\` && git ${P}`],
    ['cd pasta inexistente', `cd ${fwd(BASE)}/nao-existe-xyz && git ${P}`],
    ['-C com variável', `git -C $dir ${P}`],
    ['-C pasta inexistente', `git -C ${fwd(BASE)}/nao-existe-xyz ${P}`],
  ];
  for (const [rot, c] of casosR5) caso(`R5 ${rot} -> base = cwd do projeto, 2`, gate(ruim, c), 2, 'Art. III');
  caso('R5 Set-Location $dir (PowerShell) -> 2', gate(ruim, `Set-Location $dir; git ${P}`, { tool: 'PowerShell' }), 2, 'Art. III');
  const bom = repo(st('2.1', 'InReview', PASS), 'feat: x [STORY-2.1]');
  caso('R5 cd válido continua valendo depois de um cd ignorado', gate(ruim, `cd $dir && cd "${fwd(bom)}" && git ${P}`), 0);
}

// D3: base em subpasta do repositório e monorepo (docs/stories mais próxima)
{
  const d = repo(Object.assign({ 'sub/dir/x.txt': 'x' }, st('2.1', 'InProgress', '')), 'feat: x [STORY-2.1]');
  const sub = path.join(d, 'sub', 'dir');
  caso('D3 -C em subpasta do repo acha a docs/stories da raiz -> 2', gate(BASE, `git -C "${fwd(sub)}" ${P}`), 2, 'Art. III');
  caso('D3 cwd em subpasta, sem -C -> 2', gate(sub, `git ${P}`), 2, 'Art. III');
  caso('D3 cd em subpasta -> 2', gate(BASE, `cd "${fwd(sub)}" && git ${P}`), 2, 'Art. III');

  // monorepo: a raiz do git tem story boa; sub/proj tem a própria docs/stories, com story ruim
  const mono = repo(
    Object.assign({ 'sub/proj/src/a.js': 'a' }, st('2.1', 'InReview', PASS), { 'sub/proj/docs/stories/2.1.story.md': story('InProgress', '') }),
    'feat: x [STORY-2.1]'
  );
  caso('D3 monorepo: usa a docs/stories mais próxima (projeto) -> 2', gate(BASE, `git -C "${fwd(path.join(mono, 'sub', 'proj'))}" ${P}`), 2, 'Art. III');
  caso('D3 monorepo: subpasta do projeto também -> 2', gate(BASE, `git -C "${fwd(path.join(mono, 'sub', 'proj', 'src'))}" ${P}`), 2, 'Art. III');
  caso('D3 monorepo: base na raiz do git usa a story da raiz -> 0', gate(BASE, pushIn(mono)), 0);
  caso('D4 cd a&&cd b&&cd c sem espaços compõe os três (-> projeto ruim, 2)', gate(BASE, `cd "${fwd(mono)}"&&cd sub&&cd proj&&git ${P}`), 2, 'Art. III');
  caso('D4 cd a;cd b;cd c sem espaços compõe os três (-> projeto ruim, 2)', gate(BASE, `cd "${fwd(mono)}";cd sub;cd proj;git ${P}`), 2, 'Art. III');
}
{
  // D-C' no monorepo, com upstream real: só conta documentação do próprio projeto
  const SEEDM = { 'sub/proj/docs/stories/9.9.story.md': story('Draft', ''), 'sub/proj/src/a.js': 'a', 'outro/x.js': 'x', 'MEMORY.md': 'm0' };
  const nova = () => repoUpstream(SEEDM);
  const g = (d) => gate(BASE, `git -C "${fwd(path.join(d, 'sub', 'proj'))}" ${P}`);
  let d = nova();
  commit(d, 'docs: gestão do projeto', { 'sub/proj/MEMORY.md': 'm', 'sub/proj/docs/guia.md': 'g' });
  caso("D3 D-C' monorepo: só docs do projeto -> 0", g(d), 0);
  d = nova();
  commit(d, 'docs: gestão da raiz', { 'MEMORY.md': 'm1' });
  caso("D3 D-C' monorepo: MEMORY.md da raiz do git (fora do projeto) -> 2", g(d), 2, '[STORY-x.y]');
  d = nova();
  commit(d, 'docs: mistura', { 'sub/proj/docs/n.md': 'n', 'outro/docs/n.md': 'n' });
  caso("D3 D-C' monorepo: .md de docs/ fora do projeto -> 2", g(d), 2, '[STORY-x.y]');
  d = nova();
  commit(d, 'feat: código fora', { 'outro/x.js': 'y' });
  caso("D3 D-C' monorepo: código fora do projeto -> 2", g(d), 2, '[STORY-x.y]');
}

// AC-18 (D-C'): exceção só-documentação, com upstream real
{
  const SEED = Object.assign({ 'src/a.js': 'a\n', 'agents/x.md': 'x\n', 'docs/.keep': '' }, antiga, { 'docs/stories/9.9.story.md': story('Draft', '') });
  const nova = () => repoUpstream(SEED);
  const g = (d) => gate(d, pushIn(d));

  let d = nova();
  commit(d, 'docs: gestão', { 'MEMORY.md': 'm', 'PLANO_DE_ACAO.md': 'p', 'ROADMAP.md': 'r', 'docs/guia.md': 'g' });
  caso("AC-18 só gestão + docs/*.md, HEAD sem ID -> 0", g(d), 0);

  d = nova();
  commit(d, 'docs: Guia técnico', { 'docs/Guia técnico final.md': 'x' });
  caso('AC-18 nome com acento e espaço em docs/ -> 0', g(d), 0);

  d = nova();
  commit(d, 'docs: com ID de story não aprovada [STORY-9.9]', { 'docs/y.md': 'y' });
  caso('AC-18 só docs, com ID de story reprovada -> 0', g(d), 0);

  d = nova();
  commit(d, 'feat: código', { 'src/b.js': 'b' });
  commit(d, 'docs: só docs no HEAD', { 'docs/z.md': 'z' });
  caso('AC-18 commit anterior toca código, HEAD só docs -> 2', g(d), 2, '[STORY-x.y]');

  d = nova();
  commit(d, 'feat: muda código', { 'src/a.js': 'mudou\n' });
  git(d, 'revert', '--no-edit', 'HEAD');
  git(d, 'commit', '-q', '--amend', '-m', 'revert sem ID');
  caso('AC-18 commit posterior reverte a mudança de código -> 2', g(d), 2, '[STORY-x.y]');

  d = nova();
  fs.mkdirSync(path.join(d, 'docs'), { recursive: true });
  git(d, 'mv', 'src/a.js', 'docs/x.md');
  commit(d, 'docs: renomeia');
  caso('AC-18 código renomeado para docs/x.md -> 2', g(d), 2, '[STORY-x.y]');

  d = nova();
  commit(d, 'docs: muda agente', { 'agents/x.md': 'novo' });
  caso('AC-18 intervalo toca agents/x.md -> 2', g(d), 2, '[STORY-x.y]');

  for (const arq of ['CLAUDE.md', 'constitution.md', 'skills/s/SKILL.md', 'docs/img.png', 'README.md']) {
    d = nova();
    commit(d, 'docs: x', { [arq]: 'novo' });
    caso(`AC-18 intervalo toca ${arq} -> 2`, g(d), 2, '[STORY-x.y]');
  }

  d = repo(Object.assign({}, SEED, { 'MEMORY.md': 'm' }), 'docs: sem upstream');
  commit(d, 'docs: mais', { 'docs/n.md': 'n' });
  caso('AC-18 sem upstream, HEAD sem ID -> 2', g(d), 2, '[STORY-x.y]');

  d = nova();
  caso('AC-18 intervalo vazio, HEAD sem ID -> 2', g(d), 2, '[STORY-x.y]');

  d = nova();
  commit(d, 'docs: gestão', { 'MEMORY.md': 'm2' });
  caso('AC-18 só docs sem shipper: gate não decide (0); push-authority bloqueia', gate(d, pushIn(d), { agent: null }), 0);
}

// ── AC-17: latência do caminho sem push ──────────────────────────────────────
const lat = {};
for (const [nome, hook] of [['push-authority', PA], ['gate-enforcer', GE]]) {
  const ts = [];
  for (let i = 0; i < 5; i++) {
    const t0 = process.hrtime.bigint();
    rodar(hook, payload('ls -la'));
    ts.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  ts.sort((a, b) => a - b);
  lat[nome] = ts[2];
}

// ── relatório ────────────────────────────────────────────────────────────────
try {
  fs.rmSync(BASE, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
} catch {
  /* limpeza best-effort */
}
const w = Math.max(...rows.map((r) => r.nome.length));
console.log('forge360 — testes dos hooks de governança\n');
for (const r of rows) {
  console.log(`  ${r.ok ? 'OK ' : 'ERR'} ${r.nome.padEnd(w)} | esperado: ${r.esperado} | obtido: ${r.obtido}`);
}
const falhas = rows.filter((r) => !r.ok).length;
console.log(`\n${rows.length} casos, ${falhas} falha(s).`);
console.log(
  `\nAC-17 (informativo, alvo < 200 ms; mediana de 5 execuções de "ls -la"): ` +
    Object.entries(lat).map(([k, v]) => `${k} ${v.toFixed(0)} ms`).join('; ')
);
process.exit(falhas ? 1 : 0);
