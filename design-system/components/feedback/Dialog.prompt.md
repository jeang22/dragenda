Modal for short focused tasks (send a report, confirm a destructive action); turns into a bottom sheet on mobile.

```jsx
<Dialog open={open} onClose={close} title="Enviar relatório"
  footer={<><Button variant="neutral" onClick={close}>Cancelar</Button><Button variant="dark" icon="send">Enviar</Button></>}>
  <Select label="Destinatários" options={['Cliente e fiscal da obra', 'Somente equipe interna']} />
  <Input label="Assunto" placeholder="Ex.: Relatório semanal — Semana 32" />
  <Textarea label="Mensagem" placeholder="Escreva sua mensagem…" />
</Dialog>
```

- Radius 24, blurred dark overlay, round grey close button top-right.
- Footer: secondary left (`neutral` "Cancelar"), confirm right (`dark`, or `destructive` for deletes).
- Longer workflows belong in a `Drawer` or a full page.
