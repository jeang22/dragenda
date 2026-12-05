# Design: fila do WhatsApp, retenção de clientes e cartão fidelidade

Data: 2026-12-04
Status: aguardando aprovação

## 1. Intenção

O DRAgenda é um SaaS de agenda para barbearias. O objetivo deste pacote é ter funcionalidades que façam uma barbearia escolher o sistema:

- o WhatsApp da barbearia não cai e não é banido por causa do sistema;
- o sistema traz cliente de volta sozinho (retorno no tempo certo de cada cliente, encaixe quando alguém desmarca, promoção quando o dia está fraco);
- o cliente final tem um motivo para voltar (cartão fidelidade virtual).

## 2. Metas, não-metas e anti-metas

**Metas**
1. Fila de saída do WhatsApp persistente, uma por barbearia, com espaçamento e limites anti-banimento.
2. Conexão: nenhuma mensagem perdida quando cai, e a barbearia vê que caiu.
3. Lembrete de retorno no intervalo de cada cliente, calculado pelo histórico.
4. Horário desmarcado com lista de espera vazia: oferecer a clientes que estão "na época de voltar".
5. Detecção de dia fraco, sugestão de desconto no painel e envio aprovado pelo dono.
6. Cartão fidelidade virtual (carimbos) na área do cliente no site, com recompensa aplicada no atendimento.
7. Bot: levantamento dos pontos onde ele falha, que volta para o dono do produto escolher.

**Não-metas (fora deste pacote)**
- Desconto progressivo (% por corte).
- Mudanças no clube de assinatura. Clube e fidelidade são programas separados.
- Abrir e fechar caixa.
- Envio automático de promoção de dia fraco sem aprovação.
- Migrar barbearias para a API oficial do WhatsApp.
- Validade/expiração de carimbos.

**Anti-metas (falha mesmo que funcione)**
- Número de uma barbearia banido por volume ou padrão de envio do sistema.
- Mensagem perdida em silêncio (cai a conexão e a mensagem some).
- A fila de uma barbearia atrasar ou travar a de outra.
- Cliente recebendo várias mensagens promocionais na mesma semana.
- Bot ou atendente esperando a fila para responder uma conversa em andamento.

## 3. Restrições

- Backend Express + Prisma + Postgres; agendadores com `node-cron` em [scheduler.service.ts](../../../backend/src/services/scheduler.service.ts).
- Agendadores rodam só na instância 0 ([server.disableSchedulers.ts](../../../backend/src/server.disableSchedulers.ts)). As sessões Baileys vivem em memória no `whatsappManager`; o worker da fila precisa rodar no mesmo processo que segura as sessões.
- Redis é opcional no projeto (`REDIS_URL`); nada deste pacote pode depender dele.
- Baileys é conexão não oficial: a fila reduz o risco de banimento, não elimina.
- O provedor `official` (API oficial) já existe e deve continuar funcionando pela mesma fila.
- O projeto não é um repositório git; este documento não foi commitado.

## 4. Abordagens consideradas

**Fila de saída**
- **Escolhida: tabela no Postgres + worker no processo das sessões.** Sobrevive a reinício e a queda de conexão, é auditável e o painel pode mostrar o status. Uma fila lógica por barbearia; barbearias diferentes enviam em paralelo e uma não bloqueia a outra (decisão do dono do produto).
- Fila em memória: perde tudo no reinício.
- BullMQ + Redis: dependência nova e Redis obrigatório.

**Dia fraco**
- **Escolhida: sugestão no painel com aprovação em um clique.** O dono controla margem e volume de envio.
- Automático com teto de desconto: menos trabalho, mas dá desconto sem o dono ver.

**Recompensa do cartão fidelidade**
- **Escolhida: recompensa própria**, com resgate registrado e aplicado no atendimento como desconto do tipo fidelidade.
- Cupom pessoal gerado ao completar: o código pode ser repassado e a regra de somar com cupom vira "cupom sobre cupom".

## 5. Design por parte

### 5.1 Fila de saída do WhatsApp

