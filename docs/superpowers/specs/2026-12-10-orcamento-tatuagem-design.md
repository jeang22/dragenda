# Orçamento sob demanda pelo WhatsApp (tatuagem e afins)

Data: 2026-12-10
Status: aguardando aprovação

## Por quê

Estúdio de tatuagem não vende "serviço de preço fixo": cada peça é orçada. Hoje o bot do Studio Time encaixa qualquer pedido num serviço do catálogo (ex.: "Fineline pequena, R$ 350") e agenda com esse preço, mesmo quando o cliente descreve uma peça maior e pede avaliação. O tatuador perde tempo respondendo curioso e o preço combinado não fica registrado em lugar nenhum.

Objetivo: o bot faz a triagem e coleta tudo que o tatuador precisa (descrição, tamanho, local, fotos de referência), entrega o pedido pronto no painel, o dono orça por um formulário, o bot leva o orçamento ao cliente, cobra o sinal (se o estúdio cobra) e agenda a 1ª sessão com o preço combinado gravado.

Sucesso: um estúdio de teste roda o fluxo de ponta a ponta pelo WhatsApp sem o dono digitar nada além do formulário de orçamento (e, no modo manual, o clique "Sinal recebido").

## Objetivos

- Triagem pelo bot para pedidos personalizados, com coleta de fotos de referência.
- Orçamento preenchido no painel e enviado ao cliente pelo bot.
- Sinal configurável por estúdio: desligado, manual (chave Pix + dono valida) ou automático (Pix pelo mesmo caminho do sinal do site de agendamento: credenciais da página Pagamentos, `paymentService`, status `PENDING_PAYMENT` e job de expiração existentes).
- 1ª sessão agendada pelo bot com o profissional escolhido no orçamento; demais sessões marcadas pelo profissional no painel, ligadas ao mesmo orçamento.
- Quadro (kanban) passa a andar sozinho pelas etapas do orçamento.

## Fora do escopo (agora)

- Login separado por tatuador / cada um ver só os seus orçamentos.
- Pagamento de sinal por cartão.
- Bot negociando preço (contraproposta sempre vai para o dono).
- Bot agendando a 2ª sessão em diante.
- Relatórios (taxa de fechamento, ticket médio) — a tabela nova permite fazer depois.

## Anti-objetivos

- Bot inventar preço para pedido personalizado.
- Vaga ficar presa para sempre no modo automático.
- Fluxo quebrar quando o estúdio não tem chave de IA.
- Barbearia/serviço de preço fixo mudar de comportamento.

## Quem usa e quando

Vale para empresas com modo de preço `orcamento` ou `misto` (setting `agenda_price_mode`; tatuagem é `misto` por padrão, barbearia é sempre `fixo` e fica de fora). WhatsApp precisa estar em modo `agent`.

## Abordagens consideradas

- **A) Tabela própria de orçamentos (escolhida).** Um registro por pedido, com triagem, fotos, valores, status e vínculo com agendamentos. Permite vários orçamentos por cliente, histórico e relatórios futuros. Custo: migration e módulo novo.
- **B) Tudo no metadata JSON da conversa do inbox.** Mais rápido, mas um orçamento por conversa (o segundo sobrescreve), sem histórico nem relatório. Descartada: vira retrabalho.
- **Triagem por IA livre.** Descartada: quebra sem chave de IA e é imprevisível. Ficou: perguntas fixas (como o resto do bot), com IA opcional só para reescrever o texto e extrair campos quando o cliente manda tudo numa frase.

## Decisões do dono do produto

1. Orçamento é devolvido **pelo painel** (formulário no cartão do Quadro), não pelo WhatsApp do tatuador.
2. Sinal: o estúdio configura **se cobra**; se cobra, escolhe **automático** ou **manual** (dono valida). Automático reaproveita o Pix de sinal que o site de agendamento já usa (configuração da página Pagamentos), não o OAuth do Mercado Pago (opção A escolhida pelo dono).
3. Ordem: cliente **escolhe o horário primeiro**; a vaga fica presa aguardando o sinal.
   - Automático: presa por 30 min; sem pagamento, libera e o bot avisa.
   - Manual: presa até o dono validar ("Sinal recebido") ou liberar ("Liberar vaga").
4. Todo orçamento cai para o **dono do estúdio**, que escolhe no formulário qual profissional fará.
5. Orçamento informa **valor total, número de sessões e duração por sessão**; o bot agenda a **1ª sessão**, o profissional marca as próximas no painel.

## Fluxo

### 1. Triagem (bot)

