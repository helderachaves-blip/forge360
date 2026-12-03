#!/usr/bin/env node
/**
 * forge360 — testes do hook context-meter (STORY-2.2 AC-3..AC-17, AC-2 regressão; STORY-2.4 AC-1..AC-10).
 * Node stdlib puro. os.tmpdir() isolado por mkdtemp (TEMP/TMP/TMPDIR no env do hook).
 * Sem o literal do subcomando de push no código (CLAUDE.md): o ritual é comparado por trechos.
 * Uso: node scripts/test-context-meter.cjs  (exit 0 só se todos os casos passarem)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOOK = path.join(ROOT, 'hooks', 'context-meter.cjs');
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'f360-cm-'));
const TMP = path.join(BASE, 'tmp'); // os.tmpdir() do hook
const CWD = path.join(BASE, 'cwd'); // cwd do payload (não pode receber nada)
const CFG = path.join(BASE, 'cfg'); // CLAUDE_CONFIG_DIR isolado (sem o settings real do usuário)
fs.mkdirSync(TMP);
fs.mkdirSync(CWD);
fs.mkdirSync(CFG);

let seq = 0;
const rows = [];
function check(caso, esperado, obtido, ok) {
  rows.push({ caso, esperado: String(esperado), obtido: String(obtido), ok: !!ok });
}

function asst(total, extra = {}) {
  return JSON.stringify(
    Object.assign(
      { type: 'assistant', isSidechain: false, message: { model: 'claude-opus-5', usage: { input_tokens: 2, cache_read_input_tokens: total - 2 - 100, cache_creation_input_tokens: 0, output_tokens: 100 } } },
      extra
    )
  );
}
// Linha de assistente com modelo e versão do Claude Code (campo de topo, T-1(a)).
function asstM(total, modelo, versao) {
  return asst(total, { message: { model: modelo, usage: { input_tokens: total, output_tokens: 0 } }, ...(versao ? { version: versao } : {}) });
}
const user = () => JSON.stringify({ type: 'user', message: { content: 'oi' } });

function transcript(linhas, nome) {
  const f = path.join(BASE, `t${++seq}-${nome || 'x'}.jsonl`);
  fs.writeFileSync(f, linhas.join('\n') + '\n');
  return f;
}

// Isola o ambiente: remove FORGE_CONTEXT_WINDOW e CLAUDE_CODE_*; CLAUDE_CONFIG_DIR vazio.
// Por padrão fixa a base em 200K (casos de marcos da 2.2); env.FORGE_CONTEXT_WINDOW = null => sem fixação.
function run(payload, env = {}, bruto) {
  const e = Object.assign({}, process.env, { TEMP: TMP, TMP: TMP, TMPDIR: TMP });
  for (const v of Object.keys(e)) if (v.startsWith('CLAUDE_CODE_')) delete e[v];
  delete e.FORGE_CONTEXT_WINDOW;
  e.CLAUDE_CONFIG_DIR = CFG;
  e.HOME = BASE;
  e.USERPROFILE = BASE;
  if (!('FORGE_CONTEXT_WINDOW' in env)) e.FORGE_CONTEXT_WINDOW = '200000';
  Object.assign(e, env);
  for (const v of Object.keys(e)) if (e[v] === null) delete e[v];
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [HOOK], { input: bruto !== undefined ? bruto : JSON.stringify(payload), env: e, encoding: 'utf8' });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  let json = null;
  try {
    json = r.stdout ? JSON.parse(r.stdout) : null;
  } catch {
    /* stdout inválido => json null e stdout não vazio */
  }
  return { code: r.status, out: r.stdout, json, ms };
}

const sessoes = [];
function sid(p = 's') {
  const id = `${p}-${process.pid}-${++seq}`;
  sessoes.push(id);
  return id;
}
const pay = (id, f, evento = 'UserPromptSubmit') => ({ session_id: id, transcript_path: f, cwd: CWD, hook_event_name: evento });
const estadoDe = (id) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(TMP, 'forge360-context-meter', id + '.json'), 'utf8'));
  } catch {
    return null;
  }
};
const vazio = (r) => r.code === 0 && r.out === '';

