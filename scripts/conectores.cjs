#!/usr/bin/env node
/**
 * forge360 — conectores sob medida (FR-13 / STORY-2.7)
 *
 * Mede quanto cada conector MCP ocupa no início da sessão, cruza com o uso real no
 * projeto e liga/desliga por projeto, em `.claude/settings.local.json` (permissions.deny).
 *
 *   node conectores.cjs listar   [--pasta DIR] [--json]
 *   node conectores.cjs desligar NOME [--pasta DIR] [--sim]
 *   node conectores.cjs ligar    NOME [--pasta DIR] [--sim]
 *
 * Sem --sim, ligar/desligar só mostram o que seria feito. Node stdlib puro, sem rede.
 * Privacidade (D-G): dos registros saem só nomes de conector, contagens e pastas.
 * O formato dos registros é interno do Claude Code e pode mudar: toda a leitura dele
 * fica em `lerSessao`; sem dado reconhecido, o resultado é "sem dados".
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// Cortes da D-F
const PESADO = 5000; // tokens
const MAX_SESSOES = 10;
const MIN_SESSOES = 3;
// Gêmeos (AC-3): o mínimo evita casar conectores que só têm as ferramentas de login.
const GEMEO_IGUAIS = 0.8;
const GEMEO_MINIMO = 5;
const CARACTERES_POR_TOKEN_NOME = 2; // medido na STORY-2.7
const CARACTERES_POR_TOKEN_TEXTO = 4;

const NOME_VALIDO = /^[A-Za-z0-9_-]{1,128}$/;
const win = process.platform === 'win32';

const pastaClaude = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const normalizar = (nome) => String(nome).replace(/[^A-Za-z0-9_-]/g, '_');
const chave = (p) => (win ? path.resolve(p).toLowerCase() : path.resolve(p));
const apelido = (p) => path.resolve(p).replace(/[^A-Za-z0-9]/g, '-');

function dentroDe(pasta, raiz) {
  const rel = path.relative(chave(raiz), chave(pasta));
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

function partes(ferramenta) {
  const m = /^mcp__(.+?)__(.+)$/.exec(String(ferramenta));
  return m && NOME_VALIDO.test(m[1]) ? { servidor: m[1], ferramenta: m[2] } : null;
}

// ── Regras de bloqueio ──────────────────────────────────────────────────────
// Só regras que valem para o conector inteiro: mcp__nome e mcp__nome__*
function servidorDaRegra(regra) {
  const m = /^mcp__(.+?)(?:__\*)?$/.exec(String(regra));
  return m && NOME_VALIDO.test(m[1]) && !m[1].includes('__') ? m[1] : null;
}

const arquivosDeRegra = (pasta) => ({
  local: path.join(pasta, '.claude', 'settings.local.json'),
  projeto: path.join(pasta, '.claude', 'settings.json'),
  usuario: path.join(pastaClaude(), 'settings.json'),
});

function bloqueados(pasta) {
  const mapa = new Map(); // servidor → [arquivos]
  for (const arquivo of new Set(Object.values(arquivosDeRegra(pasta)))) {
    let regras;
    try {
      regras = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '')).permissions.deny;
    } catch {
      continue;
    }
    if (!Array.isArray(regras)) continue;
    for (const s of new Set(regras.map(servidorDaRegra).filter(Boolean))) mapa.set(s, (mapa.get(s) || []).concat(arquivo));
  }
  return mapa;
}

// ── Leitura dos registros ───────────────────────────────────────────────────
function somarFerramentas(anexo, sessao) {
  if (anexo.type === 'deferred_tools_delta' && Array.isArray(anexo.addedNames)) {
    for (const nome of anexo.addedNames) {
      const p = partes(nome);
      if (!p) continue;
      if (!sessao.conectores.has(p.servidor)) sessao.conectores.set(p.servidor, new Set());
      sessao.conectores.get(p.servidor).add(p.ferramenta); // conjunto: o bloco se repete após compactação
    }
  }
  if (anexo.type === 'mcp_instructions_delta' && Array.isArray(anexo.addedNames) && Array.isArray(anexo.addedBlocks)) {
    anexo.addedNames.forEach((n, i) => sessao.instrucoes.set(normalizar(n), String(anexo.addedBlocks[i] || '').length));
  }
}

function pesoDe(servidor, sessao) {
  let nomes = 0;
  for (const f of sessao.conectores.get(servidor) || []) nomes += 'mcp__'.length + servidor.length + 2 + f.length + 1;
  return Math.round(nomes / CARACTERES_POR_TOKEN_NOME + (sessao.instrucoes.get(servidor) || 0) / CARACTERES_POR_TOKEN_TEXTO);
}

const novaSessao = () => ({ pasta: null, conectores: new Map(), instrucoes: new Map(), usados: new Set() });

function contarUso(j, sessao) {
  const c = j.type === 'assistant' && j.message && j.message.content;
  if (!Array.isArray(c)) return;
  for (const b of c) {
    const p = b && b.type === 'tool_use' && partes(b.name);
    if (p) sessao.usados.add(p.servidor);
  }
}

function porLinha(arquivo, fn) {
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch {
    return;
  }
  for (let i = 0; i < texto.length; ) {
    let f = texto.indexOf('\n', i);
    if (f < 0) f = texto.length;
    fn(texto.slice(i, f));
    i = f + 1;
  }
}

const interpretar = (linha) => {
  try {
    return JSON.parse(linha);
  } catch {
    return null;
  }
};

function lerSessao(arquivo) {
  const s = novaSessao();
  porLinha(arquivo, (l) => {
    const anexo = l.includes('_delta"');
    const uso = l.includes('"tool_use"') && l.includes('mcp__');
    if (!anexo && !uso && (s.pasta || !l.includes('"cwd"'))) return;
    const j = interpretar(l);
    if (!j || typeof j !== 'object') return;
    if (!s.pasta && typeof j.cwd === 'string') s.pasta = j.cwd;
    if (j.type === 'attachment' && j.attachment) somarFerramentas(j.attachment, s);
    if (uso) contarUso(j, s);
  });
  // Uso feito por subagentes da sessão também é necessidade do projeto.
  const subs = path.join(arquivo.replace(/\.jsonl$/, ''), 'subagents');
  let nomes = [];
  try {
    nomes = fs.readdirSync(subs).filter((n) => n.endsWith('.jsonl'));
  } catch {
    /* sem subagentes */
  }
  for (const n of nomes) {
    porLinha(path.join(subs, n), (l) => {
      if (l.includes('"tool_use"') && l.includes('mcp__')) contarUso(interpretar(l) || {}, s);
    });
  }
  return s;
}

