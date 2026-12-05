Dark notification confirming an action or reporting an error; place inside `ToastRegion`.

```jsx
<ToastRegion>
  <Toast tone="success" title="Medição aprovada" description="R$ 48.320,00 liberados para pagamento." action={{ label: 'Desfazer', onClick: undo }} onClose={dismiss} />
</ToastRegion>
```

- Auto-dismiss after ~5s (success/info); errors (`danger`) stay until closed.
- Title = what happened, past tense ("Obra criada"). Description = the consequence or next step.
- On mobile the region sits above the bottom navigation.