// ── AC-3..AC-7: marcos na base 200K ─────────────────────────────────────────
{
  const id = sid();
  const f = (n) => transcript([user(), asst(n), user()], 'm');
  let r = run(pay(id, f(90000)));
  check('AC-3 45% silêncio', 'exit0 stdout vazio, sem estado', `exit${r.code} out="${r.out}" estado=${estadoDe(id)}`, vazio(r) && estadoDe(id) === null);

  r = run(pay(id, f(100000)));
  const m = r.json && r.json.systemMessage;
  check('AC-4 50% aviso', 'systemMessage 50% ~100K de 200K, sem additionalContext', m, r.code === 0 && m && /50%/.test(m) && /100K de 200K/.test(m) && !r.json.hookSpecificOutput);
  r = run(pay(id, f(100000)));
  check('AC-4 50% repetido', 'stdout vazio', `out="${r.out}"`, vazio(r));

  r = run(pay(id, f(150000)));
  check('AC-5 75% aviso', 'systemMessage 75%, sem additionalContext', r.out, r.json && /75%/.test(r.json.systemMessage) && !r.json.hookSpecificOutput);
  r = run(pay(id, f(150000)));
  check('AC-5 75% repetido', 'stdout vazio', `out="${r.out}"`, vazio(r));

  r = run(pay(id, f(190000)));
  const h = r.json && r.json.hookSpecificOutput;
  const ac = (h && h.additionalContext) || '';
  check(
    'AC-6 95% usuário+modelo',
    'systemMessage 95% + additionalContext propor/não executar',
    r.out,
    r.json && /95%/.test(r.json.systemMessage) && /nova janela/.test(r.json.systemMessage) && h && h.hookEventName === 'UserPromptSubmit' &&
      /PROPONHA/.test(ac) && /MEMORY\.md/.test(ac) && /commit único/.test(ac) && ac.includes('pu' + 'sh') && /shipper/.test(ac) && /NÃO execute/.test(ac)
  );
  r = run(pay(id, f(190000)));
  check('AC-6 95% repetido', 'stdout vazio', `out="${r.out}"`, vazio(r));
}
{
  const id = sid();
  const f = transcript([asst(160000)], 'm80');
  let r = run(pay(id, f));
  const st = estadoDe(id);
  check('AC-7 80% uma mensagem (75%)', 'systemMessage 75%, estado [50,75]', `${r.out} estado=${JSON.stringify(st && st.disparados)}`, r.json && /75%/.test(r.json.systemMessage) && st && st.disparados.join() === '50,75');
  r = run(pay(id, f));
  check('AC-7 repetido', 'stdout vazio', `out="${r.out}"`, vazio(r));
}

// ── AC-8, AC-9: Stop ────────────────────────────────────────────────────────
{
  const id = sid();
  let r = run(pay(id, transcript([asst(100000)], 's'), 'Stop'));
  const keys = r.json ? Object.keys(r.json).join() : '';
  check('AC-8 Stop 50%', 'só systemMessage', r.out, r.json && keys === 'systemMessage');

  const id2 = sid();
  const f = transcript([asst(190000)], 's95');
  run(pay(id2, transcript([asst(150000)], 's75'), 'Stop')); // marca 50 e 75
  r = run(pay(id2, f, 'Stop'));
  const st = estadoDe(id2);
  check('AC-9 Stop 95%', 'só systemMessage 95%, pendente=true', `${r.out} pend=${st && st.pendenteModelo95}`, r.json && Object.keys(r.json).join() === 'systemMessage' && /95%/.test(r.json.systemMessage) && st.pendenteModelo95 === true);
  r = run(pay(id2, f));
  const st2 = estadoDe(id2);
  check(
    'AC-9 UPS seguinte',
    'só additionalContext, pendente=false',
    r.out,
    r.json && Object.keys(r.json).join() === 'hookSpecificOutput' && /PROPONHA/.test(r.json.hookSpecificOutput.additionalContext) && st2.pendenteModelo95 === false
  );
  r = run(pay(id2, f));
  check('AC-9 terceiro payload', 'stdout vazio', `out="${r.out}"`, vazio(r));
}