function primeiraPasta(arquivo) {
  let fd;
  try {
    fd = fs.openSync(arquivo, 'r');
    const buf = Buffer.alloc(256 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    for (const l of buf.toString('utf8', 0, n).split('\n')) {
      const j = l.includes('"cwd"') && interpretar(l);
      if (j && typeof j.cwd === 'string') return j.cwd;
    }
  } catch {
    /* ilegível */
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return null;
}

// Registros do projeto (pasta exata) e subpastas que já tiveram sessão própria (AC-11).
function registros(pasta) {
  const raiz = path.join(pastaClaude(), 'projects');
  const alvo = apelido(pasta).toLowerCase();
  const sessoes = [];
  const subpastas = new Map();
  let dirs = [];
  try {
    dirs = fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    /* sem registros */
  }
  for (const d of dirs) {
    const nome = d.name.toLowerCase();
    // Caminho longo é encurtado pelo Claude Code: compara só o começo.
    if (!nome.startsWith(alvo.slice(0, 180))) continue;
    const dir = path.join(raiz, d.name);
    let arqs = [];
    try {
      arqs = fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl')).map((n) => {
        const arquivo = path.join(dir, n);
        return { arquivo, quando: fs.statSync(arquivo).mtimeMs };
      });
    } catch {
      continue;
    }
    arqs.sort((a, b) => b.quando - a.quando);
    if (nome === alvo) {
      sessoes.push(...arqs);
      continue;
    }
    const achada = arqs.map((a) => primeiraPasta(a.arquivo)).find((p) => p && apelido(p).toLowerCase().slice(0, 180) === nome.slice(0, 180));
    if (!achada) continue;
    if (chave(achada) === chave(pasta)) sessoes.push(...arqs);
    else if (dentroDe(achada, pasta) && fs.existsSync(achada)) subpastas.set(chave(achada), achada);
  }
  sessoes.sort((a, b) => b.quando - a.quando);
  return { sessoes, subpastas: [...subpastas.values()].sort() };
}

