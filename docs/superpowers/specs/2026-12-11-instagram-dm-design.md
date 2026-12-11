# Instagram DM no Studio Time — design

Data: 2026-12-11

## Intenção

O estúdio responde as DMs do Instagram pelo Studio Time com o mesmo atendimento do WhatsApp: bot de triagem e agendamento, orçamento de tatuagem com fotos de referência, inbox e quadro. Para tatuagem, o pedido de orçamento chega quase sempre pela DM; mandar o cliente para o WhatsApp perde parte deles (escolha do dono: opção B, atendimento completo na DM).

## Objetivos

- Estúdio conecta o Instagram profissional dele em Configurações (login da Meta).
- DM recebida entra no mesmo inbox e quadro, com ícone de canal Instagram.
- O mesmo bot responde na DM: triagem, orçamento (com fotos), agendamento.
- Equipe responde à mão pelo inbox; a resposta sai pela DM.
- Oferta do orçamento e mensagens do sinal saem pela DM quando o orçamento nasceu no Instagram.

## Não-objetivos

- Comentários, menções, stories, mensagens em massa ou iniciar conversa.
- Unir a conversa do Instagram com a do WhatsApp da mesma pessoa.
- Lembretes, avaliação, lista de espera e reativação pelo Instagram: continuam só no WhatsApp, pelo telefone do agendamento.
- App Review e verificação de empresa na Meta (processo do dono, fora do código).
- Áudio, vídeo e documento recebidos pela DM: mesma resposta genérica que o WhatsApp dá hoje.

## Anti-objetivos

- Quebrar qualquer fluxo do WhatsApp. O WhatsApp é o produto que já funciona.
- Duplicar o bot ou o orçamento por canal.
- Mandar mensagem fora da janela da Meta (risco de bloqueio do app).

## Restrições

- Instagram API with Instagram Login (sem página do Facebook). Escopos `instagram_business_basic`, `instagram_business_manage_messages`.
- Cliente precisa falar primeiro. Resposta livre até 24h da última mensagem do cliente; com a tag `HUMAN_AGENT` até 7 dias, só para mensagem de humano.
- Repo público: App ID, App Secret e verify token só em `.env`; token de cada estúdio guardado cifrado (`sealSecret`).
- Sem cobrança por mensagem (pesquisado em 2026-12-11; nenhuma fonte achou tarifa).
- Endpoints, versões da Graph API e formato do webhook: confirmar na documentação da Meta na hora do plano (Context7/docs), não de memória.

## Abordagens consideradas

1. **Chave de contato `ig:<id>` no lugar do telefone (escolhida).** Conversa, estado do bot, orçamento e opt-out continuam chaveados pela string que hoje é o telefone; para o Instagram ela vale `ig:<IGSID>`. Um envio único escolhe o canal pelo prefixo. Menor mudança; risco localizado na normalização de telefone.
2. Colunas `channel` + `externalId` em conversa, estado e orçamento, com nova chave única e canal passado pelo bot inteiro. Mais limpo, migração e diff grandes.
3. Estrutura separada para o Instagram com bot simplificado. Descartada: duplica bot e orçamento.

O dono escolheu a 1.

## Design

### Identidade
- Contato do Instagram = `ig:<IGSID>` (IGSID = ID do cliente dentro da conta do estúdio).
- `normalizePhone` (e equivalentes) devolvem chaves `ig:` intactas. Auditoria dos ~22 chamadores: quem precisa de telefone de verdade (WhatsApp, lembrete, link wa.me, cupom por telefone) pula chaves `ig:`.
- `AgendaWhatsAppConversation` ganha `channel` (`whatsapp` | `instagram`, default `whatsapp`). Unique `(companyId, phone)` continua valendo.
- Nome do cliente: buscar o `username`/nome do perfil na Graph API ao criar a conversa (guardar em `metadata`).

