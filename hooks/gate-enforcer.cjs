#!/usr/bin/env node
/**
 * forge360 — Constituição Art. III: Gate obrigatório (FR-6 / STORY-1.2, endurecido na STORY-2.1)
 *
 * Quando um push / PR é detectado E autorizado (shipper, agent_type), valida a story da
 * entrega atual: os IDs `[STORY-x.y]` do assunto do commit HEAD (D-C). Cada story precisa ter
 * Status InReview|Done e `**Veredito: PASS|CONCERNS**` como último veredito da seção `## Gate`.
 * Exceção D-C': todos os commits a enviar só mexem em gestão da raiz ou em .md de docs/.
 *
 * Padrões de hook (architecture.md §Hooks): Node stdlib puro (NFR-1); tolerante a
 * payload ilegível (permite em caso de dúvida); rápido no caminho feliz (NFR-5).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { detectar, ehShipper, override } = require(path.join(__dirname, '_shared.cjs'));

const DOCS_RAIZ = new Set(['MEMORY.md', 'PLANO_DE_ACAO.md', 'ROADMAP.md']);

// Caminho do Git Bash no Windows (/f/x) vira F:/x; demais caminhos ficam como estão.
function normalizar(p) {
  if (process.platform === 'win32') return p.replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:');
  return p;
}

// AC-13: cd/Set-Location compõem contra o cwd; -C resolve contra o resultado.
// Destino com expansão ($ ou crase, ex.: `cd $dir`, `cd "$(git rev-parse --show-toplevel)"`) ou pasta
// inexistente é ignorado: segue valendo a última base válida (no mínimo o cwd).
function resolverBase(cwd, det) {
  let base = cwd;
  const avancar = (d) => {
    if (/[$`]/.test(d)) return;
    const alvo = path.resolve(base, normalizar(d));
    try {
      if (fs.statSync(alvo).isDirectory()) base = alvo;
    } catch {
      /* pasta inexistente: ignora */
    }
  };
  for (const d of det.cds) avancar(d);
  if (det.gitC) avancar(det.gitC);
  return base;
}

function git(base, args) {
  return execFileSync('git', ['-C', base, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 3000,
  });
}

// Raiz do projeto: a docs/stories mais próxima subindo da base até a raiz do git (monorepo).
// Usa `rev-parse --show-prefix` (caminho da base relativo à raiz do git): evita comparar caminhos
// (nomes curtos 8.3, maiúsculas de unidade no Windows). Retorna { proj, rel } (rel = caminho do projeto
// relativo à raiz do git, com / final ou vazio), { proj: null } se não há docs/stories, ou null se o git falhou.
function acharProjeto(base) {
  let prefixo;
  try {
    prefixo = git(base, ['rev-parse', '--show-prefix']).trim();
  } catch {
    return null;
  }
  const partes = prefixo.split('/').filter(Boolean);
  let cur = base;
  for (let subidos = 0; subidos <= partes.length; subidos++) {
    if (fs.existsSync(path.join(cur, 'docs', 'stories'))) {
      const rel = partes.slice(0, partes.length - subidos).join('/');
      return { proj: cur, rel: rel ? rel + '/' : '' };
    }
    cur = path.dirname(cur);
  }
  return { proj: null, rel: '' };
}

// D-C': true só se há arquivos a enviar e todos são documentação DO PROJETO (caminhos relativos a ele;
// arquivo fora do projeto não conta como documentação).
function soDocumentacao(base, rel) {
  let saida;
  try {
    saida = git(base, ['log', '--format=', '--name-only', '--no-renames', '-m', '-z', '@{upstream}..HEAD']);
  } catch {
    return false; // sem upstream / erro do git: sem exceção
  }
  const arquivos = saida.split('\0').filter((f) => f !== '');
  if (!arquivos.length) return false;
  return arquivos.every((f) => {
    if (!f.startsWith(rel)) return false;
    const p = f.slice(rel.length);
    return DOCS_RAIZ.has(p) || (p.startsWith('docs/') && p.endsWith('.md'));
  });
}

