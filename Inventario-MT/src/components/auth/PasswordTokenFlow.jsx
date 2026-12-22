// Flujo reutilizable para definir o restablecer contraseña mediante token en URL,
// con respaldo para solicitar un nuevo enlace por correo electrónico.
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { extractErrorMessage } from "@/lib/formatters";
import AuthCardLayout from "@/components/auth/AuthCardLayout";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";

const DEFAULT_MIN_PASSWORD_LENGTH = 8;

function resolveApiErrorMessage(error, fallbackMessage) {
  if (error instanceof ApiError && error.status === 429) {
    return "Demasiados intentos. Por seguridad, esperá unos minutos antes de volver a intentarlo.";
  }
  return extractErrorMessage(error) || fallbackMessage;
}

function PasswordTokenFlowContent({
  token,
  tokenModeCopy,
  resendModeCopy,
  onSubmitPassword,
  onResend,
  minLength = DEFAULT_MIN_PASSWORD_LENGTH,
}) {
  const hasToken = Boolean(token);

  const [showResendForm, setShowResendForm] = useState(!hasToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const [email, setEmail] = useState("");
  const [isSubmittingResend, setIsSubmittingResend] = useState(false);
  const [resendError, setResendError] = useState("");
  const [resendSuccess, setResendSuccess] = useState("");

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordError("");

    if (!password) {
      setPasswordError("Ingresá tu nueva contraseña.");
      return;
    }
    if (password.length < minLength) {
      setPasswordError(
        `La contraseña debe tener al menos ${minLength} caracteres.`,
      );
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    setIsSubmittingPassword(true);
    try {
      const response = await onSubmitPassword({ token, password });
      const apiMessage =
        typeof response?.message === "string" && response.message.trim()
          ? response.message.trim()
          : "";
      setPasswordSuccess(apiMessage || tokenModeCopy.successMessage);
    } catch (error) {
      setPasswordError(
        resolveApiErrorMessage(
          error,
          "No se pudo guardar la contraseña. Revisá el enlace e intentá nuevamente.",
        ),
      );
    } finally {
      setIsSubmittingPassword(false);
    }
  }

  async function handleResendSubmit(event) {
    event.preventDefault();
    setResendError("");
    setResendSuccess("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setResendError("Ingresá tu correo electrónico.");
      return;
    }

    setIsSubmittingResend(true);
    try {
      const response = await onResend({ email: trimmedEmail });
      const apiMessage =
        typeof response?.message === "string" && response.message.trim()
          ? response.message.trim()
          : "";
      setResendSuccess(apiMessage || resendModeCopy.successMessage);
      setEmail("");
    } catch (error) {
      setResendError(
        resolveApiErrorMessage(
          error,
          "No se pudo enviar la solicitud. Intentá nuevamente en unos minutos.",
        ),
      );
    } finally {
      setIsSubmittingResend(false);
    }
  }

  if (passwordSuccess) {
    return (
      <AuthCardLayout
        icon="bi-check-circle"
        iconVariant="success"
        title={tokenModeCopy.successTitle}
        subtitle="Operación completada correctamente."
      >
        <div
          role="status"
          className="rounded-lg border border-success/30 bg-success-container p-4 text-sm text-on-success-container"
        >
          {passwordSuccess}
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

  if (showResendForm) {
    return (
      <AuthCardLayout
        icon={resendModeCopy.icon || "bi-envelope"}
        iconVariant={!hasToken && resendModeCopy.missingTokenNotice ? "warning" : "primary"}
        title={resendModeCopy.title}
        subtitle={resendModeCopy.subtitle}
        footer={
          <div className="flex flex-col items-center gap-2">
            {hasToken && (
              <button
                type="button"
                onClick={() => {
                  setShowResendForm(false);
                  setResendError("");
                  setResendSuccess("");
                }}
                className="font-medium text-primary hover:underline"
              >
                Volver al formulario con token
              </button>
            )}
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              <i className="bi bi-arrow-left text-xs" aria-hidden="true" />
              <span>Volver a iniciar sesión</span>
            </Link>
          </div>
        }
      >
        {!hasToken && resendModeCopy.missingTokenNotice && (
          <div
            role="status"
            className="rounded-lg border border-warning/30 bg-warning-container p-3.5 text-xs text-on-warning-container"
          >
            {resendModeCopy.missingTokenNotice}
          </div>
        )}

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
                disabled={isSubmittingResend}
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
            disabled={isSubmittingResend}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmittingResend ? (
              <>
                <ButtonSpinner className="text-sm" />
                <span>{resendModeCopy.submittingLabel}</span>
              </>
            ) : (
              <>
                <span>{resendModeCopy.submitLabel}</span>
                <i className="bi bi-send text-sm" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      icon={tokenModeCopy.icon || "bi-key"}
      iconVariant="primary"
      title={tokenModeCopy.title}
      subtitle={tokenModeCopy.subtitle}
      footer={
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowResendForm(true);
              setPasswordError("");
            }}
            className="font-medium text-primary hover:underline"
          >
            {tokenModeCopy.requestNewLinkLabel}
          </button>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-medium text-on-surface-variant hover:text-on-surface hover:underline"
          >
            <i className="bi bi-arrow-left text-xs" aria-hidden="true" />
            <span>Volver a iniciar sesión</span>
          </Link>
        </div>
      }
    >
      <ErrorMessage message={passwordError} />

      <form onSubmit={handlePasswordSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-on-surface">
            Nueva contraseña
          </span>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
              <i className="bi bi-lock text-sm" aria-hidden="true" />
            </span>
            <input
              autoComplete="new-password"
              className="h-10 w-full rounded-lg border border-outline bg-surface pl-9 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-60"
              disabled={isSubmittingPassword}
              minLength={minLength}
              name="password"
              placeholder="Mínimo 8 caracteres"
              required
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError("");
              }}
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

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-on-surface">
            Confirmá tu contraseña
          </span>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
              <i className="bi bi-lock text-sm" aria-hidden="true" />
            </span>
            <input
              autoComplete="new-password"
              className="h-10 w-full rounded-lg border border-outline bg-surface pl-9 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-60"
              disabled={isSubmittingPassword}
              minLength={minLength}
              name="confirmPassword"
              placeholder="Repetí tu nueva contraseña"
              required
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (passwordError) setPasswordError("");
              }}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Ocultar confirmación de contraseña"
                  : "Mostrar confirmación de contraseña"
              }
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-on-surface-variant hover:text-on-surface"
            >
              <i
                className={`bi ${showConfirmPassword ? "bi-eye-slash" : "bi-eye"} text-sm`}
                aria-hidden="true"
              />
            </button>
          </div>
        </label>

        <button
          type="submit"
          disabled={isSubmittingPassword}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmittingPassword ? (
            <>
              <ButtonSpinner className="text-sm" />
              <span>{tokenModeCopy.submittingLabel}</span>
            </>
          ) : (
            <>
              <span>{tokenModeCopy.submitLabel}</span>
              <i className="bi bi-check-lg text-sm" aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </AuthCardLayout>
  );
}

export default function PasswordTokenFlow(props) {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  return (
    <PasswordTokenFlowContent
      key={token || "no-token"}
      token={token}
      {...props}
    />
  );
}
