// Vista pública para verificar correo electrónico mediante token (?token=...)
// con opción para reenviar el correo de verificación si el enlace venció o falta.
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { extractErrorMessage } from "@/lib/formatters";
import { usuarioService } from "@/services/usuarioService";
import AuthCardLayout from "@/components/auth/AuthCardLayout";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";

function resolveApiErrorMessage(error, fallbackMessage) {
  if (error instanceof ApiError && error.status === 429) {
    return "Demasiados intentos. Por seguridad, esperá unos minutos antes de volver a intentarlo.";
  }
  return extractErrorMessage(error) || fallbackMessage;
}

function VerificacionEmailContent({ token }) {
  const [status, setStatus] = useState(() => (token ? "loading" : "missing"));
  const [successMessage, setSuccessMessage] = useState("");
  const [verifyError, setVerifyError] = useState("");

  const [email, setEmail] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [resendError, setResendError] = useState("");
  const [resendSuccess, setResendSuccess] = useState("");

  // Evita envíos duplicados en React StrictMode para el mismo token.
  const attemptedTokenRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    if (token && attemptedTokenRef.current !== token) {
      attemptedTokenRef.current = token;
      usuarioService
        .verificarEmail({ token })
        .then((response) => {
          if (!mountedRef.current) return;
          const apiMessage =
            typeof response?.message === "string" && response.message.trim()
              ? response.message.trim()
              : "";
          setSuccessMessage(
            apiMessage ||
              "Tu correo electrónico fue verificado correctamente. Ya podés iniciar sesión.",
          );
          setStatus("success");
        })
        .catch((error) => {
          if (!mountedRef.current) return;
          setVerifyError(
            resolveApiErrorMessage(
              error,
              "El enlace de verificación no es válido o ya expiró.",
            ),
          );
          setStatus("error");
        });
    }

    return () => {
      mountedRef.current = false;
    };
  }, [token]);

  async function handleResendSubmit(event) {
    event.preventDefault();
    setResendError("");
    setResendSuccess("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setResendError("Ingresá tu correo electrónico.");
      return;
    }

    setIsResending(true);
    try {
      const response = await usuarioService.reenviarVerificacion({
        email: trimmedEmail,
      });
      const apiMessage =
        typeof response?.message === "string" && response.message.trim()
          ? response.message.trim()
          : "";
      setResendSuccess(
        apiMessage ||
          "Si el correo corresponde a una cuenta pendiente de verificación, te enviamos un nuevo enlace. Revisá tu bandeja de entrada.",
      );
      setEmail("");
    } catch (error) {
      setResendError(
        resolveApiErrorMessage(
          error,
          "No se pudo reenviar el correo de verificación. Intentá nuevamente más tarde.",
        ),
      );
    } finally {
      setIsResending(false);
    }
  }

  if (status === "loading") {
    return (
      <AuthCardLayout
        icon="bi-envelope-check"
        iconVariant="primary"
        title="Verificando tu correo"
        subtitle="Aguardá un momento mientras validamos tu enlace."
      >
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-3 py-4 text-center"
        >
          <ButtonSpinner className="text-2xl text-primary" />
          <p className="text-sm text-on-surface-variant">
            Confirmando tu dirección de correo electrónico...
          </p>
        </div>
      </AuthCardLayout>
    );
  }

  if (status === "success") {
    return (
      <AuthCardLayout
        icon="bi-check-circle"
        iconVariant="success"
        title="Correo verificado"
        subtitle="Tu cuenta quedó lista para ingresar al sistema."
      >
        <div
          role="status"
          className="rounded-lg border border-success/30 bg-success-container p-4 text-sm text-on-success-container"
        >
          {successMessage}
        </div>

        <Link
          to="/login"
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <span>Ir a iniciar sesión</span>
          <i className="bi bi-box-arrow-in-right text-sm" aria-hidden="true" />
        </Link>
      </AuthCardLayout>
    );
  }

  const isMissing = status === "missing";

  return (
    <AuthCardLayout
      icon="bi-envelope-exclamation"
      iconVariant={isMissing ? "warning" : "error"}
      title={
        isMissing
          ? "Enlace de verificación incompleto"
          : "No pudimos verificar tu correo"
      }
      subtitle="Podés solicitar un nuevo correo de verificación ingresando tu dirección."
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
        >
          <i className="bi bi-arrow-left text-xs" aria-hidden="true" />
          <span>Volver a iniciar sesión</span>
        </Link>
      }
    >
      <ErrorMessage
        message={
          isMissing
            ? "No encontramos el token de verificación en el enlace. Revisá el correo o solicitá uno nuevo."
            : verifyError
        }
      />

      <ErrorMessage message={resendError} />

      {resendSuccess && (
        <div
          role="status"
          className="rounded-lg border border-success/30 bg-success-container p-4 text-sm text-on-success-container"
        >
          {resendSuccess}
        </div>
      )}

      <form onSubmit={handleResendSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-on-surface">
            Correo electrónico
          </span>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
              <i className="bi bi-envelope text-sm" aria-hidden="true" />
            </span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={isResending}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (resendError) setResendError("");
              }}
              placeholder="nombre@organismo.gob.ar"
              className="h-10 w-full rounded-lg border border-outline bg-surface pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-60"
            />
          </div>
        </label>

        <button
          type="submit"
          disabled={isResending}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isResending ? (
            <>
              <ButtonSpinner className="text-sm" />
              <span>Enviando...</span>
            </>
          ) : (
            <>
              <span>Reenviar verificación</span>
              <i className="bi bi-send text-sm" aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </AuthCardLayout>
  );
}

export function Component() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  return <VerificacionEmailContent key={token || "missing"} token={token} />;
}
