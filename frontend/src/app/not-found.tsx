import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl text-center">
      <p aria-hidden="true" className="gotica text-[6rem] text-brand">
        CDIV
      </p>
      <p className="rotulo mt-4">Error 404</p>
      <h1 className="titular mt-3 text-[2.6rem]">No encontramos esta página</h1>
      <p className="mt-4 font-serif text-lg text-ink-muted">
        Puede que el enlace esté incompleto o que el curso pertenezca a otra sesión.
      </p>
      <Link
        href="/"
        className="btn btn-tinta mt-8"
      >
        Volver al inicio
      </Link>
    </div>
  );
}