Quando o cliente fala com uma empresa `misto`/`orcamento` e o pedido não é claramente um item de preço fixo do catálogo, o bot pergunta se é **flash/catálogo** ou **personalizada**. Em modo `orcamento`, pula a pergunta e vai direto para personalizada.

Personalizada → o bot coleta, em sequência (pulando o que o cliente já disse):
1. O que quer tatuar (descrição livre).
2. Tamanho aproximado (cm).
3. Local do corpo.
4. Fotos de referência ("pode mandar quantas quiser; quando terminar, diga *pronto*"). Opcional — "não tenho" avança.
5. Se é a primeira tatuagem (sim/não).

Com IA configurada, um texto do cliente que já traga vários campos ("rosa fineline de 12cm no antebraço") preenche todos de uma vez. Sem IA, segue pergunta a pergunta.

Fim da triagem: bot responde "Passei seu pedido para o tatuador, ele te retorna com o orçamento em breve 🙂", o orçamento vai para `aguardando_orcamento`, o dono recebe aviso no WhatsApp de notificação (o mesmo de `notifyAdminWhatsAppHandoffRequested`) com resumo e link do cartão.

Enquanto aguarda orçamento, mensagens do cliente entram no orçamento como observação (e fotos novas como referência) e o bot responde só "Já está com o tatuador, assim que ele orçar eu te aviso". Pedido explícito de humano continua funcionando (handoff normal).

### 2. Fotos

Hoje mídia sem legenda gera uma resposta pedindo texto e não é guardada. Passa a ser: durante a triagem (ou aguardando orçamento), imagem recebida é baixada do WhatsApp e enviada ao R2 (`uploadBuffer`, conta via `getCompanyR2Account`), e a chave fica no orçamento. Fora do fluxo de orçamento, o comportamento atual continua.

### 3. Orçamento (painel)

No Quadro, o cartão de um orçamento mostra: respostas da triagem, fotos (miniaturas clicáveis), observações e a conversa. Formulário:
- Profissional (obrigatório, lista de profissionais da empresa).
- Valor total (R$).
- Número de sessões (≥ 1).
- Duração por sessão (min).
- Sinal (R$): pré-preenchido pela configuração (valor fixo ou % do total), editável; zero ou oculto se o estúdio não cobra.
- Observação para o cliente (opcional).

"Enviar orçamento" → bot manda ao cliente um texto formatado (peça, valor, sessões, duração, sinal) terminando com "Quer seguir e escolher o dia da primeira sessão?" → status `enviado`.

O dono pode enviar um novo orçamento a qualquer momento (substitui os valores vigentes; o anterior fica no histórico do registro).

### 4. Resposta do cliente

- Aceita → bot oferece datas/horários do profissional escolhido, com a duração da sessão do orçamento (não a duração de um serviço do catálogo).
- Pede desconto / mudança → status `negociando`, dono avisado, bot responde "Vou falar com o tatuador e já te retorno".
- Recusa → status `recusado`, cartão vai para `perdido` com motivo; bot agradece.

### 5. Agendamento e sinal

Cliente escolhe horário → cria o agendamento da 1ª sessão com `metadata` contendo `quoteId`, `price` (valor total), `deposit`, `session: 1`, `sessions` (total). Fluxo de nome/senha de acesso do cliente igual ao atual.

- **Sem sinal:** agendamento confirmado na hora, mensagem de confirmação atual.
- **Sinal automático:** mesmo caminho de `publicAgenda.routes.bookingCreate.ts`: agendamento com `statusOverride: 'PENDING_PAYMENT'`, Pix via `paymentService.createPayment` com o gateway configurado na página Pagamentos, confirmação pelo fluxo de pagamento já existente, expiração pelo `agendaPendingPaymentExpiry.service.ts` (configurado em 30 min, dentro do limite 10–30 atual). Ao confirmar, o bot manda a confirmação; ao expirar, o bot avisa e oferece novo Pix/outro horário (o builder verifica se o fluxo existente já dispara mensagens e liga o aviso do bot nesses pontos).
- **Sinal manual:** agendamento "aguardando sinal"; bot manda a chave Pix cadastrada e pede o comprovante (texto ou imagem, anexado ao orçamento). Dono clica "Sinal recebido" → confirmado + mensagem. "Liberar vaga" → cancelado + bot avisa. Lembrete ao dono se ficar 24 h pendente.

O sinal é registrado como pago no orçamento (valor, data, modo, id do pagamento MP quando houver).

### 6. Sessões seguintes

No cartão/orçamento, botão "Agendar próxima sessão" abre o agendamento do painel já com cliente, profissional e duração preenchidos e `metadata.quoteId` + `session: n`. Sem sinal nas sessões seguintes.

