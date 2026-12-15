#!/usr/bin/env node
/**
 * forge360 — file-guard (STORY-2.6, FR-12): pede confirmação (ask, nunca exit 2) quando algo NOVO
 * criaria pasta ou fere nome/limites, só dentro das raízes de `raizes_arquivo` (D-A a D-G, D-K, D-L).
 * Arquivo que já existe passa; fora das raízes passa; na dúvida, permite. Guard-rail de texto, não sandbox.
 * Node stdlib puro (NFR-1). Setor, assunto, pasta mista e artigos ficam com a skill /arquivar.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { lexar, destinoCd } = require(path.join(__dirname, '_shared.cjs'));

// Limites da taxonomia (iguais aos de skills/arquivar/taxonomia.md; a suíte confere).
const LIMITE_PASTA = 25;
const LIMITE_ARQUIVO = 40;
const LIMITE_CAMINHO = 180;

const PREPOSICOES = new Set(['DE', 'DA', 'DO', 'DOS']); // D-D: DAS fica fora (guia do Simples Nacional)
const MARCADORES_PROJETO = ['.git', 'package.json', 'pyproject.toml', 'pubspec.yaml']; // D-E
// D-K: pastas padrão de desenvolvimento (além das iniciadas por `.`) e pastas em que tudo passa.
const PASTAS_PADRAO_DEV = new Set([
  'node_modules', 'dist', 'build', 'coverage', 'src', 'app', 'lib', 'components', 'pages', 'public',
  'assets', 'styles', 'config', 'scripts', 'docs', 'test', 'tests', '__tests__', 'migrations',
]);
const PASTAS_LIVRES = new Set(['.git', 'node_modules', 'dist', 'build']);
const ARQUIVOS_FERRAMENTA = new Set(
  ['package.json', 'claude.md', 'memory.md', 'plano_de_acao.md', 'roadmap.md', 'readme.md']
);

const win = process.platform === 'win32';

// Caminho do Git Bash no Windows (/f/x) vira F:/x.
const normalizar = (p) => (win ? p.replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:') : p);
const resolver = (base, p) => path.resolve(base, normalizar(p));

// Pertence à raiz? Compara com path.relative (no Windows ignora maiúsculas). Devolve o relativo ou null.
function relativo(raiz, alvo) {
  const rel = path.relative(raiz, alvo);
  if (rel === '' || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return null;
  return rel;
}

const existe = (p) => {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
};

function projetoDeCodigo(alvo, raiz) {
  let d = path.dirname(alvo);
  while (relativo(raiz, d) !== null) {
    if (MARCADORES_PROJETO.some((m) => existe(path.join(d, m)))) return true;
    const pai = path.dirname(d);
    if (pai === d) break;
    d = pai;
  }
  return false;
}

// Violações de nome (D-D, D-L). arquivo=true: vírgula entre dígitos aceita e extensão fora da regra de maiúsculas.
function violacoes(nome, arquivo) {
  const v = [];
  let stem = nome;
  if (arquivo) {
    const i = nome.lastIndexOf('.');
    if (i > 0) stem = nome.slice(0, i);
  }
  const achou = { min: false, acento: false };
  const proibidos = new Set();
  for (let i = 0; i < stem.length; i++) {
    const c = stem[i];
    if (/[A-Z0-9 _-]/.test(c)) continue;
    if (c === ',' && arquivo && /\d/.test(stem[i - 1] || '') && /\d/.test(stem[i + 1] || '')) continue;
    if (/[a-z]/.test(c)) achou.min = true;
    else if (c.normalize('NFD') !== c && /[A-Za-z]/.test(c.normalize('NFD')[0])) {
      achou.acento = true;
      if (c !== c.toUpperCase()) achou.min = true;
    } else proibidos.add(c);
  }
  if (achou.min) v.push('minúsculas');
  if (achou.acento) v.push('acento');
  if (proibidos.size) v.push(`caractere não permitido (${[...proibidos].map((c) => `"${c}"`).join(' ')})`);
  const preps = stem.split(/[ _-]+/).filter((p) => PREPOSICOES.has(p.toUpperCase()));
  if (preps.length) v.push(`preposição (${[...new Set(preps.map((p) => p.toUpperCase()))].join(', ')})`);
  const lim = arquivo ? LIMITE_ARQUIVO : LIMITE_PASTA;
  if (nome.length > lim) v.push(`${nome.length} caracteres (limite ${lim})`);
  return v;
}

/**
 * Avalia a criação de `alvo` (arquivo ou pasta) e devolve a lista de motivos (vazia = passa).
 * ehArquivo: Write → true; mkdir/New-Item → false.
 */
