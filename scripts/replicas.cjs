#!/usr/bin/env node
/**
 * forge360 — mapa de replicação (FR-12, FR-13 / STORY-2.8)
 *
 * Mostra em quais pastas equivalentes um padrão (arquivo ou pasta) já existe e em quais falta.
 * Equivalente = irmã direta da pasta de origem. Ativa = tem CLAUDE.md, .claude/ ou sessão própria.
 * Somente leitura. Node stdlib puro.
 *
 *   node replicas.cjs ITEM [--pasta ORIGEM] [--pastas "A;B;C"] [--json]
 *
 * ITEM é relativo à pasta (ex.: README.md, docs/modelo.md) e aceita * no último trecho (PLANO_*.md).
 * --pastas troca as irmãs por uma lista pronta, relativa à pasta atual ou absoluta.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const LIMITE = 5000;
const NIVEIS = 4;
const IGNORADAS = new Set(['node_modules', 'dist', 'build']);

const pastaClaude = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const apelido = (p) => path.resolve(p).replace(/[^A-Za-z0-9]/g, '-');

class Aviso extends Error {}

// Compara caminhos sem diferenciar maiúsculas no Windows.
const chave = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));

// Pasta em que a sessão foi aberta: primeiro "cwd" do registro.
function primeiraPasta(arquivo) {
  let fd;
  try {
    fd = fs.openSync(arquivo, 'r');
    const buf = Buffer.alloc(256 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    for (const l of buf.toString('utf8', 0, n).split('\n')) {
      if (!l.includes('"cwd"')) continue;
      try {
        const j = JSON.parse(l);
        if (j && typeof j.cwd === 'string') return j.cwd;
      } catch {
        /* linha cortada */
      }
    }
  } catch {
    /* ilegível */
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return null;
}

// O nome da pasta de registro é ambíguo ("a 1" e "a-1" dão o mesmo) e encurtado em caminho longo:
// ele só pré-seleciona; quem confirma é o "cwd".
function pastasComSessao() {
  const raiz = path.join(pastaClaude(), 'projects');
  let dirs = [];
  try {
    dirs = fs.readdirSync(raiz);
  } catch {
    /* sem registros */
  }
  const porNome = new Map(dirs.map((d) => [d.toLowerCase(), d]));
  return (pasta) => {
    const nome = apelido(pasta).toLowerCase();
    const candidatas = nome.length > 180 ? dirs.filter((d) => d.toLowerCase().startsWith(nome.slice(0, 180))) : [porNome.get(nome)].filter(Boolean);
    return candidatas.some((d) => listarNomes(path.join(raiz, d)).some((n) => {
      const cwd = n.endsWith('.jsonl') && primeiraPasta(path.join(raiz, d, n));
      return cwd && chave(cwd) === chave(pasta);
    }));
  };
}

function listarNomes(pasta) {
  try {
    return fs.readdirSync(pasta);
  } catch {
    return [];
  }
}

function validarItem(item) {
  const trechos = String(item || '').split(/[\\/]+/).filter((t) => t && t !== '.');
  if (!trechos.length || trechos.includes('..') || path.isAbsolute(String(item)) || /^[A-Za-z]:/.test(item)) {
    throw new Aviso('Informe o item em caminho relativo à pasta, sem "..". Ex.: README.md, docs/modelo.md, PLANO_*.md');
  }
  if (trechos.slice(0, -1).some((t) => t.includes('*'))) throw new Aviso('O * só vale no último trecho do item.');
  return trechos;
}

