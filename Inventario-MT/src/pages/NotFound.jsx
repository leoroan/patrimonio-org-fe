import { isRouteErrorResponse, useRouteError, Link } from "react-router";

export default function NotFound() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : 500;

  return (
    <div className="p-8 text-center">
      <h1 className="text-4xl font-bold">{status}</h1>
      <p className="mt-2">Algo salió mal o la página no existe.</p>
      <Link to="/" className="mt-4 inline-block text-brand underline">
        Volver al inicio
      </Link>
    </div>
  );
}