// ── AC-10, AC-11: base da janela ────────────────────────────────────────────
{
  let r = run(pay(sid(), transcript([asst(190000)], 'b')), { FORGE_CONTEXT_WINDOW: '1000000' });
  check('AC-10 1M override 19%', 'stdout vazio', `out="${r.out}"`, vazio(r));
  r = run(pay(sid(), transcript([asst(500000)], 'b')), { FORGE_CONTEXT_WINDOW: '1000000' });
  check('AC-10 1M override 50%', 'aviso 50% de 1000K', r.out, r.json && /50%/.test(r.json.systemMessage) && /de 1000K/.test(r.json.systemMessage));
  for (const v of ['abc', '0']) {
    r = run(pay(sid(), transcript([asst(190000)], 'b')), { FORGE_CONTEXT_WINDOW: v });
    check(`AC-10 inválido "${v}" ignorado`, 'detecção: base 367K => aviso 50%', r.out, r.json && /50%/.test(r.json.systemMessage) && /de 367K/.test(r.json.systemMessage));
  }
  // AC-11 (2.2): id não reconhecido => heurística (200K; 1M se a ocupação passar de 200K).
  const ign = (n) => transcript([asstM(n, 'modelo-desconhecido')], 'fb');
  r = run(pay(sid(), ign(190000)), { FORGE_CONTEXT_WINDOW: null });
  check('AC-11 desconhecido 190K', 'base 200K => aviso 95%', r.out, r.json && /95%/.test(r.json.systemMessage) && /de 200K/.test(r.json.systemMessage));
  r = run(pay(sid(), ign(300000)), { FORGE_CONTEXT_WINDOW: null });
  check('AC-11 fallback ocupação>200K', 'base 1M (30%) => vazio', `out="${r.out}"`, vazio(r));
  r = run(pay(sid(), ign(600000)), { FORGE_CONTEXT_WINDOW: null });
  check('AC-11 fallback 600K', 'aviso 50% de 1000K', r.out, r.json && /50%/.test(r.json.systemMessage) && /de 1000K/.test(r.json.systemMessage));
}

