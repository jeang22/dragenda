Tinted pill with a status dot — the single way to show state (obra, medição, pagamento, vistoria).

```jsx
<StatusPill tone="success">Em andamento</StatusPill>
<StatusPill tone="warning">Atrasada</StatusPill>
<StatusPill tone="danger">Paralisada</StatusPill>
<StatusPill tone="info">Em análise</StatusPill>
<StatusPill tone="brand">Planejamento</StatusPill>
<StatusPill tone="neutral">Concluída</StatusPill>
```

Canonical DrObras mapping (keep consistent across screens):
- success → Em andamento · Aprovado · Pago · Conforme
- warning → Atrasada · Pendente · A vencer
- danger → Paralisada · Reprovado · Vencido · Não conforme
- info → Em análise · Aguardando informação
- brand → Planejamento · Orçamento
- accent → Destaque / prioridade (rare)
- neutral → Concluída · Arquivada · Rascunho