function avaliar(alvo, ehArquivo, raizes) {
  const tmp = os.tmpdir();
  const claude = path.join(os.homedir(), '.claude');
  if (relativo(tmp, alvo) !== null || relativo(claude, alvo) !== null) return [];
  let raiz = null;
  let rel = null;
  for (const r of raizes) {
    rel = relativo(r, alvo);
    if (rel !== null) {
      raiz = r;
      break;
    }
  }
  if (raiz === null || existe(alvo)) return [];

  const partes = rel.split(path.sep);
  // Primeiro trecho que ainda não existe; daí em diante tudo é novo.
  let atual = raiz;
  let n = 0;
  for (; n < partes.length; n++) {
    atual = path.join(atual, partes[n]);
    if (!existe(atual)) break;
  }
  const novasPastas = partes.slice(n, ehArquivo ? partes.length - 1 : partes.length);
  const pastasNovasCaminhos = [];
  let acc = path.join(raiz, ...partes.slice(0, n));
  for (const p of novasPastas) {
    acc = path.join(acc, p);
    pastasNovasCaminhos.push(acc);
  }
  const nomeArquivo = ehArquivo ? partes[partes.length - 1] : null;
  const motivos = [];

  if (projetoDeCodigo(alvo, raiz)) {
    // D-E/D-K: sem regra de nome; pasta nova só passa se for padrão de desenvolvimento.
    if (partes.slice(0, -1).some((p) => PASTAS_LIVRES.has(p.toLowerCase()))) return [];
    const fora = novasPastas.filter((p) => !p.startsWith('.') && !PASTAS_PADRAO_DEV.has(p.toLowerCase()));
    if (fora.length) {
      const caminhos = pastasNovasCaminhos.filter((c, i) => fora.includes(novasPastas[i]));
      motivos.push(`criaria pasta nova em projeto de código: ${caminhos.join(', ')}`);
    }
    return motivos;
  }

  if (novasPastas.length) motivos.push(`criaria pasta nova: ${pastasNovasCaminhos.join(', ')}`);
  novasPastas.forEach((p) => {
    const v = violacoes(p, false);
    if (v.length) motivos.push(`pasta "${p}": ${v.join('; ')}`);
  });
  if (nomeArquivo && !nomeArquivo.startsWith('.') && !ARQUIVOS_FERRAMENTA.has(nomeArquivo.toLowerCase())) {
    const v = violacoes(nomeArquivo, true);
    if (v.length) motivos.push(`arquivo "${nomeArquivo}": ${v.join('; ')}`);
  }
  if (alvo.length > LIMITE_CAMINHO) motivos.push(`caminho com ${alvo.length} caracteres (limite ${LIMITE_CAMINHO})`);
  return motivos;
}

// D-F: só caminho literal; variável, curinga ou expansão passam sem pergunta.
const dinamico = (t) => /[$*?%{}[\]]/.test(t) || t.startsWith('~');

// Tira redirecionamentos (com descritor e destino) e comentários do texto, respeitando aspas, antes do
// lexar (que descarta < e > e já perderia a informação). # só é comentário no início de palavra, até o fim da linha.
function limpar(cmd) {
  const out = []; // vetor de caracteres: acrescentar e olhar o fim são O(1); a função toda é linear
  let aspa = null;
  const sepPalavra = (c) => c === undefined || /[\s;&|()]/.test(c);
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (aspa) {
      if (c === aspa) aspa = null;
      out.push(c);
    } else if (c === '"' || c === "'") {
      aspa = c;
      out.push(c);
    } else if (c === '#' && sepPalavra(cmd[i - 1])) {
      while (i + 1 < cmd.length && cmd[i + 1] !== '\n' && cmd[i + 1] !== '\r') i++;
    } else if (c === '>' || c === '<' || (c === '&' && cmd[i + 1] === '>')) {
      // descritor colado (2>, 1>>): dígitos finais precedidos de espaço ou do início
      let k = out.length;
      while (k > 0 && out[k - 1] >= '0' && out[k - 1] <= '9') k--;
      if (k < out.length && (k === 0 || /\s/.test(out[k - 1]))) out.length = k;
      while (cmd[i] === '>' || cmd[i] === '<' || cmd[i] === '&') i++;
      while (cmd[i] === ' ' || cmd[i] === '\t') i++;
      if (cmd[i] === '"' || cmd[i] === "'") {
        const q = cmd[i++];
        while (i < cmd.length && cmd[i] !== q) i++;
        i++;
      } else {
        while (i < cmd.length && !sepPalavra(cmd[i])) i++;
      }
      i--;
      out.push(' ');
    } else out.push(c);
  }
  return out.join('');
}

