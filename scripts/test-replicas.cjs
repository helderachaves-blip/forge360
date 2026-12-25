#!/usr/bin/env node
/**
 * forge360 — testes do mapa de replicação (STORY-2.8, AC-1..AC-4).
 * Node stdlib puro. Fixtures só em os.tmpdir() (mkdtemp), limpas ao final.
 * Uso: node scripts/test-replicas.cjs   (exit 0 só se todos os casos baterem)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'replicas.cjs');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'f360-rep-')));
const CFG = path.join(BASE, 'config');
const P = path.join(BASE, 'partes');
const rows = [];
const ok = (nome, cond, obtido) => rows.push({ nome, ok: !!cond, obtido });
const wf = (p, t) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, t || 'x');
};
const env = Object.assign({}, process.env, { CLAUDE_CONFIG_DIR: CFG });
const rodar = (...a) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8', env, cwd: P });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || ''), ms: Date.now() - t0 };
};
const nomes = (l) => l.map((p) => path.basename(p.pasta || p)).join();
const foto = (d) => fs.readdirSync(d, { withFileTypes: true, recursive: true }).map((e) => e.name).sort().join('|');

try {
  const projeto = (p) => path.join(CFG, 'projects', p.replace(/[^A-Za-z0-9]/g, '-'), 's.jsonl');
  // 16 irmãs: a00 e a01 têm o item; a02 (CLAUDE.md), a03 (.claude) e a04 (sessão) são ativas sem ele.
  for (let i = 0; i < 16; i++) fs.mkdirSync(path.join(P, 'a' + String(i).padStart(2, '0')), { recursive: true });
  wf(path.join(P, 'a00', 'PLANO_A00.md'));
  wf(path.join(P, 'a01', 'PLANO_A01.md'));
  wf(path.join(P, 'a02', 'CLAUDE.md'));
  fs.mkdirSync(path.join(P, 'a03', '.claude'));
  wf(path.join(CFG, 'projects', path.join(P, 'a04').replace(/[^A-Za-z0-9]/g, '-'), 's.jsonl'), JSON.stringify({ cwd: path.join(P, 'a04') }));
  fs.mkdirSync(path.join(CFG, 'projects', path.join(P, 'a05').replace(/[^A-Za-z0-9]/g, '-')), { recursive: true }); // registro vazio
  ['node_modules', 'dist', 'build', '.oculta'].forEach((n) => fs.mkdirSync(path.join(P, n)));
  wf(path.join(P, 'solto.md'));
  let link = true;
  try {
    fs.symlinkSync(path.join(P, 'a00'), path.join(P, 'zz_link'), 'junction');
  } catch {
    link = false;
  }

  const antes = foto(P);
  let r = rodar('PLANO_*.md', '--pasta', path.join(P, 'a00'), '--json');
  let j = JSON.parse(r.out);
  ok('AC-1 quem tem', nomes(j.tem) === 'a01' && j.origemTem.join() === 'PLANO_A00.md', r.out);
  ok('AC-1 ativas sem o item: CLAUDE.md, .claude e sessão', nomes(j.ativasSem) === 'a02,a03,a04', nomes(j.ativasSem));
  ok('AC-1 inativas sem o item', j.inativasSem.length === 11, nomes(j.inativasSem));
  ok('AC-2 ignora pastas técnicas, ocultas e links', !/node_modules|dist|build|oculta|zz_link/.test(r.out) && link, r.out);
  r = rodar('PLANO_*.md', '--pasta', path.join(P, 'a00'));
  ok('AC-1 texto traz os mesmos grupos', r.status === 0 && r.out.includes('Já têm: 1') && r.out.includes('Ativas sem o padrão: 3') && r.out.includes('Inativas sem o padrão (só com pedido expresso): 11'), r.out);
  ok('AC-2 nada foi gravado', foto(P) === antes, '');

  wf(path.join(P, 'a06', 'docs', 'modelo.md'));
  j = JSON.parse(rodar('docs/modelo.md', '--pasta', path.join(P, 'a00'), '--json').out);
  ok('Item em subpasta', nomes(j.tem) === 'a06' && j.origemTem.length === 0, JSON.stringify(j.tem));
  j = JSON.parse(rodar('docs\\modelo.md', '--pasta', path.join(P, 'a00'), '--json').out);
  ok('Item com barra invertida', nomes(j.tem) === 'a06', JSON.stringify(j.tem));
  wf(path.join(P, 'a07', 'aXmd'));
  j = JSON.parse(rodar('a.md', '--pasta', path.join(P, 'a00'), '--json').out);
  ok('Ponto do nome é literal', j.tem.length === 0, JSON.stringify(j.tem));

  for (const ruim of ['', '../fora.md', 'a/../../b', path.join(P, 'solto.md'), 'x*/y.md']) {
    r = rodar(ruim, '--pasta', path.join(P, 'a00'));
    ok(`Item recusado: ${JSON.stringify(ruim.replace(BASE, '<base>'))}`, r.status === 1 && !r.out.includes('inesperado'), r.out);
  }
  ok('Origem inexistente', rodar('x.md', '--pasta', path.join(P, 'nao')).status === 1, '');

  j = JSON.parse(rodar('PLANO_*.md', '--pasta', path.join(P, 'a00'), '--pastas', 'a01; a02;a09;sumiu;a01', '--json').out);
  ok('AC-4 lista pronta, sem repetir, aponta inexistente', j.fonte === 'lista' && nomes(j.tem) === 'a01' && nomes(j.ativasSem) === 'a02' && nomes(j.inativasSem) === 'a09' && nomes(j.inexistentes) === 'sumiu', JSON.stringify(j));
  ok('AC-4 lista vazia é recusada', rodar('x.md', '--pastas', ' ; ').status === 1, '');

  // Gate 2.8: nomes de registro iguais não tornam ativa a pasta errada
  const H = path.join(BASE, 'homonimas');
  ['x 1', 'x-1', 'x_1', 'origem'].forEach((n) => fs.mkdirSync(path.join(H, n), { recursive: true }));
  wf(projeto(path.join(H, 'x_1')), JSON.stringify({ cwd: path.join(H, 'x_1') }));
  j = JSON.parse(rodar('y.md', '--pasta', path.join(H, 'origem'), '--json').out);
  ok('Sessão conta só para a pasta certa', nomes(j.ativasSem) === 'x_1' && j.inativasSem.length === 2, nomes(j.ativasSem));
  if (process.platform === 'win32') {
    j = JSON.parse(rodar('y.md', '--pasta', path.join(H, 'ORIGEM'), '--json').out);
    ok('Origem com outra caixa não vira irmã de si mesma', !nomes([...j.ativasSem, ...j.inativasSem]).includes('origem'), r.out);
    j = JSON.parse(rodar('y.md', '--pasta', path.join(P, 'a00'), '--pastas', 'A00;a02;A02', '--json').out);
    ok('Lista sem a origem nem repetidas em outra caixa', j.ativasSem.length === 1 && !j.tem.length, JSON.stringify(j));
  }

  const V = path.join(BASE, 'repos');
  ['r1/.git', 'r2/.git', 'r3'].forEach((n) => fs.mkdirSync(path.join(V, n), { recursive: true }));
  r = rodar('y.md', '--pasta', path.join(V, 'r1'));
  ok('Raiz de repositório não é comparada com vizinhas', r.out.includes('raiz de um repositório') && !/r2|r3/.test(r.out.replace(BASE, '')), r.out);
  j = JSON.parse(rodar('y.md', '--pasta', path.join(V, 'r3'), '--json').out);
  ok('Vizinha com .git próprio não é irmã', !j.inativasSem.length && !j.ativasSem.length, JSON.stringify(j));

  const M = path.join(BASE, 'muitas');
  for (let i = 0; i < 5002; i++) fs.mkdirSync(path.join(M, 'd' + i), { recursive: true });
  r = rodar('README.md', '--pasta', path.join(M, 'd0'));
  ok('AC-3 5 mil irmãs em menos de 2 s, com aviso de corte', r.ms < 2000 && r.out.includes('ATENÇÃO'), `${r.ms} ms`);
  console.log(`AC-3: ${r.ms} ms`);
} finally {
  fs.rmSync(BASE, { recursive: true, force: true });
}

const falhas = rows.filter((r) => !r.ok);
for (const r of rows) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.nome}${r.ok ? '' : `\n       obtido: ${r.obtido}`}`);
console.log(`\n${rows.length - falhas.length}/${rows.length} casos OK`);
process.exit(falhas.length ? 1 : 0);
