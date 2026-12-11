import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl pt-6">
      <p className="meta">Error 404</p>
      <h1 className="heading mt-2 text-[2.4rem]">No encontramos esta página</h1>
      <p className="mt-4 text-lg text-ink-muted">
        Puede que el enlace esté incompleto o que el curso pertenezca a otra sesión.
      </p>
      <Link href="/" className="btn btn-primary mt-8">
        Volver al inicio
      </Link>
    </div>
  );
}