// ── STORY-2.4: base detectada por modelo e auto-compact ─────────────────────
const SL = require(path.join(ROOT, 'scripts', 'statusline.cjs'));
const J = require(path.join(ROOT, 'hooks', '_janela.cjs'));
const SEM = { FORGE_CONTEXT_WINDOW: null };
function settings(obj, bruto) {
  const d = fs.mkdtempSync(path.join(BASE, 'cfg-'));
  if (obj !== undefined) fs.writeFileSync(path.join(d, 'settings.json'), bruto !== undefined ? bruto : JSON.stringify(obj));
  return d;
}
// base observada pelo hook: ocupação p/ aviso na mensagem "de XK"
const baseHook = (modelo, versao, ocup, env = {}) => {
  const r = run(pay(sid(), transcript([asstM(ocup, modelo, versao)], 'j')), Object.assign({}, SEM, env));
  const m = r.json && /de (\d+)K/.exec(r.json.systemMessage);
  return { r, base: m ? Number(m[1]) : null };
};
{
  // AC-1
  const op = 'claude-opus-5-5';
  let r = run(pay(sid(), transcript([asstM(140000, op, '2.1.335')], 'a1')), SEM);
  check('AC-1 140K => vazio', 'stdout vazio', `out="${r.out}"`, vazio(r));
  r = run(pay(sid(), transcript([asstM(190000, op, '2.1.335')], 'a1')), SEM);
  check('AC-1 190K => 50% de 367K', '50% de 367K', r.out, r.json && /50%/.test(r.json.systemMessage) && /de 367K/.test(r.json.systemMessage));
  r = run(pay(sid(), transcript([asstM(350000, op, '2.1.335')], 'a1')), SEM);
  check('AC-1 350K => 95%', '95% de 367K', r.out, r.json && /95%/.test(r.json.systemMessage) && /de 367K/.test(r.json.systemMessage));
  // AC-2
  const v = baseHook(op, '2.1.330', 500000);
  check('AC-2 versão 2.1.330 => 967K', '967', v.base, v.base === 967);
  // AC-3 (K arredondado: 367)
  for (const m of ['claude-sonnet-5', 'claude-haiku-5-5', 'claude-fable-5-2', 'claude-opus-4-7', 'claude-opus-6', 'claude-mythos-5']) {
    const b = baseHook(m, '2.1.335', 190000);
    check(`AC-3 ${m}`, '367', b.base, b.base === 367);
  }
  // AC-4 (janela de 200K => base 167K com a reserva; janela testada direto no módulo)
  for (const m of ['claude-haiku-4-5-20251001', 'claude-sonnet-4-6', 'claude-opus-4-6', 'claude-opus-4-20250514']) {
    const b = baseHook(m, '2.1.335', 150000);
    check(`AC-4 ${m}`, 'janela 200K, base 167K', `janela=${J.janelaDoModelo(m, {})} base=${b.base}`, J.janelaDoModelo(m, {}) === 200000 && b.base === 167);
  }
  // AC-5
  check('AC-5 opus-4-6[1m] => 1M', 1000000, J.janelaDoModelo('claude-opus-4-6[1m]', {}), J.janelaDoModelo('claude-opus-4-6[1m]', {}) === 1000000);
  const d1 = baseHook('claude-opus-5-5', '2.1.335', 150000, { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' });
  check('AC-5 DISABLE_1M + opus 5.5 => 200K', 'janela 200K, base 167K', `janela=${J.janelaDoModelo(op, { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' })} base=${d1.base}`, J.janelaDoModelo(op, { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' }) === 200000 && d1.base === 167);
}
{
  // AC-6: precedência da D-C, nível a nível (opus 5.5, 2.1.335; base = compact - 33K)
  const op = 'claude-opus-5-5';
  const b = (env, cfg, n = 250000) => baseHook(op, '2.1.335', n, Object.assign({}, env, cfg ? { CLAUDE_CONFIG_DIR: cfg } : {})).base;
  const cfgTudo = settings({ autoCompactWindow: 300000, modelSettings: { [op]: { autoCompactWindow: 500000 } } });
  const cfgTopo = settings({ autoCompactWindow: 300000 });
  const cfgOutro = settings({ autoCompactWindow: 300000, modelSettings: { 'claude-sonnet-5': { autoCompactWindow: 700000 } } });
  check('AC-6 padrão', 367, b({}), b({}) === 367);
  check('AC-6 autoCompactWindow de topo', 267, b({}, cfgTopo), b({}, cfgTopo) === 267);
  check('AC-6 modelSettings do modelo vence o topo', 467, b({}, cfgTudo), b({}, cfgTudo) === 467);
  check('AC-6 modelSettings de outro modelo ignorado', 267, b({}, cfgOutro), b({}, cfgOutro) === 267);
  check('AC-6 env vence settings (500k)', 467, b({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '500k' }, cfgTudo), b({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '500k' }, cfgTudo) === 467);
  check('AC-6 env 200000 vence settings', 167, b({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200000' }, cfgTudo, 100000), b({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200000' }, cfgTudo, 100000) === 167);
  const lim = baseHook(op, '2.1.335', 500000, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '5M' }).base;
  check('AC-6 acima da janela => limitado a 1M (967K)', 967, lim, lim === 967);
  const piso = baseHook(op, '2.1.335', 50000, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '50000' }).base;
  check('AC-6 abaixo de 100K vira 100K (67K)', 67, piso, piso === 67);
  const inv = baseHook(op, '2.1.335', 250000, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: 'xyz' }).base;
  check('AC-6 env inutilizável ignorado', 367, inv, inv === 367);
  const modelo1m = settings({ modelSettings: { 'claude-opus-4-6[1m]': { autoCompactWindow: 600000 } } });
  const m1 = baseHook('claude-opus-4-6[1m]', '2.1.335', 300000, { CLAUDE_CONFIG_DIR: modelo1m }).base;
  check('AC-6 modelSettings com sufixo [1m] no id', 567, m1, m1 === 567);
}
{
  // AC-7
  let b = baseHook('claude-opus-5-5', '2.1.335', 150000, { FORGE_CONTEXT_WINDOW: '300000', CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' }).base;
  check('AC-7 FORGE_CONTEXT_WINDOW vence tudo', 300, b, b === 300);
  b = baseHook('claude-opus-5-5', '2.1.335', 190000, { FORGE_CONTEXT_WINDOW: 'abc' }).base;
  check('AC-7 inválida ignorada', 367, b, b === 367);
  // AC-8
  const r = baseHook('claude-opus-5-5', '2.1.335', 500000);
  check('AC-8 500K com base 367K => base 1M', '50% de 1000K, exit 0', `${r.base} exit${r.r.code}`, r.base === 1000 && r.r.code === 0 && r.r.json && /50%/.test(r.r.json.systemMessage));
  const r2 = baseHook('claude-opus-4-6', '2.1.335', 190000);
  check('AC-8 janela 200K: 190K > 167K => base 200K', 200, r2.base, r2.base === 200);
}
{
  // AC-9: settings ausente / ilegível / JSON inválido
  const casos = [
    ['ausente', path.join(BASE, 'nao-existe-cfg')],
    ['JSON inválido', settings({}, '{nao json')],
    ['não é objeto', settings({}, '[1,2]')],
    ['campos de tipo errado', settings({ autoCompactWindow: { a: 1 }, modelSettings: 'x' })],
  ];
  const ilegivel = settings(); // settings.json é um diretório => leitura falha
  fs.mkdirSync(path.join(ilegivel, 'settings.json'));
  casos.push(['ilegível (diretório)', ilegivel]);
  for (const [nome, dir] of casos) {
    const e = Object.assign({}, process.env, { TEMP: TMP, TMP: TMP, TMPDIR: TMP, CLAUDE_CONFIG_DIR: dir });
    delete e.FORGE_CONTEXT_WINDOW;
    for (const v of Object.keys(e)) if (v.startsWith('CLAUDE_CODE_')) delete e[v];
    const f = transcript([asstM(190000, 'claude-opus-5-5', '2.1.335')], 'a9');
    const x = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(pay(sid(), f)), env: e, encoding: 'utf8' });
    check(`AC-9 settings ${nome}`, 'exit 0, stderr vazio, padrão 367K', `exit${x.status} err="${x.stderr}" ${x.stdout.slice(0, 60)}`, x.status === 0 && x.stderr === '' && /de 367K/.test(x.stdout));
  }
}
{
  // AC-10: hook e status line, mesma base para a mesma entrada
  const entradas = [
    ['claude-opus-5-5', '2.1.335', 190000], ['claude-opus-5-5', '2.1.330', 500000], ['claude-opus-4-6', '2.1.335', 150000],
    ['claude-haiku-5-5', '2.1.335', 300000], ['modelo-desconhecido', '2.1.335', 600000], ['claude-opus-5-5', '2.1.335', 700000],
  ];
  for (const [m, v, n] of entradas) {
    const h = run(pay(sid(), transcript([asstM(n, m, v)], 'a10')), Object.assign({}, SEM));
    const hb = h.json ? /de (\d+)K/.exec(h.json.systemMessage) : null;
    const env = { CLAUDE_CONFIG_DIR: CFG };
    const sl = SL.render({ version: v, model: { id: m }, context_window: { total_input_tokens: n, context_window_size: 1000000, used_percentage: 1 } }, env);
    const sb = /\/(\d+)K|\/(\d+)M/.exec(sl);
    const sK = sb ? (sb[1] ? Number(sb[1]) : Number(sb[2]) * 1000) : null;
    check(`AC-10 ${m} ${v} ${n / 1000}K`, `hook=status line (${hb && hb[1]}K)`, `status=${sK}K`, hb && sK === Number(hb[1]));
  }
}

{
  // payload.model (defensivo): [1m] literal; "1" e "m" soltos NÃO podem contar (regressão da regex sem escape)
  const comModelo = (modelo, n, mp) => {
    const p = Object.assign(pay(sid(), transcript([asstM(n, modelo, '2.1.335')], 'pm')), { model: mp });
    return run(p, SEM);
  };
  let r = comModelo('claude-opus-4-6', 90000, 'claude-opus-4-6[1m]');
  check('payload.model [1m] => base 1M', 'base 1M, 90K => vazio', `out="${r.out}"`, vazio(r));
  r = comModelo('claude-opus-4-6', 190000, 'claude-opus-4-6[1m]');
  check('payload.model [1m] 190K', '19% de 967K => vazio (sem [1m]: 95% de 200K)', `out="${r.out}"`, vazio(r));
  r = comModelo('claude-opus-4-6', 90000, 'claude-haiku-4-5-20251001');
  check('payload.model sem [1m] (tem "1" e "m")', '50% de 167K', r.out, r.json && /50%/.test(r.json.systemMessage) && /de 167K/.test(r.json.systemMessage));
}
{
  // sem _janela.cjs: hook e status line degradam em silêncio (cópia temporária sem o módulo)
  const copia = path.join(BASE, 'sem-modulo');
  fs.mkdirSync(copia);
  for (const d of ['hooks', 'scripts']) fs.cpSync(path.join(ROOT, d), path.join(copia, d), { recursive: true });
  fs.rmSync(path.join(copia, 'hooks', '_janela.cjs'));
  const env = (extra) => {
    const e = Object.assign({}, process.env, { TEMP: TMP, TMP: TMP, TMPDIR: TMP, CLAUDE_CONFIG_DIR: CFG }, extra);
    delete e.FORGE_CONTEXT_WINDOW;
    for (const v of Object.keys(e)) if (v.startsWith('CLAUDE_CODE_')) delete e[v];
    return Object.assign(e, extra);
  };
  const hook = (n, extra) =>
    spawnSync(process.execPath, [path.join(copia, 'hooks', 'context-meter.cjs')], { input: JSON.stringify(pay(sid(), transcript([asstM(n, 'claude-opus-5-5', '2.1.335')], 'sm'))), env: env(extra), encoding: 'utf8' });
  let x = hook(190000);
  check('sem módulo: hook, regra simples 200K', 'exit 0, stderr vazio, 95% de 200K', `exit${x.status} err="${x.stderr}" ${x.stdout.slice(0, 50)}`, x.status === 0 && x.stderr === '' && /95%/.test(x.stdout) && /de 200K/.test(x.stdout));
  x = hook(190000, { FORGE_CONTEXT_WINDOW: '300000' });
  check('sem módulo: hook, FORGE_CONTEXT_WINDOW', 'exit 0, stderr vazio, de 300K', `exit${x.status} err="${x.stderr}" ${x.stdout.slice(0, 50)}`, x.status === 0 && x.stderr === '' && /de 300K/.test(x.stdout));
  const pl = { version: '2.1.335', model: { id: 'claude-opus-5-5' }, context_window: { total_input_tokens: 80000, context_window_size: 200000, used_percentage: 40 } };
  const s = spawnSync(process.execPath, [path.join(copia, 'scripts', 'statusline.cjs')], { input: JSON.stringify(pl), env: env({ NO_COLOR: '1' }), encoding: 'utf8' });
  check('sem módulo: status line usa o payload', 'exit 0, stderr vazio, ctx 40% · 80K/200K', `exit${s.status} err="${s.stderr}" ${JSON.stringify(s.stdout)}`, s.status === 0 && s.stderr === '' && s.stdout === 'ctx 40% · 80K/200K\n');
}

// ── AC-12: rearme ───────────────────────────────────────────────────────────
{
  const id = sid();
  run(pay(id, transcript([asst(150000)], 'r')));
  let r = run(pay(id, transcript([asst(60000)], 'r')));
  const st = estadoDe(id);
  check('AC-12 queda 30%', 'stdout vazio, estado []', `out="${r.out}" estado=${JSON.stringify(st && st.disparados)}`, vazio(r) && st && st.disparados.length === 0);
  r = run(pay(id, transcript([asst(100000)], 'r')));
  check('AC-12 volta a 50%', 'aviso 50%', r.out, r.json && /50%/.test(r.json.systemMessage));
}

// ── AC-13: isolamento ───────────────────────────────────────────────────────
{
  const f = transcript([asst(100000)], 'i');
  const a = sid('A');
  const b = sid('B');
  const antes = fs.readdirSync(CWD).join();
  run(pay(a, f));
  const rb = run(pay(b, f));
  check('AC-13 sessões independentes', 'B recebe aviso', rb.out, rb.json && /50%/.test(rb.json.systemMessage));
  const mal = '../x-' + process.pid;
  run(pay(mal, f));
  const dir = path.join(TMP, 'forge360-context-meter');
  const fora = fs.existsSync(path.join(TMP, 'x-' + process.pid + '.json')) || fs.existsSync(path.join(dir, '..', 'x-' + process.pid + '.json'));
  const saneado = fs.readdirSync(dir).some((n) => n.startsWith('___x-'));
  check('AC-13 session_id com ../', 'grava só dentro do dir de estado', `fora=${fora} saneado=${saneado}`, !fora && saneado);
  check('AC-13 cwd intocado', 'listagem igual', fs.readdirSync(CWD).join(), fs.readdirSync(CWD).join() === antes);
}

// ── AC-14, AC-16 ────────────────────────────────────────────────────────────
{
  const f = transcript([asst(100000), asst(190000, { isSidechain: true }), JSON.stringify({ type: 'assistant', isSidechain: false, message: { usage: { input_tokens: 0, output_tokens: 0 } } }), user()], 'sc');
  const r = run(pay(sid(), f));
  check('AC-14 sidechain e soma 0 ignorados', 'ocupação 100K (aviso 50%)', r.out, r.json && /50%/.test(r.json.systemMessage));
  const trunc = path.join(BASE, 'trunc.jsonl');
  fs.writeFileSync(trunc, 'PARCIAL-sem-json"}}\n' + [asst(100000), user()].join('\n') + '\n{"type":"assistant","message":{"usage":{"input_tok');
  const r2 = run(pay(sid(), trunc));
  check('AC-16 linha final truncada', 'usa última linha completa (50%)', r2.out, r2.json && /50%/.test(r2.json.systemMessage));
}

// ── AC-15: robustez ─────────────────────────────────────────────────────────
{
  const id = sid();
  const casos = [
    ['payload ilegível', run(null, {}, '{nao json')],
    ['payload vazio', run(null, {}, '')],
    ['transcript_path ausente', run({ session_id: id, hook_event_name: 'Stop' })],
    ['arquivo inexistente', run(pay(id, path.join(BASE, 'nao-existe.jsonl')))],
    ['transcript vazio', run(pay(id, transcript([], 'vazio')))],
    ['só linhas inválidas', run(pay(id, transcript(['xx', '{{', '[1'], 'inv')))],
    ['sem assistente com usage', run(pay(id, transcript([user(), JSON.stringify({ type: 'assistant', message: {} })], 'nu')))],
    ['evento desconhecido', run(Object.assign(pay(id, transcript([asst(190000)], 'ev')), { hook_event_name: 'PostToolUse' }))],
  ];
  // diretório de estado não gravável: TEMP aponta para dentro de um arquivo comum
  const arq = path.join(BASE, 'arquivo-comum');
  fs.writeFileSync(arq, 'x');
  const naoGrav = run(pay(sid(), transcript([asst(190000)], 'ng')), { TEMP: arq, TMP: arq, TMPDIR: arq });
  casos.push(['estado não gravável', naoGrav]);
  for (const [nome, r] of casos) check(`AC-15 ${nome}`, 'exit0 stdout vazio', `exit${r.code} out="${r.out}"`, vazio(r));
}

// ── AC-17: transcript grande + latência ─────────────────────────────────────
{
  const grande = path.join(BASE, 'grande.jsonl');
  const linha = JSON.stringify({ type: 'user', message: { content: 'x'.repeat(1000) } }) + '\n';
  const fd = fs.openSync(grande, 'w');
  const bloco = linha.repeat(1000);
  for (let i = 0; i < 21; i++) fs.writeSync(fd, bloco);
  fs.writeSync(fd, asst(100000) + '\n');
  fs.closeSync(fd);
  const tam = fs.statSync(grande).size;
  const r = run(pay(sid(), grande));
  check(`AC-17 transcript ${(tam / 1048576).toFixed(0)} MB`, '≥20MB, aviso 50% (lê só o final)', `${(tam / 1048576).toFixed(1)}MB ${r.out}`, tam >= 20 * 1048576 && r.json && /50%/.test(r.json.systemMessage));
  const mediana = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const semAviso = transcript([asstM(90000, 'claude-opus-5-5', '2.1.335')], 'lat');
  const t1 = [];
  const t2 = [];
  for (let i = 0; i < 5; i++) {
    t1.push(run(pay(sid(), semAviso), { FORGE_CONTEXT_WINDOW: null }).ms);
    t2.push(run(pay(sid(), grande), { FORGE_CONTEXT_WINDOW: null }).ms);
  }
  console.log(`Latência (mediana de 5, informativa, alvo <200ms): sem aviso=${mediana(t1).toFixed(0)}ms; transcript grande=${mediana(t2).toFixed(0)}ms`);
}

// ── AC-2: regressão do validador (cópia temporária com hook plantado sob Stop) ─
{
  const copia = path.join(BASE, 'plugin');
  fs.mkdirSync(copia);
  for (const d of fs.readdirSync(ROOT)) {
    if (d === '.git' || d === 'node_modules') continue;
    fs.cpSync(path.join(ROOT, d), path.join(copia, d), { recursive: true });
  }
  const val = () => spawnSync(process.execPath, [path.join(copia, 'scripts', 'validate.cjs')], { encoding: 'utf8' });
  const v0 = val();
  const hj = path.join(copia, 'hooks', 'hooks.json');
  const j = JSON.parse(fs.readFileSync(hj, 'utf8'));
  j.hooks.Stop.push({ hooks: [{ type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/inexistente.cjs"' }] });
  fs.writeFileSync(hj, JSON.stringify(j));
  const v1 = val();
  const vezes = (v0.stdout.match(/context-meter\.cjs \(node --check\)/g) || []).length;
  check('AC-2 validador limpo', 'exit 0, context-meter 1x no relatório', `exit${v0.status} ocorrências=${vezes}`, v0.status === 0 && vezes === 1);
  check('AC-2 hook plantado sob Stop', 'exit 1', `exit${v1.status}`, v1.status === 1);
}

// ── Relatório ───────────────────────────────────────────────────────────────
for (const id of sessoes) {
  try {
    fs.rmSync(path.join(TMP, 'forge360-context-meter', id + '.json'), { force: true });
  } catch {
    /* ignora */
  }
}
fs.rmSync(BASE, { recursive: true, force: true });

const pad = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n));
console.log(`${pad('', 3)}${pad('Caso', 34)}${pad('Esperado', 40)}Obtido`);
for (const r of rows) console.log(`${r.ok ? 'OK ' : 'XX '}${pad(r.caso, 34)}${pad(r.esperado, 40)}${r.obtido.replace(/\s+/g, ' ').slice(0, 90)}`);
const falhas = rows.filter((r) => !r.ok).length;
console.log(`\n${rows.length} casos, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