## Configuração (Configurações → Orçamento / Sinal)

- Cobrar sinal: não / sim.
- Tipo de valor: fixo (R$) ou percentual (%) do orçamento.
- Modo: automático (habilitado só com gateway configurado na página Pagamentos; senão mostra link para essa página) ou manual (campo chave Pix obrigatório).
- Tempo de reserva no automático: 30 min (fixo nesta versão).

## Dados

Nova tabela (nome sugerido `agenda_quotes`):
- id, companyId, conversationId (inbox), phone, customerName.
- status: `coletando | aguardando_orcamento | enviado | negociando | aceito | aguardando_sinal | agendado | recusado | cancelado`.
- triagem: description, sizeCm, bodyPart, firstTattoo, notes (observações do cliente).
- referências: lista de chaves R2 (+ tipo/mime, data).
- orçamento vigente: professionalId, totalPrice, sessions, sessionMinutes, depositAmount, messageToCustomer, sentAt; histórico de versões anteriores (JSON).
- sinal: depositMode (`none|manual|auto`), depositStatus (`pendente|pago|expirado|liberado`), paidAt, mpPaymentId, comprovante (chave R2 ou texto).
- bookingIds (sessões ligadas).
- timestamps.

Kanban: o estágio do cartão passa a ser derivado do status do orçamento ativo da conversa (mapeamento direto para os estágios existentes `coletando_dados`, `aguardando_orcamento`, `orcamento_enviado`, `negociando`, `aguardando_sinal`, `agendado`, `perdido`). Mover o cartão à mão continua possível.

## Restrições

- Funcionar sem chave de IA.
- Não alterar o fluxo de empresas `fixo` (barbearia).
- Mensagens ao cliente em português, tom do bot atual.
- Valores monetários em centavos ou Decimal, nunca float para dinheiro.
- Pix automático usa as credenciais de pagamento **do estúdio** (página Pagamentos), nunca a conta da plataforma.
- Webhook valida assinatura (já existe `verifyMercadoPagoSignature`).
- Fotos só acessíveis pelo painel autenticado da empresa (URL assinada ou rota autenticada), não públicas.

## Riscos conhecidos

- R2 pode não estar configurado na VPS; sem R2, fotos não são guardadas (o fluxo deve seguir avisando o dono para ver as fotos no WhatsApp).
- Baileys 7 é novo no projeto; download de mídia não foi testado nele.
- Conversa duplicada com/sem 55 (`558591212124` vs `8591212124`) já existe no inbox; o orçamento deve se ligar à conversa normalizada.
- Lembrete atrasado do modo bot ("Conseguiu agendar pelo link?") disparou no meio do fluxo do agente; precisa não disparar com orçamento ativo.

## Decisões tomadas na revisão (calls do Claude, sujeitas a correção)

- **Reenvio de orçamento:** permitido enquanto o status for `aguardando_orcamento`, `enviado` ou `negociando`. Bloqueado a partir de `aguardando_sinal`/`agendado`; para mudar depois disso, o dono cancela o agendamento da sessão (o sinal pago fica registrado no orçamento e o estorno, se houver, é por fora).
- **Orçamento ativo:** no máximo um orçamento aberto por conversa (status antes de `agendado`/`recusado`/`cancelado`). Mensagens novas se ligam a ele. Pedido novo depois que o anterior fechou cria outro orçamento; o cartão do Quadro mostra o mais recente.
- **Sem IA:** a resposta ao orçamento é por opções numeradas ("1 – Quero agendar / 2 – Quero conversar sobre o valor / 3 – Não quero") mais palavras-chave óbvias (sim, bora, fechado / caro, desconto / não, desisto). A pergunta "flash ou personalizada" também é numerada.
- **Flash vs personalizada:** em empresas `misto`, o bot sempre pergunta antes de oferecer serviço do catálogo quando o cliente não citou um serviço pelo nome exato. Empresas `fixo` (barbearia) não mudam.
- **Sinal existente por serviço:** continua valendo para itens do catálogo (flash) como hoje. A configuração nova de sinal vale só para orçamentos.
- **Sinal manual** usa um status próprio de agendamento (não `PENDING_PAYMENT`), para o job de expiração atual não liberar a vaga.

## Deixado para quem constrói

Nomes de arquivos/rotas, formato exato das mensagens, layout do formulário dentro do padrão do design system, onde rodar o job de expiração do Pix (scheduler existente), e os ajustes no caminho de Pix de sinal do site para ser chamado pelo bot.
