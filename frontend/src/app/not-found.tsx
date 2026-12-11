import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl text-center">
      <p className="text-sm font-medium tracking-wide text-accent uppercase">Error 404</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold">No encontramos esta página</h1>
      <p className="mt-3 text-ink-muted">
        Puede que el enlace esté incompleto o que el curso pertenezca a otra sesión.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-lg border border-transparent bg-brand px-5 py-2.5 font-semibold text-brand-ink hover:bg-brand-hover"
      >
        Volver al inicio
      </Link>
    </div>
  );
}
