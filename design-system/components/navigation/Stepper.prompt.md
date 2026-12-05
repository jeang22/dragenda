Wizard progress — a segmented bar with numbered step labels; done steps turn blue with a check, the current one is dark.

```jsx
<Stepper current={1} steps={['Dados gerais', 'Endereço', 'Orçamento', 'Equipe', 'Revisão']} onStepClick={setStep} />
```

- Scrolls horizontally on mobile (each step min 120px).
- Make clear which steps are optional: users assume every step is mandatory. Offer "Salvar e sair" next to "Próximo".