// ── Análise ─────────────────────────────────────────────────────────────────
function recomendar({ peso, presentes, comUso, ligado, naUltima }) {
  if (!ligado) return comUso * 2 > presentes && presentes >= MIN_SESSOES ? 'desligado; é usado com frequência, avalie ligar' : 'desligado';
  if (!naUltima) return '—'; // não ocupa mais o início das sessões
  const pesado = peso >= PESADO;
  if (presentes < MIN_SESSOES) return pesado ? 'poucas sessões: o projeto usa este conector?' : '—';
  if (comUso * 2 > presentes) return 'manter';
  if (comUso > 0) return pesado ? 'desligar e ligar quando precisar' : 'manter';
  return pesado ? 'desligar' : 'pode desligar (ganho pequeno)';
}

function analisar(pasta) {
  const { sessoes, subpastas } = registros(pasta);
  const lidas = [];
  for (const s of sessoes) {
    if (lidas.length >= MAX_SESSOES) break;
    const lida = lerSessao(s.arquivo);
    if (lida.conectores.size) lidas.push(lida); // sessão sem lista de ferramentas não mede nada
  }
  const regras = bloqueados(pasta);
  const mapa = new Map();
  for (const s of lidas) { // da mais recente para a mais antiga
    for (const [nome, ferramentas] of s.conectores) {
      if (!mapa.has(nome)) mapa.set(nome, { nome, ferramentas, peso: pesoDe(nome, s), presentes: 0, comUso: 0 });
      const c = mapa.get(nome);
      c.presentes++;
      if (s.usados.has(nome)) c.comUso++;
    }
  }
  const gemeos = [];
  const lista = [...mapa.values()];
  lista.forEach((a, i) => lista.slice(i + 1).forEach((b) => {
    const menor = Math.min(a.ferramentas.size, b.ferramentas.size);
    if (menor < GEMEO_MINIMO) return;
    const iguais = [...a.ferramentas].filter((f) => b.ferramentas.has(f)).length;
    if (iguais / Math.max(a.ferramentas.size, b.ferramentas.size) >= GEMEO_IGUAIS) gemeos.push([a.nome, b.nome]);
  }));
  const conectores = lista.map((c) => {
    const ligado = !regras.has(c.nome);
    const naUltima = lidas[0].conectores.has(c.nome);
    return { nome: c.nome, ferramentas: c.ferramentas.size, tokens: c.peso, sessoes: c.presentes, sessoesComUso: c.comUso, ligado, naUltima, recomendacao: recomendar({ ...c, ligado, naUltima }) };
  });
  for (const nome of regras.keys()) {
    if (!mapa.has(nome)) conectores.push({ nome, ferramentas: null, tokens: null, sessoes: 0, sessoesComUso: 0, ligado: false, naUltima: false, recomendacao: 'desligado' });
  }
  conectores.sort((a, b) => (b.tokens || 0) - (a.tokens || 0) || a.nome.localeCompare(b.nome));
  return {
    pasta: path.resolve(pasta),
    sessoesAnalisadas: lidas.length,
    conectores,
    gemeos,
    subpastas: subpastas.map((p) => ({ pasta: p, desligados: [...bloqueados(p).keys()] })),
  };
}

const milhar = (n) => (n === null ? 'não medido' : n >= 1000 ? `~${(n / 1000).toFixed(1).replace('.', ',')}K` : `~${n}`);

function imprimir(r) {
  const o = [`Conectores em ${r.pasta} (${r.sessoesAnalisadas} sessões analisadas; pesos estimados)`, ''];
  if (!r.sessoesAnalisadas) o.push('Sem dados de sessões para medir. Use /context numa sessão nova para ver o peso dos conectores.', '');
  // Leve e ausente da última sessão é ruído: só no --json.
  const visiveis = r.conectores.filter((c) => c.naUltima || !c.ligado || c.tokens >= PESADO);
  const situacao = (c) => (!c.ligado ? 'desligado' : c.naUltima ? 'ligado' : 'ausente na última sessão');
  if (visiveis.length) {
    o.push('| Conector | Ferramentas | Tokens no início | Sessões com uso | Situação | Recomendação |', '|---|---|---|---|---|---|');
    for (const c of visiveis) {
      o.push(`| ${c.nome} | ${c.ferramentas === null ? '—' : c.ferramentas} | ${milhar(c.tokens)} | ${c.sessoes ? `${c.sessoesComUso} de ${c.sessoes}` : '—'} | ${situacao(c)} | ${c.recomendacao} |`);
    }
    o.push('');
  }
  const mostrados = new Set(visiveis.map((c) => c.nome));
  for (const [a, b] of r.gemeos.filter((g) => g.every((n) => mostrados.has(n)))) o.push(`Gêmeos: "${a}" e "${b}" têm quase as mesmas ferramentas. Bloquear o servidor de um deles por outro meio pode fazer o outro entrar no lugar.`);
  if (r.subpastas.length) {
    o.push('Subpastas com sessão própria (a regra desta pasta NÃO vale nelas):');
    for (const s of r.subpastas) o.push(`- ${s.pasta}: ${s.desligados.length ? 'desligados: ' + s.desligados.join(', ') : 'nada desligado'}`);
  }
  if (r.sessoesAnalisadas) o.push('Conector com ferramentas carregadas por inteiro pode pesar mais que o indicado; confira em /context.');
  return o.join('\n').trimEnd();
}

