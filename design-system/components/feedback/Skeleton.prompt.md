Shimmer placeholder for loading states — every page loads with skeletons, never with spinners in the content area.

```jsx
<Skeleton width={120} height={12} />
<Skeleton circle height={32} />
<Skeleton lines={3} />
<Skeleton height={180} radius={14} />
```

- Mirror the real layout (KPI cards → 4 skeleton cards with a 26px value bar).
- Respects `prefers-reduced-motion`.
