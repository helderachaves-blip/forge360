#!/usr/bin/env node
/**
 * forge360 — lembrete de conectores (FR-13 / STORY-2.7)
 *
 * Evento SessionStart. (1) Diz ao Claude, em uma linha, quais conectores estão desligados
 * na pasta, para ele propor ligar quando a tarefa pedir. (2) Avisa o usuário, uma vez por
 * conector e projeto, quando um conector pesado não foi usado na sessão anterior.
 *
 * Nunca bloqueia; qualquer erro = exit 0 e stdout vazio. Estado em os.tmpdir() (CON-3).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const COMECO = 1024 * 1024; // a lista de ferramentas fica no início do registro
const MAXIMO = 40 * 1024 * 1024; // acima disso não dá para afirmar "sem uso" no tempo do NFR-5
const MAX_LETRAS = 100;

function resumirNomes(nomes) {
  const cabem = [];
  for (const n of nomes) {
    if (cabem.length && cabem.concat(n).join(', ').length > MAX_LETRAS) break;
    cabem.push(n.slice(0, MAX_LETRAS));
  }
  return cabem.join(', ') + (cabem.length < nomes.length ? ` e mais ${nomes.length - cabem.length}` : '');
}

function sessaoAnterior(atual) {
  const dir = path.dirname(atual);
  let melhor = null;
  for (const n of fs.readdirSync(dir)) {
    const arquivo = path.join(dir, n);
    if (!n.endsWith('.jsonl') || path.basename(atual) === n) continue;
    const st = fs.statSync(arquivo);
    if (!melhor || st.mtimeMs > melhor.quando) melhor = { arquivo, quando: st.mtimeMs, tamanho: st.size };
  }
  return melhor;
}

function pesadosSemUso(c, transcript, desligados) {
  const ant = sessaoAnterior(transcript);
  if (!ant || ant.tamanho > MAXIMO) return [];
  const buf = fs.readFileSync(ant.arquivo);
  const buscar = [buf]; // uso por subagente também conta
  let total = ant.tamanho;
  const subs = path.join(ant.arquivo.replace(/\.jsonl$/, ''), 'subagents');
  for (const n of fs.existsSync(subs) ? fs.readdirSync(subs) : []) {
    if (!n.endsWith('.jsonl')) continue;
    total += fs.statSync(path.join(subs, n)).size;
    if (total > MAXIMO) return [];
    buscar.push(fs.readFileSync(path.join(subs, n)));
  }
  const s = c.novaSessao();
  for (const l of buf.toString('utf8', 0, Math.min(COMECO, buf.length)).split('\n')) {
    const j = l.includes('_delta"') && c.interpretar(l);
    if (j && j.type === 'attachment' && j.attachment) c.somarFerramentas(j.attachment, s);
  }
  return [...s.conectores.keys()]
    .map((nome) => ({ nome, peso: c.pesoDe(nome, s) }))
    .filter((x) => x.peso >= c.PESADO && !desligados.has(x.nome) && !buscar.some((b) => b.includes(`"name":"mcp__${x.nome}__`)))
    .sort((a, b) => b.peso - a.peso);
}

// Devolve só os que ainda não foram avisados neste projeto e registra o aviso.
function ineditos(cwd, achados) {
  if (!achados.length) return [];
  const dir = path.join(os.tmpdir(), 'forge360-connector-hint');
  const arquivo = path.join(dir, crypto.createHash('sha256').update(path.resolve(cwd).toLowerCase()).digest('hex').slice(0, 24) + '.json');
  let vistos = [];
  try {
    vistos = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch {
    /* primeiro aviso */
  }
  if (!Array.isArray(vistos)) vistos = [];
  const novos = achados.filter((a) => !vistos.includes(a.nome));
  if (novos.length) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${arquivo}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(vistos.concat(novos.map((n) => n.nome))));
    fs.renameSync(tmp, arquivo);
  }
  return novos;
}

function main(input) {
  const p = JSON.parse(input);
  // Em "resume" o lembrete já está na conversa.
  if (!p || p.hook_event_name !== 'SessionStart' || p.source === 'resume' || typeof p.cwd !== 'string') return;
  const c = require('../scripts/conectores.cjs');
  const desligados = c.bloqueados(p.cwd);
  const saida = {};
  // Só a regra pessoal da pasta é economia e pode ser desfeita por /conectores. A do projeto é
  // decisão da equipe; a do usuário vale para todas as pastas e não precisa de lembrete em cada uma.
  const arquivos = c.arquivosDeRegra(p.cwd);
  const so = (teste) => [...desligados].filter(([, origem]) => teste(origem)).map(([nome]) => nome);
  const economia = so((o) => o.every((a) => a === arquivos.local));
  const { chave } = require('../scripts/replicas.cjs');
  // Sessão aberta na pasta do usuário: o settings.json "do projeto" é o próprio do usuário.
  const equipe = chave(arquivos.projeto) === chave(arquivos.usuario) ? [] : so((o) => o.includes(arquivos.projeto));
  const frases = [];
  if (economia.length) frases.push(`Conectores desligados aqui: ${resumirNomes(economia)}. Não é proibição: se precisar, ligue sem pedir com /forge360:conectores ligar <nome>; não contorne.`);
  if (equipe.length) frases.push(`Bloqueados pela configuração do projeto (não altere; avise o usuário se fizer falta): ${resumirNomes(equipe)}.`);
  if (frases.length) saida.hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: `[forge360] ${frases.join(' ')}` };
  try {
    const novos = typeof p.transcript_path === 'string' && p.source !== 'compact' ? ineditos(p.cwd, pesadosSemUso(c, p.transcript_path, desligados)) : [];
    if (novos.length) {
      const itens = novos.map((n) => `${n.nome} (~${Math.round(n.peso / 1000)}K tokens)`);
      saida.systemMessage = `[forge360] Conector pesado e sem uso na sessão anterior: ${resumirNomes(itens)}. Para rever: /forge360:conectores`;
    }
  } catch {
    /* sem registro anterior ou sem estado: fica só o lembrete */
  }
  if (Object.keys(saida).length) process.stdout.write(JSON.stringify(saida));
}

let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  try {
    main(input);
  } catch {
    /* silencioso */
  }
});
process.stdin.on('error', () => {});
