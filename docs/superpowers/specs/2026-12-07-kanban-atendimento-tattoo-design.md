# Kanban de atendimento para negócios com orçamento (fase 1)

## Intenção
O DRAgenda passa a atender estúdios de tattoo. O preço quase sempre depende de conversa, então o estúdio precisa ver onde cada cliente parou. O mesmo vale para studios de beleza que orçam antes (noiva, evento, pacote). Barbearia não precisa.

## Fases
1. **Esta:** perfil `tatuagem` e kanban sobre as conversas do WhatsApp.
2. Orçamento e sessões: coleta de dados e fotos pelo bot, modo de preço (fixo, sob orçamento, misto), catálogo/flash, sinal, negociação com valor mínimo.
3. Instagram DM. O pedido de aprovação na Meta pode começar antes.

## Entra na fase 1
- Perfil `tatuagem` no cadastro, no mesmo padrão de `barbearia` e `studio` (nomes, tema, conteúdo inicial).
- Configuração "modo de preço" da empresa: `fixo`, `orcamento` ou `misto`. Padrão: `misto` em `tatuagem`, `fixo` nos demais. Disponível em `tatuagem`, `studio` e `agenda`; não em `barbearia`.
- Tela "Atendimentos" em kanban, só quando o modo é `orcamento` ou `misto`. Um card por conversa.
- Nesta fase o modo só mostra ou esconde o quadro; o bot se adapta na fase 2.
- Correção: a busca por número na tela Conversas passa a filtrar.
- Colunas: Novo, Coletando dados, Aguardando orçamento, Orçamento enviado, Negociando, Aguardando sinal, Agendado, Em andamento, Concluído, Perdido.
- Card: nome ou telefone, prévia da última mensagem, de quem é a vez (cliente ou estúdio), tempo parado, alerta "precisa de humano" (status `handoff`). Clicar abre a conversa na caixa de entrada.
- Mover: arrastar ou escolher a coluna em um seletor no card (celular e teclado).
- Perdido pede um motivo (opcional).

### Movimentos automáticos
| Fato | Vai para |
|---|---|
| primeira mensagem do cliente | Novo |
| agendamento confirmado para o telefone | Agendado |
| atendimento fechado | Concluído |
| cliente de card Concluído ou Perdido volta a escrever | Novo |

Os demais movimentos são manuais nesta fase; a fase 2 automatiza coleta, orçamento, negociação e sinal. "Em andamento" é manual até existirem sessões.

Um movimento automático nunca falha a operação que o disparou (mensagem, agendamento, fechamento).

## Fora da fase 1
Orçamento, fotos, negociação, Instagram, colunas configuráveis, modo de preço por profissional (fase 2), lista de agendamentos abandonados.

Hoje uma foto sem legenda não aparece na caixa de entrada. Isso é resolvido na fase 2.

## Abordagens consideradas
| Como | Troca |
|---|---|
| **Campo `stage` na conversa (escolhida)** | simples; um card por cliente |
| Tabela de projetos/cards | vários pedidos por cliente, mas exige o orçamento que só vem na fase 2 |
| Usar o `status` atual como coluna | sem migração, mas mistura quem atende (bot/humano) com a etapa da venda |

Na fase 2, o orçamento vira entidade própria e o card passa a refletir o pedido ativo.

## Dados e API
- `AgendaWhatsAppConversation`: `stage` (texto, padrão `novo`), `stageChangedAt`, `lostReason` (opcional). Conversas antigas ficam em Novo.
- `GET` da lista de conversas devolve esses campos e `lastDirection`.
- `PATCH /whatsapp/inbox/conversations/:conversationId/stage`: mesma autenticação, empresa e permissão de escrita das rotas atuais.
- Arrastar usa o recurso nativo do navegador, sem biblioteca nova.

## Verificação
Testes das regras de movimento e da rota de etapa; teste visual do quadro no ambiente local. Migração aplicada só no banco local.
