// Pantalla pública de login: el action procesa credenciales sin recargar la página.
import { useState } from "react";
import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { authService } from "@/services/authService";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";

const REMEMBERED_USERNAME_KEY = "inventario_mt_remembered_username";

function getRememberedUsername() {
  try {
    return window.localStorage.getItem(REMEMBERED_USERNAME_KEY) || "";
  } catch {
    return "";
  }
}

function setRememberedUsername(username) {
  try {
    if (username) {
      window.localStorage.setItem(REMEMBERED_USERNAME_KEY, username);
    } else {
      window.localStorage.removeItem(REMEMBERED_USERNAME_KEY);
    }
  } catch {
    // Ignorar errores de almacenamiento (modo privado o cuota excedida).
  }
}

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
    // El formulario sigue disponible cuando el backend cae o el perfil devuelve 403.
    if (
      error instanceof ApiError &&
      (error.status === 0 || error.status === 403 || error.status >= 500)
    ) {
      return null;
    }
    throw error;
  }
  if (session) throw redirect("/");
  return null;
}

// Valida el destino y credenciales, y deja los errores de API disponibles para el formulario.
export async function action({ request }) {
  const formData = await request.formData();
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const rememberMe = formData.get("rememberMe") === "on";
  const url = new URL(request.url);
  const redirectTo = url.searchParams.get("redirectTo");

  if (!username || !password) {
    return { error: "Ingresá tu usuario y contraseña." };
  }

  try {
    await authService.login({ username, password });
    setRememberedUsername(rememberMe ? username : "");
    const destination = isInternalRedirect(redirectTo, url.origin)
      ? redirectTo
      : "/";
    return redirect(destination);
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      return {
        error:
          "Demasiados intentos de inicio de sesión. Por seguridad, esperá unos minutos antes de volver a intentarlo.",
      };
    }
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

  const [username, setUsername] = useState(() => getRememberedUsername());
  const [rememberMe, setRememberMe] = useState(() =>
    Boolean(getRememberedUsername()),
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center px-4 py-8">
      <div className="w-full overflow-hidden rounded-xl border border-outline-variant bg-surface shadow-sm">
        {/* Encabezado institucional */}
        <div className="border-b border-outline-variant bg-surface-container-low px-6 py-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary">
            <i className="bi bi-shield-lock text-xl" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
            Iniciar sesión
          </h1>
          <p className="mt-1 text-xs text-on-surface-variant">
            Ingresá con tus credenciales para acceder al sistema del inventario.
          </p>
        </div>

        {/* Formulario */}
        <div className="space-y-5 p-6">
          <ErrorMessage message={actionData?.error} />

          <Form method="post" className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-on-surface">
                Usuario
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
                  <i className="bi bi-person text-sm" aria-hidden="true" />
                </span>
                <input
                  autoComplete="username"
                  className="h-10 w-full rounded-lg border border-outline bg-surface pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
                  name="username"
                  placeholder="Tu nombre de usuario"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-on-surface">
                Contraseña
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
                  <i className="bi bi-lock text-sm" aria-hidden="true" />
                </span>
                <input
                  autoComplete="current-password"
                  className="h-10 w-full rounded-lg border border-outline bg-surface pl-9 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
                  name="password"
                  placeholder="••••••••"
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-on-surface-variant hover:text-on-surface"
                >
                  <i
                    className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"} text-sm`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  name="rememberMe"
                  checked={rememberMe}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberMe(checked);
                    if (!checked) {
                      setRememberedUsername("");
                    }
                  }}
                  className="h-4 w-4 rounded border-outline accent-primary"
                />
                <span className="text-xs text-on-surface-variant">
                  Recordar mi nombre de usuario
                </span>
              </label>

              <Link
                to="/restaurar-password"
                className="text-xs font-medium text-primary hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            <button
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <ButtonSpinner className="text-sm" />
                  <span>Ingresando...</span>
                </>
              ) : (
                <>
                  <span>Ingresar</span>
                  <i
                    className="bi bi-box-arrow-in-right text-sm"
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </Form>
        </div>
      </div>
    </section>
  );
}
