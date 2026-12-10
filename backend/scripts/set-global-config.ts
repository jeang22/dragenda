/**
 * Grava/atualiza uma chave da configuração global (tabela global_config).
 *
 * Uso:
 *   npm run config:set -- <chave> '<json>'
 *
 * Chaves usadas pelo Studio Time:
 *   mercado_pago_split   {"access_token":"...","public_key":"..."}   cobrança do plano
 *   ai_settings          {...}                                          IA (Groq) global
 *   module_login_branding {...}                                         branding opcional da tela de login
 */
import { prisma } from '../src/infra/prisma';

async function main() {
  const [key, raw] = process.argv.slice(2);
  if (!key || !raw) {
    console.error("Uso: npm run config:set -- <chave> '<json>'");
    process.exitCode = 1;
    return;
  }
  JSON.parse(raw); // valida
  await prisma.global_config.upsert({
    where: { key },
    create: { key, value: raw },
    update: { value: raw },
  });
  console.log(`[config] ${key} atualizado`);
}

main()
  .catch((err) => {
    console.error('[config] falhou:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(process.exitCode ?? 0);
  });