**Situação atual.** Não há fila. O "throttle" do `whatsappManager.sendText` só bloqueia o mesmo texto para o mesmo número dentro de 1 s. `sendTransactionalWhatsAppText` passa `bypassThrottle` ligado por padrão, então todas as automações saem em rajada. As campanhas de marketing ([avaliacaoMarketing.worker.ts](../../../backend/src/modules/avaliacao-marketing/avaliacaoMarketing.worker.ts)) têm intervalo próprio, mas correm em paralelo às automações. Se a conexão está caída, o envio retorna `whatsapp_disconnected` e a mensagem é perdida.

**Tabela `WhatsAppOutboxMessage`**
- `id`, `companyId`, `toPhone`, `text`
- `priority`: `0` operacional imediata (confirmação de agendamento, entrada na fila de atendimento); `1` automação operacional (lembrete, link de avaliação, oferta de lista de espera); `2` promocional (retorno, dia fraco, campanhas de marketing)
- `kind`: string (`booking_confirmation`, `reminder`, `review_link`, `waitlist_offer`, `return_due`, `weak_day`, `marketing`, ...)
- `status`: `PENDING | SENDING | SENT | FAILED | CANCELLED | EXPIRED`
- `notBefore` (agendar e horário de silêncio), `expiresAt` (opcional: passou, vira `EXPIRED` sem enviar; ex.: lembrete depois do horário do agendamento)
- `dedupeKey` (opcional, único por empresa entre mensagens não canceladas)
- `attempts`, `lastError`, `sentAt`, `createdAt`, `metadata` (Json)
- Índice em `(companyId, status, priority, notBefore)`.

**Envio para a fila.** Função `enqueueWhatsAppMessage({ companyId, to, text, priority, kind, notBefore?, expiresAt?, dedupeKey?, metadata? })`. Todos os remetentes de automação, notificação e marketing passam por ela:
- os 11 arquivos que chamam `sendTransactionalWhatsAppText`, exceto rotas de teste;
- `agendaWhatsAppAutomation.service.ts:369`;
- o worker e a rota de marketing ([avaliacaoMarketing.worker.ts](../../../backend/src/modules/avaliacao-marketing/avaliacaoMarketing.worker.ts), [avaliacaoMarketing.routes.routes.marketing.ts](../../../backend/src/modules/avaliacao-marketing/avaliacaoMarketing.routes.routes.marketing.ts)).

**Ficam fora da fila e continuam diretos:**
- respostas do bot a uma mensagem recebida;
- respostas manuais da caixa de entrada ([agendaWhatsAppInbox.routes.ts](../../../backend/src/modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.routes.ts), [agendaWhatsAppBot.routes.ts](../../../backend/src/modules/agenda-whatsapp-bot/agendaWhatsAppBot.routes.ts));
- envios de teste do painel.

**Ação depois do envio.** Alguns remetentes hoje dependem do resultado imediato. A oferta da lista de espera, por exemplo, grava o estado da conversa e o horário da oferta. Esses remetentes passam a registrar um tratador por `kind`, chamado pelo worker quando a mensagem vira `SENT` ou `FAILED`. O prazo da oferta (TTL de 15 min) conta a partir do `sentAt`, não do momento em que a mensagem entrou na fila.

**Worker**
- Roda a cada ~2 s no processo da instância 0.
- Cada barbearia tem seu próprio `nextAllowedAt`. A cada volta, o worker pega as barbearias com mensagem vencida e envia no máximo 1 mensagem por barbearia. Barbearias diferentes são processadas em paralelo, com teto de concorrência e timeout por envio.
- A mensagem é reservada com `FOR UPDATE SKIP LOCKED`, e só há uma `SENDING` por barbearia por vez.
- Ordem de escolha: menor `priority`, depois `notBefore`/`createdAt` mais antigo.

