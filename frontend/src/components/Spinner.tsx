/** Spinner sobre un <progress> indeterminado: accesible sin ARIA extra. */
export function Spinner({ label, className = "" }: { label: string; className?: string }) {
  return <progress className={`loading-spinner ${className}`} aria-label={label} />;
}
