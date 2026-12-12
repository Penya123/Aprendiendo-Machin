/**
 * Símbolo de la marca: un libro abierto con renglones y el separador rojo de sello. Es el mismo
 * dibujo que app/icon.svg, sin fondo y con más detalle. Decorativo: el nombre va escrito al lado.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 36" aria-hidden="true" focusable="false" className={className}>
      <g fill="currentColor">
        <path d="M22.6 8.2C18.4 5.2 12 3.8 2 3.8v25.4c10 0 16.4 1.4 20.6 4.4z" />
        <path d="M25.4 8.2c4.2-3 10.6-4.4 20.6-4.4v25.4c-10 0-16.4 1.4-20.6 4.4z" />
      </g>
      <g fill="none" stroke="var(--cajon)" strokeWidth="1.8" strokeLinecap="round" opacity="0.55">
        <path d="M6.5 11.2c4.8.2 8.6.9 11.8 2.3M6.5 16.7c4.8.2 8.6.9 11.8 2.3M6.5 22.2c3 .1 5.4.4 7.6.9" />
        <path d="M29.7 24.5c3.2-1.4 7-2.1 11.8-2.3" />
      </g>
      <path className="logo-separador" d="M32 1h7.6v17.2l-3.8-3.6-3.8 3.6z" fill="var(--sello)" />
    </svg>
  );
}
