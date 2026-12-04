#!/usr/bin/env node
/**
 * forge360 — Constituição Art. II: Autoridade de Push (FR-4 / CON-1 / STORY-2.1)
 * Bloqueia push e criação/merge de PR (git, gh pr, gh api) fora do agente shipper.
 * A autoridade vem do campo `agent_type` do payload (D-A), não do texto do comando:
 * o prefixo FORGE_ACTIVE_AGENT=shipper e a variável de ambiente não autorizam (D-B).
 */
'use strict';

const path = require('path');
const { detectar, ehShipper } = require(path.join(__dirname, '_shared.cjs'));

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let data;
  try {
    data = JSON.parse(input);
  } catch {
    process.exit(0); // AC-14: sem payload legível, não bloqueia
  }

  const cmd = (data && data.tool_input && data.tool_input.command) || '';

  if (!detectar(cmd).tipo) process.exit(0); // AC-6: caminho feliz sai na hora (NFR-5)
  if (ehShipper(data)) process.exit(0); // AC-2

  console.error(
    '[forge360] BLOQUEADO (Constituição Art. II): push e PR (git push, gh pr create/merge, gh api) são exclusivos do agente shipper.\n' +
      'Delegue ao agente forge360:shipper. O prefixo FORGE_ACTIVE_AGENT=shipper e a variável de ambiente não autorizam.'
  );
  process.exit(2); // exit 2 = bloqueia a ferramenta e devolve o stderr ao agente
});
