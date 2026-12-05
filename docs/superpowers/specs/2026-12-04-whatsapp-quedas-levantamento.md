# Levantamento: por que o WhatsApp das barbearias cai

Data: 2026-12-04
Status: aguardando dados de produção

## Por que este documento existe

O design (seção 5.2) proíbe mexer na lógica de reconexão sem antes saber por que as conexões caem. O código já reconecta sozinho, com espera crescente e aleatória, e avisa o admin quando a sessão é deslogada. Mudar isso sem dados seria chute.

Este levantamento precisa dos logs do servidor de produção, que não estão acessíveis daqui.

## Como coletar (no servidor de produção)

```bash
cd <pasta do backend em produção>
# opção 1: arquivos do PM2
node scripts/whatsapp-disconnect-report.mjs ~/.pm2/logs/*.log
# opção 2: direto do PM2
pm2 logs --lines 200000 --nostream | node scripts/whatsapp-disconnect-report.mjs -
```

O script lê duas linhas de log que o `whatsapp.manager.ts` já escreve:
- `Conexão da Empresa <id> fechada. Razão: <código>`
- `scheduled reconnect { companyId, attempt }`

Ele imprime, por empresa: o total de quedas, os códigos de desconexão mais frequentes e a maior sequência de tentativas de reconexão. O script só lê os logs e não altera nada.

Para conferir se o script funciona: `node scripts/whatsapp-disconnect-report.mjs --selftest`.

## Como ler o resultado

| Código | Significado | O que fazer se for o mais comum |
|---|---|---|
| 408 | rede instável / tempo esgotado | Ver a rede do servidor e o `keepAliveIntervalMs`. A reconexão automática já cobre. |
| 428 | servidor do WhatsApp fechou | Normal em pouca quantidade. Muitos seguidos indicam envio agressivo; a fila nova deve reduzir. |
| 440 | sessão aberta em outro lugar | A barbearia abriu o WhatsApp Web em outro computador. Orientar o cliente; o código já espera antes de tentar de novo. |
| 401 | deslogado | O dono tirou o aparelho conectado no celular, ou houve banimento ou bloqueio. Precisa de QR novo. Se crescer depois de campanhas, é sinal de denúncia. |
| 500 | sessão corrompida | Apagar a pasta de autenticação da empresa e parear de novo. Se for frequente, investigar a gravação da sessão. |
| 515 | reinício exigido | Normal logo após parear. |

## Resultado

_A preencher com a saída do script._

## Recomendação

_A preencher depois dos números. Nenhuma mudança em `whatsapp.manager.ts` antes disso._