**Espaçamento e limites (Baileys)**
- Espera aleatória depois de cada envio: prioridade 0 → 2–5 s; prioridades 1 e 2 → 15–45 s.
- Limites por barbearia para prioridades 1 e 2: 40 por hora e 250 por dia. A prioridade 0 não tem limite.
- Horário de silêncio para a prioridade 2: 21:00–08:00, no fuso da barbearia. O que cair nesse horário espera o fim dele.
- Limite por cliente: no máximo 1 mensagem de prioridade 2 a cada 7 dias para o mesmo telefone. O excedente vira `CANCELLED` com motivo.
- Tudo configurável por barbearia na configuração `whatsapp_outbox_settings`.
- Provedor `official`: mesma fila, sem espera nem limites de hora/dia. Horário de silêncio e limite por cliente continuam valendo.

**Falhas**
- Conexão caída ou deslogada: as mensagens ficam `PENDING`, sem tentativa de envio, e saem quando reconectar, respeitando `expiresAt`.
- Erro transitório: até 3 tentativas, com espera crescente.
- Número inexistente: `FAILED` sem nova tentativa.
- `SENDING` preso há mais de 5 min (o servidor caiu no meio): vira `FAILED` com motivo `interrupted` e não é reenviado, para evitar mensagem duplicada.

**Descadastro.** Se o cliente responder "parar" ou "sair", ele deixa de receber prioridade 2 (lista de descadastro por barbearia). Isso reduz denúncias, que são a principal causa de banimento.

**Painel.** Seção "Fila do WhatsApp" com:
- contagem por status;
- últimas 100 mensagens;
- botão para cancelar mensagens pendentes;
- configuração dos limites acima.

### 5.2 Estabilidade da conexão

**Já existe:**
- reconexão com espera crescente e aleatória ([whatsapp.manager.ts](../../../backend/src/modules/whatsapp/whatsapp.manager.ts));
- reconexão automática periódica;
- monitor de saúde da sessão;
- alerta ao admin do sistema quando a sessão é deslogada.

**Novo**
- Banner no painel da barbearia quando o WhatsApp está desconectado ou deslogado. O banner mostra quantas mensagens estão esperando na fila e tem um botão para reconectar (QR).
- Levantamento antes de mexer na reconexão: ler nos logs de produção os códigos de desconexão das últimas semanas (`scheduled reconnect`, `statusCode`) e só alterar a lógica se houver uma causa clara. Sem isso, mexer na reconexão é chute.

### 5.3 Retorno personalizado

**Situação atual.** A automação `inactiveNoBooking` ([runAgendaWhatsAppInactiveNoBookingTick.ts](../../../backend/src/modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick.ts)) envia depois de um número fixo de dias (padrão 15), igual para todos.

**Mudança.** A mesma automação ganha o modo "intervalo: fixo | pelo histórico do cliente". Fica uma automação e um modelo de mensagem só, para não mandar duas mensagens parecidas.
- Fonte das visitas: `AgendaAttendance` com `status = 'closed'`, por telefone normalizado, últimos 12 meses.
- Intervalo do cliente: mediana dos intervalos entre as últimas até 6 visitas. Exige pelo menos 3 visitas; o resultado é limitado entre 7 e 90 dias.
- Clientes sem histórico suficiente usam o número fixo configurado. No modo histórico, o padrão dele passa a ser 30.
- Data prevista = última visita + intervalo. A mensagem é enfileirada com prioridade 2 para a data prevista, a partir das 10:00.
- Não envia se:
  - o cliente tem agendamento futuro em `AgendaTotemBooking` (não cancelado);
  - o cliente está descadastrado;
  - a mensagem já foi enviada para esta última visita (`dedupeKey = return:{telefone}:{data da última visita}`).
- Nova variável de modelo: `{intervalo}`.

### 5.4 Desmarcou e a lista de espera está vazia

**Situação atual.** `tryOfferFreedBookingSlotToWaitlist` é chamado em todo cancelamento (painel, site, bot, rotina automática) e oferece a vaga, um cliente por vez, a entradas `WAITING` de `AgendaWaitlistEntry`, com prazo de 15 min.

**Mudança.** Se não houver nenhuma entrada compatível com a vaga, o sistema escolhe até 3 clientes (configurável) que:
- estão "na época": a data prevista de retorno (5.3) cai até 7 dias antes ou 3 dias depois do dia da vaga;
- não têm agendamento futuro;
- não estão descadastrados;
- fizeram o mesmo serviço na última visita.