// ── Ligar e desligar ────────────────────────────────────────────────────────
class Aviso extends Error {}

function resolver(pedido, conhecidos) {
  if (!/[A-Za-z0-9]/.test(pedido)) throw new Aviso(`"${pedido}" não é um nome de conector. Nada foi alterado.`);
  const exatoPedido = servidorDaRegra(pedido);
  const alvo = normalizar(exatoPedido || pedido).toLowerCase();
  const exato = conhecidos.filter((n) => n.toLowerCase() === alvo);
  if (exato.length === 1) return exato[0];
  if (exatoPedido) return exatoPedido; // forma mcp__nome: é sempre exata, mesmo sem registro
  const parciais = conhecidos.filter((n) => n.toLowerCase().includes(alvo));
  if (parciais.length === 1) return parciais[0];
  if (parciais.length > 1) throw new Aviso(`"${pedido}" combina com mais de um conector: ${parciais.join(', ')}. Escolha um deles. Nada foi alterado.`);
  throw new Aviso(`Nenhum conector combina com "${pedido}".${conhecidos.length ? ` Conhecidos: ${conhecidos.join(', ')}.` : ''} Nada foi alterado.`);
}

function lerConfig(arquivo) {
  let bruto;
  try {
    bruto = fs.readFileSync(arquivo, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { existe: false, json: {}, recuo: 2, eol: '\n', fim: '\n', bom: '' };
    throw new Aviso(`Não consegui ler ${arquivo} (${e.code}). Nada foi alterado.`);
  }
  const bom = bruto.startsWith('\uFEFF') ? '\uFEFF' : '';
  const corpo = bruto.slice(bom.length);
  let json;
  try {
    json = JSON.parse(corpo);
  } catch {
    throw new Aviso(`${arquivo} não é um JSON válido. Corrija o arquivo antes; nada foi alterado.`);
  }
  const objeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!objeto(json) || (json.permissions !== undefined && !objeto(json.permissions)) || (json.permissions && json.permissions.deny !== undefined && !Array.isArray(json.permissions.deny))) {
    throw new Aviso(`${arquivo} tem um formato inesperado em "permissions". Nada foi alterado.`);
  }
  const recuo = /\n([ \t]+)"/.exec(corpo);
  return { existe: true, json, recuo: recuo ? recuo[1] : 2, eol: corpo.includes('\r\n') ? '\r\n' : '\n', fim: /\r?\n$/.test(corpo) ? '\n' : '', bom };
}

