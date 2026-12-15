/**
 * forge360 — módulo compartilhado dos hooks de governança (STORY-2.1, D-D).
 * Não é um hook registrado em hooks.json (prefixo `_`): é usado por push-authority e gate-enforcer.
 * Node stdlib puro (NFR-1). Três funções: detectar, ehShipper, override.
 *
 * A detecção usa um tokenizador que respeita aspas (tempo linear, sem regex com backtracking):
 * o comando vira segmentos (separados por ; & | ( ) crase e quebra de linha) de palavras; palavras
 * entre aspas com espaço são analisadas de novo (`bash -c "git …"`).
 */
'use strict';

const OPCOES_GIT_COM_VALOR = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env']);
const CDS = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd']);
const PROFUNDIDADE_MAX = 4;

function lexar(cmd) {
  // Continuação de linha (barra ou crase antes da quebra) une as linhas.
  cmd = cmd.replace(/\\\r?\n|`\r?\n/g, ' ');
  const segs = [[]];
  let w = null;
  let aspa = null;
  const fim = () => {
    if (w) segs[segs.length - 1].push(w);
    w = null;
  };
  const sep = () => {
    fim();
    if (segs[segs.length - 1].length) segs.push([]);
  };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (aspa) {
      if (c === aspa) aspa = null;
      else w.t += c;
      continue;
    }
    if (c === '"' || c === "'") {
      aspa = c;
      if (!w) w = { t: '', q: false };
      w.q = true;
      continue;
    }
    if (c === '\n' || c === '\r') sep();
    else if (c === ' ' || c === '\t' || c === '<' || c === '>') fim(); // redirecionamento termina a palavra
    else if (';&|()`'.includes(c)) sep();
    else {
      if (!w) w = { t: '', q: false };
      w.t += c;
    }
  }
  fim(); // aspa sem fechar: o resto vira uma palavra entre aspas e é analisado na recursão
  return segs.filter((s) => s.length);
}

const nomeBase = (t) => t.split(/[\\/]/).pop().toLowerCase();

function destinoCd(seg) {
  if (!CDS.has(nomeBase(seg[0].t))) return null;
  for (const w of seg.slice(1)) {
    if (/^(-path|-literalpath|\/d)$/i.test(w.t)) continue;
    return w.t;
  }
  return null;
}

// Os analisadores devolvem { r, fim }: r = { tipo, gitC? } ou null; fim = índice até onde consumiram
// palavras, para o laço principal continuar dali (cada palavra é lida um número constante de vezes: linear).
function analisarGit(seg, idx) {
  let gitC = null;
  let j = idx + 1;
  while (j < seg.length) {
    const t = seg[j].t;
    if (OPCOES_GIT_COM_VALOR.has(t)) {
      if (t === '-C' && seg[j + 1]) gitC = seg[j + 1].t; // vários -C: vale o último
      j += 2;
    } else if (t.startsWith('-')) {
      j += 1;
    } else {
      // subcomando = primeiro token não-opção
      return { r: t === 'push' ? { tipo: 'push', gitC } : null, fim: j };
    }
  }
  return { r: null, fim: j };
}

function analisarGh(seg, idx) {
  const n = seg.length;
  // Posicionais, pulando opções (-R/--repo com valor separado, --repo=x, flags).
  let pos0 = null;
  let pos1 = null;
  let k = idx + 1;
  for (; k < n && pos1 === null; k++) {
    const t = seg[k].t;
    if (t === '-R' || t === '--repo') k++;
    else if (!t.startsWith('-')) {
      if (pos0 === null) pos0 = t;
      else pos1 = t;
    }
  }
  if (pos0 === 'pr' && (pos1 === 'create' || pos1 === 'merge')) return { r: { tipo: 'pr' }, fim: k };
  if (pos0 !== 'api') return { r: null, fim: k };

  // gh api: uma única passada pelo resto do segmento.
  let merge = false;
  let endpoint = false;
  let metodo = false;
  let campo = false;
  for (let m = idx + 1; m < n; m++) {
    const t = seg[m].t;
    if (/pulls\/\d+\/merge\b/.test(t)) merge = true;
    else if (!t.startsWith('-') && /(?:^|\/)pulls\/?(?:\?.*)?$/.test(t)) endpoint = true;
    if ((t === '-X' || t === '--method') && m + 1 < n && /^(POST|PUT)$/i.test(seg[m + 1].t)) metodo = true;
    else if (/^-X(POST|PUT)$/i.test(t) || /^--method=(POST|PUT)$/i.test(t)) metodo = true;
    else if (/^-[fF]/.test(t) || /^--(field|raw-field|input)(=|$)/.test(t)) campo = true;
  }
  return { r: merge || (endpoint && (metodo || campo)) ? { tipo: 'pr' } : null, fim: n };
}

function analisar(cmd, cds, prof) {
  for (const seg of lexar(cmd)) {
    if (prof < PROFUNDIDADE_MAX) {
      for (const w of seg) {
        if (w.q && /\s/.test(w.t)) {
          const n0 = cds.length;
          const r = analisar(w.t, cds, prof + 1);
          if (r) return r;
          cds.length = n0; // cds do trecho entre aspas não valem fora dele
        }
      }
    }
    const cd = destinoCd(seg);
    if (cd !== null) {
      cds.push(cd);
      continue;
    }
    for (let i = 0; i < seg.length; i++) {
      const nome = nomeBase(seg[i].t);
      let a = null;
      if (nome === 'git' || nome === 'git.exe') a = analisarGit(seg, i);
      else if (nome === 'gh' || nome === 'gh.exe') a = analisarGh(seg, i);
      if (!a) continue;
      if (a.r) return { tipo: a.r.tipo, gitC: a.r.gitC || null, cds: cds.slice() };
      i = Math.max(i, a.fim - 1); // palavras já consumidas não são reanalisadas
    }
  }
  return null;
}

/**
 * Detecta push / criação-merge de PR no texto do comando.
 * Retorna { tipo: 'push'|'pr'|null, gitC: string|null, cds: string[] }.
 * gitC = valor de `-C` do git; cds = destinos de cd/Set-Location que precedem o comando (em ordem).
 */
function detectar(cmd) {
  const r = analisar(typeof cmd === 'string' ? cmd : '', [], 0);
  return r || { tipo: null, gitC: null, cds: [] };
}

/** D-A: o shipper é reconhecido pelo agent_type do payload (T-1: `forge360:shipper`). */
function ehShipper(data) {
  return !!data && data.agent_type === 'forge360:shipper';
}

/** Override de emergência do gate: texto do comando (Bash e PowerShell) ou ambiente. */
function override(cmd) {
  const txt = typeof cmd === 'string' ? cmd : '';
  return (
    /(?:^|[\s;&|(])(?:\$env:)?FORGE_GATE_OVERRIDE\s*=\s*['"]?1['"]?(?![\w.])/.test(txt) ||
    process.env.FORGE_GATE_OVERRIDE === '1'
  );
}

module.exports = { detectar, ehShipper, override, lexar, destinoCd };