A ordem de escolha é do mais atrasado para o menos atrasado.

Para cada um, o sistema cria uma `AgendaWaitlistEntry` `WAITING` com `metadata.source = 'auto_return_due'`, para aquele dia e aquela janela. O fluxo de oferta que já existe faz o resto: oferece um por vez, espera a resposta, expira e passa para o próximo. Se o telefone ainda não tiver um `Customer`, ele é criado com o nome do último atendimento.

Condições:
- só quando a vaga começa daqui a 2 h ou mais;
- só com a opção ligada no painel;
- usa um modelo de mensagem próprio ("abriu um horário…").

A oferta vai pela fila com prioridade 1.

### 5.5 Dia fraco

**Detecção.** Rotina diária às 07:00, no fuso da barbearia, para os dias D+1 a D+7.
- Capacidade: minutos de trabalho dos profissionais menos bloqueios. Reaproveitar `getProfessionalsAvailabilityForDate` e `getAgendaCompanyWorkingHours` de [agendaWhatsAppAgent.slots.ts](../../../backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.slots.ts).
- Ocupação atual: minutos agendados (`AgendaTotemBooking` não cancelados) / capacidade.
- Base de comparação: para o mesmo dia da semana nas últimas 8 semanas, a ocupação que existia com a mesma antecedência, contando só agendamentos com `createdAt` até (dia − antecedência). Comparar com a ocupação final daria falso alarme, porque dias futuros sempre estão mais vazios.
- O dia é fraco se a ocupação atual estiver 30% ou mais abaixo da base, e a base tiver pelo menos 4 semanas com dados.

**Sugestão.** Tabela `AgendaWeakDaySuggestion` com:
- `companyId`, `day`, `occupancyNow`, `occupancyBaseline`, `suggestedPercent`, `audienceSize`;
- `status` (`SUGGESTED | APPROVED | DISMISSED | EXPIRED`), `couponId`, `createdAt`.

Uma sugestão por dia. Ela expira quando o dia passa.

**Painel.** Cartão no início do painel, por exemplo: "Terça 10/12: 30% ocupada, normal 70%". Campos editáveis:
- desconto (padrão 15%);
- público: padrão são clientes com visita nos últimos 90 dias, sem agendamento futuro e não descadastrados, priorizando quem está "na época"; no máximo 40;
- texto da mensagem, com pré-visualização.

Botões: "Aprovar e enviar" e "Dispensar".

**Ao aprovar**
- Cria um `AgendaDiscountCoupon` `PERCENT` com código legível (ex.: `TERCA10`) e `metadata = { validDate: 'AAAA-MM-DD', source: 'weak_day', suggestionId }`.
- Enfileira as mensagens com prioridade 2.

**Validação nova de cupom.** Um cupom com `metadata.validDate` só vale para atendimento ou agendamento naquela data. A checagem vale em todo lugar onde cupom é validado; hoje é no fechamento do atendimento ([agendaAttendance.routes.routes.attendances2.ts](../../../backend/src/modules/agenda-attendance/agendaAttendance.routes.routes.attendances2.ts)).

### 5.6 Cartão fidelidade virtual

**Configuração** (`agenda_loyalty`), no painel:
- `enabled`, `enabledAt` (definido ao ligar);
- `stampsRequired` (padrão 10);
- `eligibleServiceKeys` (padrão: todos);
- `rewardServiceKey` (serviço dado de graça, escolhido pelo dono);
- `allowCouponWithLoyalty` (padrão `false`): permite usar cupom no mesmo atendimento em que se usa a recompensa.

**Carimbo.** 1 carimbo por atendimento `closed` cujo serviço principal esteja em `eligibleServiceKeys`, com fim depois de `enabledAt`. O cliente é identificado pelo telefone normalizado. Os carimbos são calculados a partir de `AgendaAttendance`, sem tabela própria. Assim, reabrir ou cancelar um atendimento corrige o saldo sozinho. O atendimento em que a recompensa é usada não ganha carimbo.