// Nomes encontrados para o item dentro da pasta ([] = não tem).
function achar(pasta, trechos, nomesDaPasta) {
  const ultimo = trechos[trechos.length - 1];
  const nomes = trechos.length === 1 && nomesDaPasta ? nomesDaPasta : listarNomes(path.join(pasta, ...trechos.slice(0, -1)));
  const igual = process.platform === 'win32' ? 'i' : '';
  const re = new RegExp('^' + ultimo.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*') + '$', igual);
  return nomes.filter((n) => re.test(n));
}

// isDirectory() é falso para link simbólico e junção: não são seguidos.
const visivel = (d) => d.isDirectory() && !d.name.startsWith('.') && !IGNORADAS.has(d.name.toLowerCase());

function irmas(origem) {
  const pai = path.dirname(origem);
  if (pai === origem) return { pastas: [], cortou: false };
  let entradas;
  try {
    entradas = fs.readdirSync(pai, { withFileTypes: true });
  } catch (e) {
    throw new Aviso(`Não consegui ler ${pai} (${e.code}).`);
  }
  const pastas = entradas
    .filter((d) => visivel(d) && chave(path.join(pai, d.name)) !== chave(origem))
    .map((d) => path.join(pai, d.name))
    .sort();
  return { pastas: pastas.slice(0, LIMITE), cortou: pastas.length > LIMITE };
}

const ehPasta = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

function ativa(pasta, nomes, temSessao) {
  return nomes.includes('CLAUDE.md') || nomes.includes('.claude') || temSessao(pasta);
}

// Partes ativas abaixo da pasta, até 4 níveis. Pasta com .git próprio é outro projeto: não entra nem é percorrida.
function partesAtivas(raiz) {
  const temSessao = pastasComSessao();
  const achadas = [];
  const ilegiveis = [];
  let fila = [path.resolve(raiz)];
  let vistas = 0;
  for (let nivel = 0; nivel < NIVEIS && fila.length; nivel++) {
    const proxima = [];
    for (const pai of fila) {
      let entradas = [];
      try {
        entradas = fs.readdirSync(pai, { withFileTypes: true });
      } catch {
        ilegiveis.push(pai);
        continue;
      }
      for (const d of entradas.filter(visivel)) {
        if (++vistas > LIMITE) return { pastas: achadas, ilegiveis, cortou: true };
        const p = path.join(pai, d.name);
        const nomes = listarNomes(p);
        if (nomes.includes('.git')) continue;
        if (ativa(p, nomes, temSessao)) achadas.push(p);
        proxima.push(p);
      }
    }
    fila = proxima;
  }
  return { pastas: achadas, ilegiveis, cortou: false };
}

// Irmãs ativas da pasta. Raiz de repositório não tem irmãs: as vizinhas são outros projetos.
function irmasAtivas(origem) {
  if (listarNomes(origem).includes('.git')) return [];
  const temSessao = pastasComSessao();
  return irmas(path.resolve(origem)).pastas.filter((p) => {
    const nomes = listarNomes(p);
    return !nomes.includes('.git') && ativa(p, nomes, temSessao);
  });
}

function mapear(item, origem, lista) {
  const trechos = validarItem(item);
  const base = path.resolve(origem);
  if (!ehPasta(base)) throw new Aviso(`A pasta ${base} não existe.`);
  const { pastas, cortou } = lista ? { pastas: [...new Map(lista.map((p) => [chave(p), path.resolve(p)])).values()].filter((p) => chave(p) !== chave(base)), cortou: false } : irmas(base);
  const r = { item: trechos.join('/'), origem: base, origemTem: achar(base, trechos), fonte: lista ? 'lista' : 'irmas', tem: [], ativasSem: [], inativasSem: [], inexistentes: [], cortou };
  const temSessao = pastasComSessao();
  // Mesma regra da /conectores: pasta com .git próprio é outro projeto, e raiz de repositório não tem irmãs.
  r.raizDeRepositorio = !lista && listarNomes(base).includes('.git');
  for (const p of r.raizDeRepositorio ? [] : pastas) {
    if (lista && !ehPasta(p)) {
      r.inexistentes.push(p);
      continue;
    }
    const nomes = listarNomes(p);
    if (!lista && nomes.includes('.git')) continue;
    const achados = achar(p, trechos, nomes);
    if (achados.length) r.tem.push({ pasta: p, nomes: achados });
    else (ativa(p, nomes, temSessao) ? r.ativasSem : r.inativasSem).push(p);
  }
  return r;
}

function imprimir(r) {
  const o = [`Padrão: ${r.item}`, `Origem: ${r.origem} (${r.origemTem.length ? 'tem: ' + r.origemTem.join(', ') : 'ainda não tem'})`, `Comparada com: ${r.fonte === 'lista' ? 'lista informada' : 'pastas irmãs'}`];
  const bloco = (titulo, itens) => {
    o.push('', `${titulo}: ${itens.length}`);
    itens.forEach((i) => o.push(`- ${i}`));
  };
  bloco('Já têm', r.tem.map((t) => `${path.basename(t.pasta)} (${t.nomes.join(', ')})`));
  bloco('Ativas sem o padrão', r.ativasSem.map((p) => path.basename(p)));
  bloco('Inativas sem o padrão (só com pedido expresso)', r.inativasSem.map((p) => path.basename(p)));
  if (r.inexistentes.length) bloco('Na lista, mas não existem', r.inexistentes);
  if (r.raizDeRepositorio) o.push('', 'Esta pasta é a raiz de um repositório: as vizinhas são outros projetos e não foram comparadas. Use --pastas para informar a lista.');
  if (r.cortou) o.push('', `ATENÇÃO: há mais de ${LIMITE} pastas; só as primeiras ${LIMITE} foram conferidas.`);
  return o.join('\n');
}

const separarLista = (texto) => String(texto || '').split(';').map((p) => p.trim()).filter(Boolean);

function main(argv) {
  let origem = process.cwd();
  let lista = null;
  let json = false;
  const livres = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--pasta') origem = argv[++i] || '.';
    else if (argv[i] === '--pastas') lista = separarLista(argv[++i]);
    else if (argv[i] === '--json') json = true;
    else livres.push(argv[i]);
  }
  if (lista && !lista.length) throw new Aviso('A lista de --pastas está vazia.');
  const r = mapear(livres.join(' '), origem, lista);
  console.log(json ? JSON.stringify(r, null, 2) : imprimir(r));
}

module.exports = { Aviso, pastaClaude, apelido, chave, primeiraPasta, irmasAtivas, partesAtivas, separarLista };

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e instanceof Aviso ? e.message : `Erro inesperado: ${e.message}`);
    process.exit(1);
  }
}