### Telefone para agendar
- Contato `ig:` sem telefone conhecido: antes de confirmar um agendamento (normal ou 1ª sessão do orçamento), o bot pede o WhatsApp ("Pra te mandar a confirmação e o lembrete, qual seu WhatsApp com DDD?"). Valida dígitos; guarda em `state.data.customerPhone` e na conversa `metadata.whatsappPhone`.
- O agendamento é criado com o telefone real. Lembretes, confirmação e sinal automático (Pix) seguem pelo WhatsApp como hoje — a mensagem de sinal pedida na conversa vai pela DM (ver Envio).

### Recebimento
- `GET /api/instagram/webhook`: verificação `hub.mode/hub.verify_token/hub.challenge`.
- `POST /api/instagram/webhook`: valida `X-Hub-Signature-256` com o App Secret (corpo cru); responde 200 rápido; processa cada `messaging`.
  - Empresa = conta cujo `igUserId` bate com o destinatário/`entry.id`.
  - Dedupe por `mid` (reaproveitar `WhatsAppMessageDedupe` com `provider='instagram'`).
  - `is_echo` (mensagem enviada pelo estúdio, inclusive pelo app do Instagram): grava no inbox como `human`, não chama o bot.
  - Texto: chama o mesmo `dispatchWhatsAppInboundMessage` com `phone = ig:<IGSID>`; a resposta volta pelo envio do Instagram.
  - Imagem: baixa a URL do anexo e passa como `image` (mesmo caminho das referências do orçamento). Outros anexos: rótulo de mídia, como hoje.
- Opt-out ("parar", etc.) funciona igual, pela chave.

### Envio
- Novo `sendToContact(companyId, contactKey, text, opts?: { human?: boolean })`:
  - `ig:` → `POST /{ig-user-id}/messages` com `recipient.id`. Se `human` e a última mensagem do cliente tem mais de 24h e menos de 7 dias, usa a tag `HUMAN_AGENT`. Fora disso, falha com erro claro ("Fora da janela do Instagram: o cliente precisa mandar mensagem").
  - Senão → `whatsappManager.sendText` (sem mudança).
- Trocar para `sendToContact`: resposta do bot (dispatcher), envio pelo inbox (`human: true`), oferta do orçamento (`human: true`, é o dono enviando), mensagens do sinal/confirmação do orçamento.
- Notificações para o dono continuam no WhatsApp do dono.

### Conexão do estúdio
- Configurações → card "Instagram": "Conectar Instagram" abre o login da Meta (Instagram Business Login); callback troca o code por token de longa duração, salva `instagram_account` em `company_settings` (`igUserId`, `username`, token cifrado, `expiresAt`) e inscreve a conta no webhook `messages`.
- Card mostra @username conectado e "Desconectar".
- Tick diário renova tokens que vencem em até 10 dias; falha de renovação avisa o dono.
- Env: `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`, `INSTAGRAM_REDIRECT_URI`. Sem env: card mostra "Integração indisponível".

### Inbox e quadro
- Ícone do canal na lista, no cabeçalho do chat e no card do quadro; `@username` no lugar do telefone.
- Aviso no composer quando a janela de 24h/7 dias fechou (botão desabilitado com o motivo).

## Testes
- Unitários: verificação de assinatura, parse do webhook (texto, imagem, echo, duplicado), roteamento de `sendToContact` e regra de janela/tag, `normalizePhone` com `ig:`, bot pedindo telefone antes de confirmar para `ig:`, automações pulando `ig:`.
- Manual: app Meta em modo de desenvolvimento com o Instagram de teste como testador; fluxo completo de orçamento pela DM.

## Calls do builder (minhas, corrigíveis)
- Nome da coluna `channel` e chave `ig:<IGSID>`.
- Mensagem exata para pedir o WhatsApp e quando pedir (só antes de confirmar).
- Renovação do token com 10 dias de folga.
- Reaproveitar a tabela de dedupe do WhatsApp com `provider='instagram'`.

## Fica com o builder
- Formato exato dos payloads da Graph API e versão (confirmar nas docs).
- Layout do card de Configurações e dos ícones, seguindo o design system.
