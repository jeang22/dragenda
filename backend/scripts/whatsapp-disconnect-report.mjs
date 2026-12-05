#!/usr/bin/env node
// Resume as quedas de conexão do WhatsApp (Baileys) a partir dos logs do PM2.
// Uso:  node scripts/whatsapp-disconnect-report.mjs ~/.pm2/logs/*.log
//       pm2 logs --lines 200000 --nostream | node scripts/whatsapp-disconnect-report.mjs -
//       node scripts/whatsapp-disconnect-report.mjs --selftest
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';

// Baileys DisconnectReason
const CODE_LABEL = {
  401: 'loggedOut (deslogado no celular / sessão inválida)',
  408: 'timedOut/connectionLost (rede instável)',
  411: 'multideviceMismatch',
  428: 'connectionClosed (fechada pelo servidor)',
  440: 'connectionReplaced (sessão aberta em outro lugar)',
  500: 'badSession (sessão corrompida)',
  503: 'unavailableService (WhatsApp fora)',
  515: 'restartRequired (normal após parear)',
};

const CLOSED_RE = /Conexão da Empresa (\S+) fechada\. Razão: (\S+)/;
const RECONNECT_RE = /scheduled reconnect.*companyId['"]?:\s*['"]([^'"]+)['"].*attempt['"]?:\s*(\d+)/;

export function parseLine(line) {
  const c = CLOSED_RE.exec(line);
  if (c) return { type: 'closed', companyId: c[1], code: c[2] };
  const r = RECONNECT_RE.exec(line);
  if (r) return { type: 'reconnect', companyId: r[1], attempt: Number(r[2]) };
  return null;
}

export function summarize(events) {
  const byCompany = new Map();
  for (const e of events) {
    const s = byCompany.get(e.companyId) || { closed: 0, codes: {}, maxAttempt: 0 };
    if (e.type === 'closed') {
      s.closed++;
      s.codes[e.code] = (s.codes[e.code] || 0) + 1;
    } else s.maxAttempt = Math.max(s.maxAttempt, e.attempt);
    byCompany.set(e.companyId, s);
  }
  return byCompany;
}

function selftest() {
  const lines = [
    '2026-12-01 [WhatsAppManager] Conexão da Empresa abc fechada. Razão: 408',
    '2026-12-01 [WhatsAppManager] Conexão da Empresa abc fechada. Razão: 401',
    "[WhatsAppManager] scheduled reconnect { companyId: 'abc', attempt: 3, delayMs: 8000 }",
    'linha qualquer',
  ];
  const s = summarize(lines.map(parseLine).filter(Boolean)).get('abc');
  assert.deepEqual(s, { closed: 2, codes: { 408: 1, 401: 1 }, maxAttempt: 3 });
  console.log('selftest ok');
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--selftest') return selftest();
  if (!args.length) {
    console.error('Informe arquivos de log ou "-" para ler da entrada padrão.');
    process.exit(1);
  }
  const events = [];
  for (const file of args) {
    const rl = createInterface({ input: file === '-' ? process.stdin : createReadStream(file) });
    for await (const line of rl) {
      const e = parseLine(line);
      if (e) events.push(e);
    }
  }
  const rows = [...summarize(events).entries()].sort((a, b) => b[1].closed - a[1].closed);
  if (!rows.length) return console.log('Nenhuma queda encontrada nos logs informados.');
  for (const [companyId, s] of rows) {
    console.log(`\n${companyId}: ${s.closed} quedas, maior sequência de tentativas de reconexão: ${s.maxAttempt}`);
    for (const [code, n] of Object.entries(s.codes).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(n).padStart(4)}x  ${code}  ${CODE_LABEL[code] || ''}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
