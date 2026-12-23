/** Sterne als Grafik; für Screenreader als Text („4 von 5 Sternen“) */
export function Stars({ value, label, size = 16 }: { value: number; label: string; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={n <= Math.round(value) ? "is-on" : undefined}>
          <path d="M12 2.8l2.75 5.9 6.45.75-4.78 4.4 1.27 6.37L12 17.02 6.3 20.22l1.28-6.37L2.8 9.45l6.45-.75z" />
        </svg>
      ))}
    </span>
  );
}
