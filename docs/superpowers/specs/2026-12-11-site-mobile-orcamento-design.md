# Site no celular, orçamento pelo site, painel "Precisa de você hoje" e identidade do estúdio

Aprovado pelo usuário em 2026-12-11 ("sim" ao desenho curto, opção (a) do orçamento).

## Intenção

- O cliente no celular chega e vê os serviços logo de cara, com um botão "Agendar" sempre visível.
- Tatuagem com preço que depende do desenho: ideia → fotos de referência → tamanho e local → orçamento → sinal → horário.
- Barbearia: caminho curto (serviço → profissional/horário → confirmação), que já existe.
- Dono do estúdio abre o painel e vê o que precisa dele hoje.
- O estúdio tem cara própria: logo, cores, fotos dos serviços, avatares e trabalhos de cada profissional.

## Abordagens do orçamento pelo site

- **(a) escolhida:** o site coleta ideia, fotos, tamanho, local e WhatsApp e cria o mesmo pedido que o robô cria
  (`AgendaQuote` em `aguardando_orcamento` + conversa no Quadro). Preço, sinal e horário seguem no WhatsApp pelo fluxo
  que já existe (`/quotes/:id/send` → cliente aceita → robô agenda).
- (b) página pública do orçamento com Pix e horário: mais redonda, mas tela pública nova com link seguro e pagamento. Fica para depois.

## Decisões

- Serviço "sob orçamento": `quoteOnly` no metadata do serviço. Modo de preço `orcamento` → todos os serviços são sob orçamento;
  `misto` → só os marcados; `fixo` → nenhum. O endpoint público de serviços passa a devolver `priceMode`.
- Rota pública `POST /api/public/agenda/:companyId/quote-requests` (multipart, até 5 imagens de 8 MB, rate limit de escrita).
  Cria/atualiza a conversa do telefone, cria o orçamento já preenchido, guarda as referências no R2 privado,
  avisa o dono e manda ao cliente uma confirmação pelo WhatsApp (outbox).
- Celular: depois de uma capa menor vem a seção de serviços; "sobre", galeria e equipe vão para depois. Botão fixo "Agendar"
  aparece enquanto a seção de agendamento não está na tela. Computador sem mudança.
- Painel: `GET /agenda/dashboard/attention` com 4 contagens (conversas em handoff, orçamentos a enviar, sinais pendentes,
  agendamentos de hoje sem confirmação); bloco no topo do Dashboard, some com tudo zerado.
- Identidade: miniatura do serviço na lista, avatar do profissional; "Trabalhos" por profissional (até 12 URLs no metadata
  do profissional), editáveis na tela de Profissionais e mostrados no site na seção da equipe.
- Logo e imagens do estúdio de teste: geradas por código (originais), enviadas pelo painel; cores pela paleta existente.

## Não-objetivos

- Pagamento do sinal no site para orçamento; remarcar/cancelar via Instagram; agenda em grade por profissional.

## Restrições

- Deploy só com permissão. Nada de segredo no repositório.