// Retorna null se a story passa; senão, o motivo.
function validarStory(storiesDir, id) {
  const arq = `docs/stories/${id}.story.md`;
  let texto;
  try {
    texto = fs.readFileSync(path.join(storiesDir, `${id}.story.md`), 'utf8').replace(/\r\n/g, '\n');
  } catch {
    return `a story ${id} não foi encontrada (esperado: ${arq}).`;
  }
  const status = (texto.match(/^\s*\*\*Status:\*\*\s*(\w+)/m) || [])[1] || '';
  if (status !== 'InReview' && status !== 'Done') {
    return `a story ${id} está com Status "${status || 'ausente'}"; precisa ser InReview ou Done.`;
  }
  // Bloco sob "## Gate": do fim do heading até o próximo "## " ou "---" ou fim.
  const heading = texto.match(/^##\s+Gate\s*$/m);
  let bloco = '';
  if (heading) {
    const resto = texto.slice(heading.index + heading[0].length);
    const delim = resto.search(/^(?:##\s|---\s*$)/m);
    bloco = delim === -1 ? resto : resto.slice(0, delim);
  }
  // Veredito ancorado: vale a ÚLTIMA ocorrência de "Veredito:" no bloco (cada rodada acrescenta o seu).
  const idx = bloco.lastIndexOf('Veredito:');
  const ok = idx !== -1 && /^Veredito:\s*\**\s*(?:PASS|CONCERNS)(?![\w|])(?!\s*\|)/.test(bloco.slice(idx));
  if (!ok) {
    return `a story ${id} não tem "**Veredito: PASS**" nem "**Veredito: CONCERNS**" na seção "## Gate".`;
  }
  return null;
}

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let data;
  try {
    data = JSON.parse(input);
  } catch {
    process.exit(0); // AC-14: payload ilegível não bloqueia
  }

  const cmd = (data && data.tool_input && data.tool_input.command) || '';

  // Só age em push / PR; qualquer outro comando sai na hora (NFR-5).
  const det = detectar(cmd);
  if (!det.tipo) process.exit(0);

  // AC-12: override explícito de emergência (comando, inclusive PowerShell, ou ambiente).
  if (override(cmd)) {
    console.error('[forge360] Gate ignorado por FORGE_GATE_OVERRIDE=1 (escape de emergência).');
    process.exit(0);
  }

  // Só o shipper cruza o gate; push não autorizado é problema do push-authority.
  if (!ehShipper(data)) process.exit(0);

  const base = resolverBase(data.cwd || process.cwd(), det);
  const achado = acharProjeto(base);
  if (!achado) {
    console.error('[forge360] git log falhou (fora de repositório) — gate não aplicável.');
    process.exit(0);
  }
  if (!achado.proj) {
    console.error('[forge360] docs/stories/ ausente — gate não aplicável a este projeto.');
    process.exit(0);
  }
  const storiesDir = path.join(achado.proj, 'docs', 'stories');

  let assunto;
  try {
    assunto = git(achado.proj, ['log', '-1', '--format=%s']).trim();
  } catch {
    console.error('[forge360] git log falhou (sem repositório ou sem commits) — gate não aplicável.');
    process.exit(0);
  }

  // D-C': entrega só de documentação dispensa story (a autoridade já foi exigida acima).
  if (soDocumentacao(achado.proj, achado.rel)) process.exit(0);

  const ids = [...assunto.matchAll(/\[STORY-(\d+\.\d+)\]/g)].map((m) => m[1]);
  if (!ids.length) {
    console.error(
      '[forge360] BLOQUEADO (Constituição Art. III): o commit HEAD não cita a story da entrega.\n' +
        `Assunto: "${assunto}".\n` +
        'Convenção: o assunto do commit termina com [STORY-x.y] (ex.: "feat: algo [STORY-2.1]"), e a story\n' +
        'x.y precisa estar InReview/Done com "**Veredito: PASS|CONCERNS**" na seção "## Gate".\n' +
        'Emergência: FORGE_GATE_OVERRIDE=1.'
    );
    process.exit(2);
  }

  for (const id of [...new Set(ids)]) {
    const motivo = validarStory(storiesDir, id);
    if (motivo) {
      console.error(
        `[forge360] BLOQUEADO (Constituição Art. III): ${motivo}\n` +
          'Rode a skill /gate (agente reviewer) e registre o veredito na seção "## Gate" da story antes do push.\n' +
          'Emergência: FORGE_GATE_OVERRIDE=1.'
      );
      process.exit(2);
    }
  }
  process.exit(0);
});
