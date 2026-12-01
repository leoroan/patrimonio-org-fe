// Pantalla pública de login: el action procesa credenciales sin recargar la página.
import { Form, redirect, useActionData, useNavigation } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { authService } from "@/services/authService";
import ErrorMessage from "@/components/ErrorMessage";

// Solo admite destinos relativos al origen actual para impedir redirecciones externas.
function isInternalRedirect(value, origin) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return false;
  }
  try {
    return new URL(value, origin).origin === origin;
  } catch {
    return false;
  }
}

// Si ya existe una sesión comprobada, evita mostrar el formulario de ingreso.
export async function loader() {
  let session;
  try {
    session = await authService.getSession();
  } catch (error) {
    // El formulario sigue disponible cuando el backend cae; el action informará si no puede autenticar.
    if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
      return null;
    }
    throw error;
  }
  if (session) throw redirect("/perfil");
  return null;
}

// Valida el destino y credenciales, y deja los errores de API disponibles para el formulario.
export async function action({ request }) {
  const formData = await request.formData();
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const url = new URL(request.url);
  const redirectTo = url.searchParams.get("redirectTo");

  if (!username || !password) {
    return { error: "Ingresá tu usuario y contraseña." };
  }

  try {
    await authService.login({ username, password });
    const destination = isInternalRedirect(redirectTo, url.origin)
      ? redirectTo
      : "/perfil";
    return redirect(destination);
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "No se pudo iniciar sesión. Revisá la conexión e intentá nuevamente.";
    return { error: message };
  }
}

// Muestra errores del action y bloquea el botón mientras se envían las credenciales.
export function Component() {
  const actionData = useActionData();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <section className="mx-auto w-full max-w-md space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-on-surface">Ingresar</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Usá las credenciales de tu cuenta para continuar.
        </p>
      </div>
      <ErrorMessage message={actionData?.error} />
      <Form method="post" className="space-y-4">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-on-surface">Usuario</span>
          <input
            autoComplete="username"
            className="h-10 w-full rounded border border-outline bg-surface px-3 text-sm focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
            name="username"
            required
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-on-surface">Contraseña</span>
          <input
            autoComplete="current-password"
            className="h-10 w-full rounded border border-outline bg-surface px-3 text-sm focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
            name="password"
            required
            type="password"
          />
        </label>
        <button
          className="h-10 rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-60 hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Ingresando..." : "Ingresar"}
        </button>
      </Form>
    </section>
  );
}
