/**
 * forge360 — Base efetiva da janela de contexto (FR-10 / STORY-2.4, D-A..D-E)
 *
 * Devolve o ponto em que a conversa será compactada ou, sem compactação, a janela do
 * modelo. Usado por hooks/context-meter.cjs e scripts/statusline.cjs (mesma base, AC-10).
 * Node stdlib puro (NFR-1). Não é um hook: não está em hooks.json. Nunca lança.
 * Do settings do usuário lê só as chaves autoCompactWindow e modelSettings (D-C).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const K200 = 200000;
const M1 = 1000000;
const RESERVA = 33000; // D-D
const MIN_COMPACT = 100000; // doc: valor abaixo disso vira 100000
const COMPACT_PADRAO_1M = 400000; // D-C, Claude Code >= 2.1.334
const VERSAO_COMPACT_400K = [2, 1, 334];

// D-B: família -> [major, minor] a partir do qual a janela nativa é 1M (null = todas).
const NATIVO_1M = { fable: null, mythos: null, opus: [4, 7], sonnet: [5, 0], haiku: [5, 5] };

// "claude-opus-4-20250514": a data (8 dígitos) não é lida como versão menor.
function parseId(id) {
  const m = /^claude-(fable|mythos|opus|sonnet|haiku)-(\d{1,2})(?:-(\d{1,2})(?!\d))?/i.exec(String(id || ''));
  if (!m) return null;
  return { familia: m[1].toLowerCase(), major: Number(m[2]), minor: m[3] === undefined ? 0 : Number(m[3]) };
}

function nativo1M(p) {
  const min = NATIVO_1M[p.familia];
  if (min === null) return true;
  return p.major > min[0] || (p.major === min[0] && p.minor >= min[1]);
}

// D-B: 200000, 1000000 ou null (id não reconhecido e sem [1m]).
function janelaDoModelo(modelo, env) {
  env = env || process.env;
  if (String(env.CLAUDE_CODE_DISABLE_1M_CONTEXT || '').trim() === '1') return K200;
  if (/\[1m\]/i.test(String(modelo || ''))) return M1;
  const p = parseId(String(modelo || '').replace(/\[[^\]]*\]/g, ''));
  if (!p) return null;
  return nativo1M(p) ? M1 : K200;
}

// Aceita número ou texto "500k"/"1M"/"250000"; devolve tokens (mín. 100000) ou null.
function parseJanelaCompact(v) {
  let n;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    const m = /^(\d+(?:\.\d+)?)\s*([kKmM]?)$/.exec(v.trim());
    if (!m) return null;
    n = Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1000 : 1000000) : 1);
  } else return null;
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.max(MIN_COMPACT, Math.round(n));
}

function lerSettings(env) {
  try {
    const dir = env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
    return j && typeof j === 'object' ? j : {};
  } catch {
    return {}; // ausente, ilegível ou inválido (AC-9)
  }
}

function versaoNova(versao) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(versao || ''));
  if (!m) return true; // sem versão legível: assume Claude Code atual
  for (let i = 0; i < 3; i++) {
    const d = Number(m[i + 1]) - VERSAO_COMPACT_400K[i];
    if (d) return d > 0;
  }
  return true;
}

// D-C: env -> modelSettings[id] -> autoCompactWindow -> padrão.
function janelaCompact(modelo, versao, janela, env) {
  const doEnv = parseJanelaCompact(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
  if (doEnv) return doEnv;
  const s = lerSettings(env);
  const ms = s.modelSettings && typeof s.modelSettings === 'object' ? s.modelSettings : {};
  const id = String(modelo || '');
  for (const chave of [id, id.replace(/\[[^\]]*\]/g, '')]) {
    const e = chave && ms[chave];
    const v = e && typeof e === 'object' ? parseJanelaCompact(e.autoCompactWindow) : null;
    if (v) return v;
  }
  const topo = parseJanelaCompact(s.autoCompactWindow);
  if (topo) return topo;
  const p = parseId(String(modelo || '').replace(/\[[^\]]*\]/g, ''));
  const nat = p && nativo1M(p);
  return nat && versaoNova(versao) ? COMPACT_PADRAO_1M : janela;
}

/**
 * @param {{modelo?:string, versao?:string, ocupacao?:number, env?:object}} e
 * @returns {number} base em tokens
 */
function base(e) {
  e = e || {};
  const env = e.env || process.env;
  const ocupacao = Number(e.ocupacao) || 0;
  try {
    const ov = env.FORGE_CONTEXT_WINDOW; // D-A.1 (regra inalterada)
    if (ov && /^\d+$/.test(String(ov).trim()) && Number(ov) > 0) return Number(ov);

    const janela = janelaDoModelo(e.modelo, env);
    if (janela === null) return ocupacao > K200 ? M1 : K200; // id desconhecido: heurística (L-1 da 2.2)

    const compact = Math.min(janela, janelaCompact(e.modelo, e.versao, janela, env));
    const efetiva = compact - RESERVA;
    return ocupacao > efetiva ? janela : efetiva; // D-E
  } catch {
    return ocupacao > K200 ? M1 : K200;
  }
}

module.exports = { base, janelaDoModelo, parseJanelaCompact, parseId };
