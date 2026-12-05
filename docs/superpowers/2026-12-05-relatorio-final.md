# Relatório final — WhatsApp, retenção, fidelidade e dia fraco (05/12/2026)

Lista completa das decisões que tomei no seu lugar (cada uma com o custo se estiver errada) e dos pequenos problemas que deixei para depois. Fonte: os ledgers em `.superpowers/sdd/plano-N/progress.md`.

## Decisões tomadas

### Plano 1 — Fila de saída do WhatsApp e aviso de conexão

- comando de teste = 'npx vitest run src' em S:\ (PowerShell) — vitest quebra com drive minúsculo s: e npm test inclui dist/*.test.js (pré-existente) — custo: nenhum, só comando
- índice parcial declarado no schema (partialIndexes já habilitado) e migration gerada por prisma (--create-only) em vez de escrita à mão — evita drift — custo: nenhum.
- removidos 5 DROP INDEX que o prisma gerou (índices de integridade escritos à mão); aplicado com migrate deploy, não migrate dev — migrate dev tentaria dropá-los de novo — custo se errado: nenhum, índices preservados.
- normalizeOutboxPhone é cópia local de normalizePhoneForWhatsapp (o original importa prisma/cache) — mantém módulo puro testável — custo: duplicação de 6 linhas (marcada shortcut).
- isOptOutText em arquivo puro whatsappOptOut.text.ts (re-exportado por whatsappOptOut.ts) — teste não importa prisma — custo: nenhum.
- dedupe consulta QUALQUER status (inclusive CANCELLED), não só ativos — senão envio auto-cancelado (opted_out/client_promo_cap) seria re-enfileirado a cada tick do cron — custo se errado: reenvio manual de mensagem cancelada exige dedupeKey novo.
- cancelamento manual também chama o tratador (result null) — senão oferta de lista de espera cancelada ficaria OFFERED para sempre — custo: nenhum.
- countPendingOutbox ficou no service (plano dizia worker) — rotas importam sem puxar o worker — custo: nenhum.
- 'outbox_timeout' (corrida de 60s) é falha permanente, não transitória — o envio pode ter saído; repetir duplicaria — custo: mensagem perdida se o timeout for falso positivo. Teste adicionado (RED→GREEN).
- verificação manual com provedor 'official' sem credenciais em empresa local (não há sessão Baileys conectada aqui) — exercita claim SQL, decisão, expiração e recuperação — custo: espaçamento real Baileys só verificável em ambiente com WhatsApp conectado.
- kind 'queue_called' (plano dizia queue_join; o envio real é a chamada "é a sua vez") com expiresAt = agora + CALL_GRACE_MIN — custo: nenhum.
- confirmação em lote usa kind 'booking_confirmation_batch' (tratador chama markBatchSent); individual 'booking_confirmation' (applyBookingConfirmationOutboxResult). Removida a trava de 2 min de reenvio (substituída por confirmationQueuedAt + dedupe) — custo: nenhum.
- entrada/cancelamento da lista de espera do site ('waitlist_joined'/'waitlist_cancelled') sem tratador; metadata guarda QueuedAt/OutboxId no lugar de LastProvider/SentAt — eram só auditoria — custo: perde-se o messageId no metadata da entrada (fica na fila).
- worker passa allowSendToSelf via env AGENDA_WHATSAPP_ALLOW_SEND_TO_SELF — preserva comportamento de teste anterior — custo: nenhum.
- removidas as travas de 2 min de reenvio do lembrete (o tick inteiro) — substituídas por reminderQueuedAt + dedupeKey; a do review link ficou (inofensiva) — custo: nenhum.
- verificação = typecheck + mesmo padrão já validado por smoke-t6 (tratador grava metadata); expiração de lembrete validada no smoke-worker (EXPIRED) — custo: tick de lembrete completo não exercitado localmente (exige templates/agenda configurados).
- oferta só é "ativa" se a fila devolveu PENDING/SENDING (deduplicada contra oferta antiga já resolvida não marca OFFERED) — evita entrada presa em OFFERED — custo: nenhum.
- tratador ignora resultado se waitlistOfferOutboxId da entrada não é o desta mensagem (oferta já substituída) — custo: nenhum.
- aviso de não-resposta mantém o campo waitlistOfferNoReplySentAt (gravado ao enfileirar) para preservar a regra "só uma vez" do tick — custo: campo significa "despachado para a fila", não "entregue".
- inativo grava o dispatchLog também quando a fila devolve CANCELLED (descadastro/limite) — decisão final para aquela visita; evita reavaliar a cada minuto — custo: nenhum.
- marketing com mídia (sendMediaBatch) e via API oficial continua fora da fila (fila só carrega texto); continua com o intervalo AVALIACAO_MARKETING_SEND_DELAY_MS (padrão 2s) — custo se errado: campanha Baileys com imagem ainda sai sem limites anti-ban. Próximo passo: suporte a mídia na fila.
- job de marketing na fila fica com status 'sending' (enum AvaliacaoSendStatus não tem 'queued'); worker de marketing só pega 'pending', então não reprocessa — custo: painel mostra "enviando" até sair.
- fila virou 4ª aba "Fila de envio" na página WhatsApp (não abaixo da conexão) e botão Cancelar fica dentro da coluna Situação — no celular a 6ª coluna sumia na rolagem — custo: nenhum.
- aviso só aparece se há mensagem esperando (outboxPending>0) ou sessão deslogada (auth_failed) — sem isso toda barbearia que não usa WhatsApp veria o aviso para sempre — custo: barbearia desconectada sem nada na fila não é avisada.
- sem acesso aos logs de produção — entregue backend/scripts/whatsapp-disconnect-report.mjs (só leitura, com --selftest) + doc com tabela de códigos e o que fazer; números ficam para o dono rodar no servidor — custo: recomendação de reconexão ainda pendente.
- oferta não é enviada se gravar a chave na entrada falhar (antes: "proceed anyway") — sem a chave ninguém casa o resultado — custo: falha de banco nesse instante = vaga não oferecida a essa pessoa (o tick/cancelamento seguinte tenta de novo).
- oferta que não saiu repassa a vaga na hora, sem checar se o horário continua livre — mesmo comportamento que o tick já tinha ao expirar oferta — custo: se o horário foi ocupado no meio tempo, a próxima pessoa recebe oferta de vaga já tomada (o SIM dela falha na criação do agendamento).
- precheck de agendamento — agendamento apagado conta como cancelado (não envia); mensagem sem bookingId passa — custo: nenhum conhecido.
- horário de silêncio em campanha direta devolve o envio para 'pending' com lastAttemptAt = fim do silêncio, e o worker de campanhas só pega pending com lastAttemptAt nulo ou no passado — evita que envios segurados travem o lote dos outros — custo: lastAttemptAt passa a significar "não antes de" nesses envios.
- I7 parcial — envio direto (mídia/oficial) respeita o limite por cliente mas não conta para ele (não grava linha na fila) — custo: cliente pode receber 1 campanha com imagem + 1 de texto na mesma semana.
- substitui o Ruling da Task 8 (tratador casa por waitlistOfferOutboxId → agora casa pela chave gravada antes de enfileirar) e, em parte, o da Task 9 (mídia/oficial fora da fila agora passa por checkPromoGate) — custo: nenhum.

### Plano 2 — Retorno personalizado e vaga para clientes "na época"

- plano não passou por revisão do dono — ele delegou todas as decisões ("pode executar e tomar todas decisões daqui pra frente") — custo: escopo pode divergir do que ele imaginaria; spec 5.3/5.4 aprovada é a autoridade.
- modo histórico só envia para data prevista nos últimos 2 dias (não recupera atrasados antigos) — ligar o modo numa barbearia antiga não dispara promoção em massa — custo: cliente já atrasado ao ligar o modo só recebe depois da próxima visita (ou pelo fluxo "na época" de vaga desmarcada).
- dias fixos e dias de fallback são o mesmo campo (inactiveNoBookingDays); o painel troca 15→30 ao ligar o histórico — spec pede padrão 30 no modo histórico sem campo novo — custo: quem trocar o modo pela API (sem painel) fica com 15.
- liga/desliga da vaga "na época" usa autoMessagesEnabledByKey.waitlistAutoReturnOffer (padrão false), como os outros modelos — custo: nenhum.
- modo histórico roda no máximo 1x por empresa por dia (Map em memória) e erro no carregamento é logado sem derrubar o laço das outras empresas — custo: reinício do processo repete a varredura (dedupe da fila evita mensagem duplicada).
- precheck 'inactive_no_booking' (barra se o cliente agendou) vale também para o modo fixo — spec 5.3 pede "não envia se tem agendamento futuro"; o modo fixo não checava — custo: nenhum.
- "na época" usa como prazo fixo (clientes com <3 visitas) o inactiveNoBookingDays no modo histórico e 30 no modo fixo — spec dá 30 como padrão do modo histórico — custo: nenhum relevante.
- entrada automática não recebe o aviso "não recebemos sua resposta… avisaremos de novas vagas" — o cliente não pediu lista de espera, a promessa seria falsa — custo: nenhum.
- a checagem "opção ligada" e "vaga a ≥ 2 h" ficou dentro de fillWaitlistWithReturnDueClients (plano dizia em tryOffer) — função autossuficiente, tryOffer só chama — custo: nenhum.

### Plano 3 — Cartão fidelidade

- plano sem revisão do dono (decisões delegadas) — custo: escopo pode divergir; spec 5.6 é a autoridade.
- spec diz "ao reabrir um atendimento o resgate é apagado, como já acontece com o cupom" — não existe reabertura no sistema (nem para cupom); nada implementado — custo: se a reabertura for criada depois, precisa apagar o resgate.
- configuração do cartão fica na página Cupons (seção nova), não numa página nova do menu — custo: nenhum.
- `prisma migrate dev --create-only` recusa rodar sem terminal interativo — migração 20261205090000_agenda_loyalty_redemption escrita à mão no formato do Prisma e aplicada com `migrate deploy`; `migrate diff` depois mostra só os índices manuais antigos — custo: nenhum se o diff estiver certo.
- resgate guarda attendanceId = id legado do atendimento (mesmo campo que o resgate de cupom usa) — custo: nenhum.
- busca de atendimentos por telefone filtra pelos 8 últimos dígitos e confere normalizado (atendimento pode ter 55/máscara) — custo: consulta um pouco mais larga.
- sem pg_advisory_xact_lock — a transação do fechamento já é Serializable com nova tentativa; o snapshot seria tirado antes do lock, então o lock não ajudaria. Smoke prova: dois fechamentos simultâneos, só um resgata — custo: se o nível de isolamento da transação mudar, perde a proteção.
- serviço base com valor 0 ou ausente → 409 (não gasta carimbos para desconto zero); serviço de recompensa apagado do catálogo → 409 — custo: nenhum.
- metadata.discount.discountAmount = desconto total (cartão + cupom), totalBeforeDiscount = total; relatório de receita bruta continua certo — custo: nenhum.
- aba "Fidelidade" do site só aparece depois que /loyalty/me responde enabled (sem campo novo no ui público) — custo: aba surge com pequeno atraso ao abrir a conta.
- no fechamento, ligar "usar grátis" com cupom não permitido limpa e trava o campo de cupom — custo: nenhum.

### Plano 4 — Dia fraco (e levantamento do bot)

- plano sem revisão do dono (decisões delegadas) — custo: escopo pode divergir; spec 5.5 é a autoridade.
- "fuso da barbearia" = APP_TIMEZONE (o sistema tem um fuso só) — custo: barbearia fora do fuso padrão recebe a rotina na hora errada.
- capacidade das semanas passadas usa horários e profissionais de hoje (não há histórico de horários) — custo: base distorcida logo depois de mudar horários/equipe.
- base ignora agendamentos hoje cancelados (não há data de cancelamento) — custo: base um pouco menor que a real, o que deixa a detecção mais conservadora.
- "semana com dados" = capacidade > 0 e pelo menos 1 agendamento no fim daquele dia; base = média dessas semanas — custo: nenhum relevante.
- dia fraco sem ninguém no público não vira sugestão (nada para aprovar e enviar) — custo: dono não vê o aviso de dia fraco quando não há clientes para chamar.
- migração 20261205120000_agenda_weak_day_suggestion escrita à mão (migrate dev não roda sem terminal), aplicada com deploy — custo: nenhum.
- mensagens expiram ao meio-dia do próprio dia (aprovada à noite, sai às 08h depois do silêncio) — custo: mensagem presa na fila (WhatsApp caído) depois desse horário não sai.
- aprovar no próprio dia ou depois é recusado (409) — custo: dono que abre o painel na manhã do dia fraco não consegue mandar promo de última hora.
- código do cupom = DIA+%, com -DDMM e depois sufixo aleatório se já existir — custo: nenhum.
- precheck da fila descarta a promo de quem agendou enquanto esperava — custo: nenhum.
- data do cupom no fechamento = dia de scheduledAt (ou startedAt) do atendimento; na rota de validação = hoje — custo: atendimento que vira a meia-noite pode recusar o cupom.
- texto padrão termina com "Para não receber promoções, responda PARAR." (descadastro do plano 1) — custo: nenhum.
- no navegador testei só "Dispensar"; "Aprovar e enviar" não foi clicado porque o servidor local mandaria WhatsApp de verdade se houver sessão conectada — aprovação coberta pelo smoke-t23 — custo: o clique do botão de aprovar não foi visto funcionando na tela.
- o banco local não tem conversas reais (0 mensagens) e não acesso produção — criei backend/scripts/whatsapp-bot-survey.ts (só leitura, telefones mascarados, selftest ok) para rodar no servidor; a lista de 3–5 falhas sai do resultado dele — custo: levantamento fica pendente até alguém rodar o script em produção.

## Pequenos problemas deixados para depois

### Plano 1 — Fila de saída do WhatsApp e aviso de conexão

- M2 índice (companyId, status, sentAt) para as contagens de limite — só pesa com muito volume.
- M3 com AGENDA_WHATSAPP_AWAIT_ACK_MS ligado, no_ack_timeout é reenviado e pode duplicar — env desligada por padrão.
- M4 prazo de 3 dias na fila pode expirar campanha com mais de ~600 destinatários (250/dia × 70%).
- M7 limite por cliente conta por createdAt e sem trava — dois enfileiramentos simultâneos podem passar os dois.

### Plano 2 — Retorno personalizado e vaga para clientes "na época"

- se o primeiro tick do dia rodar depois das 21h (servidor reiniciado à noite), o retorno cai no silêncio e sai às 08h do dia seguinte, não às 10h.
- dois cancelamentos simultâneos de horários diferentes podem oferecer as duas vagas ao mesmo cliente "na época".
- clientes criados pelo preenchimento automático aparecem na lista de Clientes com o nome do último atendimento (ou "Cliente").
- a lista de espera do painel mostra as entradas automáticas sem selo de "automático".

### Plano 3 — Cartão fidelidade

- telefone gravado com máscara ("96666-0002") no atendimento não casa com o filtro dos 8 últimos dígitos — atendimentos vêm de agendamentos com telefone só dígitos, então só afeta dado legado.
- se a barbearia desliga o cartão com a aba "Fidelidade" aberta no site, a área cai no conteúdo do Clube até o cliente trocar de aba.
- datas listadas no cartão do site são as N mais recentes, não exatamente os carimbos "atuais" depois de um resgate antigo.

### Plano 4 — Dia fraco (e levantamento do bot)

- o público é recalculado na aprovação; o número mostrado no cartão (da detecção) pode diferir do número de mensagens enviadas.
- cada barbearia faz ~70 consultas às 07:00 (7 dias × 9 dias de base); ok hoje, pode pesar com centenas de barbearias.
- cupom do dia fraco não tem limite de usos (código compartilhado, como a spec decidiu); quem recebe pode repassar.
