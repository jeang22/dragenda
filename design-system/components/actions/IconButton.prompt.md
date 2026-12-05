Round icon-only button for topbar actions, table row actions and dialog close; always pass `label`.

```jsx
<IconButton icon="bell" label="Notificações" dot />
<IconButton icon="pencil" label="Editar" variant="ghost" size="sm" />
<IconButton icon="x" label="Fechar" variant="neutral" />
```

- Variants: secondary (white + hairline, default) · ghost (table actions) · neutral (grey fill, dialog close) · dark · primary.
- Sizes xs 28 · sm 32 · md 40 · lg 48. On touch layouts prefer md+ (≥40px) and keep 44px hit area via padding.
- `dot` adds the red unread indicator.