**Resgate.** Tabela `AgendaLoyaltyRedemption` com `companyId`, `phone`, `attendanceId`, `stampsUsed` e `createdAt`.

Saldo = carimbos elegíveis − soma de `stampsUsed`. A recompensa está disponível quando o saldo for maior ou igual a `stampsRequired`.

**No atendimento** (painel)
- Ao fechar, o painel mostra "Cartão: 9/10". Com o cartão completo, aparece o botão "Usar corte grátis".
- O payload de fechamento ganha `useLoyaltyReward: true`. O backend:
  1. revalida o saldo;
  2. desconta o preço do serviço de recompensa, até o valor do serviço principal; produtos não entram;
  3. grava `metadata.discount` com `type: 'loyalty'`;
  4. cria o resgate.
- Cupom junto com a recompensa só se `allowCouponWithLoyalty`. Nesse caso, o % do cupom incide sobre o que sobrou.
- Ao reabrir um atendimento que usou a recompensa, o resgate é apagado, como já acontece com o cupom.

**Área do cliente** (site público): nova aba `fidelidade` em `CustomerTabKey` ([types.ts](../../../frontend/src/pages/public-booking/types.ts)), mostrando:
- cartão com `stampsRequired` espaços e os carimbos preenchidos;
- "faltam X para seu {serviço} grátis";
- selo "recompensa disponível";
- lista de datas dos carimbos.

O endpoint público (sessão do cliente) é `GET` fidelidade do cliente logado.

**Clube.** Os carimbos contam para todos os clientes, assinantes ou não. Hoje o sistema não sabe no atendimento se o cliente é assinante, porque os benefícios do clube são só texto.

### 5.7 Bot

Não há queixa específica. O primeiro passo é um levantamento:
1. ler conversas reais (`AgendaWhatsAppMessage` / `AgendaWhatsAppConversation`) e os logs do agente;
2. listar de 3 a 5 pontos onde o bot erra ou desiste (com exemplo real de cada);
3. o dono do produto escolhe quais corrigir, e cada correção ganha um design curto próprio.

Nada no bot é alterado antes dessa escolha.

## 6. Ordem de construção

1. Fila de saída, com a migração de todos os remetentes (é a base de 3, 4 e 5).
2. Banner de conexão e levantamento dos logs de desconexão.
3. Retorno personalizado.
4. Desmarcou com lista de espera vazia.
5. Cartão fidelidade.
6. Dia fraco.
7. Levantamento do bot.

Cada etapa sai funcionando sozinha antes da próxima.

## 7. Decisões tomadas sem consulta (revisar)

- Valores padrão da fila: esperas de 2–5 s e 15–45 s; limites de 40 por hora e 250 por dia; silêncio das 21h às 8h; 1 mensagem promocional por cliente a cada 7 dias.
- Respostas do bot e da caixa de entrada ficam fora da fila.
- Mensagem presa em `SENDING` não é reenviada (pode faltar uma, mas não duplica).
- Descadastro por "parar/sair" para mensagens promocionais.
- O retorno personalizado substitui o modo fixo dentro da mesma automação, em vez de ser uma automação nova.
- Fonte das visitas: atendimentos fechados, não agendamentos.
- O cupom do dia fraco é um código único compartilhado, válido só naquela data.
- O carimbo conta por atendimento, não por serviço, e o atendimento que usa a recompensa não ganha carimbo.
- Carimbos sem validade.
- Assinantes do clube também ganham carimbo.

## 8. Deixado para quem construir

- Nomes de rotas, componentes e chaves de configuração (seguir o padrão dos módulos vizinhos).
- Concorrência máxima do worker e intervalo exato da volta.
- Formato do tratador pós-envio por `kind`.
- Layout visual do cartão fidelidade e do cartão de dia fraco (seguir o design system em `frontend/src/design-system`).
- Testes: cálculo de mediana/intervalo, regra de dia fraco, saldo de carimbos e escolha da próxima mensagem da fila, cada um com um teste pequeno.