function gravarConfig(arquivo, c) {
  const destino = c.existe ? fs.realpathSync(arquivo) : arquivo;
  const texto = c.bom + (JSON.stringify(c.json, null, c.recuo) + c.fim).replace(/\n/g, c.eol);
  const tmp = `${destino}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    // Mantém a permissão do original: o arquivo pode guardar segredos em "env".
    const modo = c.existe ? fs.statSync(destino).mode & 0o777 : 0o600;
    fs.writeFileSync(tmp, texto, { mode: modo });
    fs.chmodSync(tmp, modo);
    fs.renameSync(tmp, destino);
  } catch (e) {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* a pasta nem existe */
    }
    throw new Aviso(`Não consegui gravar ${destino} (${e.code}). Nada foi alterado.`);
  }
}

// AC-10: arquivo pessoal que iria para o repositório da equipe.
function avisoGit(pasta, arquivo) {
  const git = (...a) => spawnSync('git', ['-C', pasta, ...a], { encoding: 'utf8', timeout: 5000 }).status;
  if (git('rev-parse', '--is-inside-work-tree') !== 0) return null;
  if (git('ls-files', '--error-unmatch', '--', arquivo) === 0) return 'ATENÇÃO: este arquivo está versionado no git; a mudança iria para a equipe.';
  if (git('check-ignore', '-q', '--', arquivo) === 1) return 'ATENÇÃO: este arquivo não está ignorado pelo git; acrescente .claude/settings.local.json ao .gitignore para não enviá-lo à equipe.';
  return null;
}

function mudar(acao, pedido, pasta, confirmar) {
  if (!pedido) throw new Aviso(`Informe o conector: ${acao} NOME.`);
  if (!fs.existsSync(pasta) || !fs.statSync(pasta).isDirectory()) throw new Aviso(`A pasta ${pasta} não existe.`);
  const arquivo = arquivosDeRegra(pasta).local;
  const config = lerConfig(arquivo);
  const regras = bloqueados(pasta);
  const analise = analisar(pasta);
  const desligar = acao === 'desligar';
  // União de registros e regras: o nome exato de um conector já ligado vence o parcial de um desligado.
  const conhecidos = [...new Set([...analise.conectores.map((c) => c.nome), ...regras.keys()])];
  const nome = resolver(pedido, conhecidos);
  const outros = (regras.get(nome) || []).filter((a) => a !== arquivo);
  const deny = (config.json.permissions && config.json.permissions.deny) || [];
  const noLocal = deny.some((r) => servidorDaRegra(r) === nome);
  const o = [];

  if (desligar ? regras.has(nome) : !noLocal) {
    if (!desligar && outros.length) o.push(`"${nome}" está desligado em ${outros.join(' e ')}. Esse arquivo não é alterado por aqui; retire a regra mcp__${nome} nele.`);
    else o.push(`"${nome}" já está ${desligar ? 'desligado' : 'ligado'} nesta pasta. Nada a fazer.`);
    return o.join('\n');
  }

  const git = avisoGit(pasta, arquivo);
  if (git) o.push(git);
  const medido = analise.conectores.find((c) => c.nome === nome);
  const tokens = medido && medido.tokens !== null ? `${milhar(medido.tokens)} tokens` : 'peso não medido';
  if (!confirmar) {
    o.push(`Prévia, nada foi alterado: ${acao} "${nome}" (${tokens} por sessão) em ${arquivo}.`);
    if (!config.existe) o.push(fs.existsSync(path.dirname(arquivo)) ? 'O arquivo será criado.' : 'A pasta .claude e o arquivo serão criados.');
    o.push('Para aplicar, repita com --sim.');
    return o.join('\n');
  }
  if (desligar) {
    config.json.permissions = config.json.permissions || {};
    config.json.permissions.deny = deny.concat(`mcp__${nome}`);
  } else {
    config.json.permissions.deny = deny.filter((r) => servidorDaRegra(r) !== nome);
  }
  gravarConfig(arquivo, config);
  if (desligar) o.push(`"${nome}" desligado em ${arquivo}. O ganho (${tokens}) aparece na próxima sessão; na atual, a lista já foi carregada.`);
  else if (outros.length) o.push(`Regra retirada de ${arquivo}, mas "${nome}" continua desligado em ${outros.join(' e ')}.`);
  else o.push(`"${nome}" ligado em ${arquivo}. Fica disponível na próxima mensagem desta sessão e continua ligado até ser desligado (${tokens} por sessão).`);
  return o.join('\n');
}

function main(argv) {
  const op = { pasta: process.cwd(), json: false, sim: false, livres: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--pasta') op.pasta = path.resolve(argv[++i] || '.');
    else if (argv[i] === '--json') op.json = true;
    else if (argv[i] === '--sim') op.sim = true;
    else op.livres.push(argv[i]);
  }
  const [acao = 'listar', ...resto] = op.livres;
  if (acao === 'listar') {
    const r = analisar(op.pasta);
    return console.log(op.json ? JSON.stringify(r, null, 2) : imprimir(r));
  }
  if (acao === 'ligar' || acao === 'desligar') return console.log(mudar(acao, resto.join(' '), op.pasta, op.sim));
  throw new Aviso('Uso: conectores.cjs listar | ligar NOME | desligar NOME [--pasta DIR] [--sim] [--json]');
}

module.exports = { PESADO, bloqueados, interpretar, novaSessao, somarFerramentas, pesoDe };

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e instanceof Aviso ? e.message : `Erro inesperado: ${e.message}`);
    process.exit(1);
  }
}
