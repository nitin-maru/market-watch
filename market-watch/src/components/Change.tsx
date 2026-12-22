/** A signed percentage with ▲/▼, so direction never relies on colour alone. */
export function Change({ pct }: { pct: number }) {
  const up = pct > 0;
  const flat = Math.abs(pct) < 0.005;
  return (
    <span className={`font-mono tabular-nums ${flat ? "text-muted" : up ? "text-up" : "text-down"}`}>
      {!flat && <span aria-hidden>{up ? "▲ " : "▼ "}</span>}
      <span className="sr-only">{flat ? "Unchanged " : up ? "Up " : "Down "}</span>
      {flat ? "0.00" : `${up ? "+" : "−"}${Math.abs(pct).toFixed(2)}`}%
    </span>
  );
}