function pastasDoShell(cmd, cwd) {
  // Saída rápida: sem mkdir/md/new-item/ni como palavra, nada a conferir (evita limpar/lexar em texto grande).
  if (!/(^|[\s;&|()"'\\/])(mkdir|md|new-item|ni)(?=$|[\s;&|()"'])/i.test(cmd)) return [];
  const alvos = [];
  let base = cwd;
  for (const seg of lexar(limpar(cmd))) {
    const cd = destinoCd(seg);
    if (cd !== null) {
      if (!dinamico(cd)) {
        const novo = resolver(base, cd);
        try {
          if (fs.statSync(novo).isDirectory()) base = novo;
        } catch {
          /* pasta inexistente: mantém a base */
        }
      }
      continue;
    }
    const cmdNome = seg[0].t.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
    const args = seg.slice(1).map((w) => w.t);
    if (cmdNome === 'mkdir' || cmdNome === 'md') {
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-m' || a === '--mode') i++;
        else if (!a.startsWith('-') && !dinamico(a)) alvos.push(resolver(base, a));
      }
    } else if (cmdNome === 'new-item' || cmdNome === 'ni') {
      let tipo = null;
      let caminho = null;
      let nome = null;
      const posicionais = [];
      for (let i = 0; i < args.length; i++) {
        const f = args[i].toLowerCase();
        if (f === '-itemtype' || f === '-type') tipo = args[++i];
        else if (f === '-path' || f === '-literalpath') caminho = args[++i];
        else if (f === '-name') nome = args[++i];
        else if (f === '-value') i++;
        else if (!f.startsWith('-')) posicionais.push(args[i]);
      }
      if (!tipo || !/^(directory|dir)$/i.test(tipo)) continue;
      if (caminho === null && posicionais.length) caminho = posicionais[0];
      if ([caminho, nome].some((x) => x && dinamico(x))) continue;
      if (caminho === null && nome === null) continue;
      alvos.push(resolver(base, nome !== null ? path.join(caminho || '.', nome) : caminho));
    }
  }
  return alvos;
}

function ask(motivos) {
  const reason =
    '[forge360] Criação nova na área vigiada (taxonomia 360IA). ' +
    motivos.join(' | ') +
    '. Para indicar outro destino ou nome: vá em "No", tecle Tab e escreva. Claude: se houver indicação, siga-a; sem ela, use /arquivar para propor destino e nome.';
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason } })
  );
}

function main() {
  const brutas = (process.env.CLAUDE_PLUGIN_OPTION_RAIZES_ARQUIVO || '').split(';').map((s) => s.trim()).filter(Boolean);
  if (!brutas.length) return;
  const raizes = brutas.map((r) => path.resolve(normalizar(r)));
  let data;
  try {
    data = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const ti = (data && data.tool_input) || {};
  const cwd = path.resolve(normalizar(typeof data.cwd === 'string' && data.cwd ? data.cwd : process.cwd()));
  const motivos = [];
  if (data.tool_name === 'Write') {
    if (typeof ti.file_path !== 'string' || !ti.file_path) return;
    motivos.push(...avaliar(resolver(cwd, ti.file_path), true, raizes));
  } else if (typeof ti.command === 'string') {
    for (const alvo of pastasDoShell(ti.command, cwd)) motivos.push(...avaliar(alvo, false, raizes));
  }
  if (motivos.length) ask(motivos);
}

if (require.main === module) {
  try {
    main();
  } catch {
    /* na dúvida, permite */
  }
  process.exit(0);
}

module.exports = { LIMITE_PASTA, LIMITE_ARQUIVO, LIMITE_CAMINHO };
