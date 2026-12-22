// Vista pública para recuperación y restablecimiento de contraseña (?token=...).
import { usuarioService } from "@/services/usuarioService";
import PasswordTokenFlow from "@/components/auth/PasswordTokenFlow";

const TOKEN_MODE_COPY = {
  icon: "bi-key",
  title: "Restablecer contraseña",
  subtitle: "Ingresá tu nueva contraseña para recuperar el acceso a tu cuenta.",
  submitLabel: "Guardar nueva contraseña",
  submittingLabel: "Guardando...",
  successTitle: "Contraseña actualizada",
  successMessage:
    "Tu contraseña se restableció correctamente. Ya podés iniciar sesión con tus nuevas credenciales.",
  requestNewLinkLabel: "¿El enlace venció? Solicitá uno nuevo",
};

const RESEND_MODE_COPY = {
  icon: "bi-envelope",
  title: "Recuperar contraseña",
  subtitle:
    "Ingresá tu correo electrónico y te enviaremos un enlace para restablecer tu contraseña.",
  submitLabel: "Enviar enlace de recuperación",
  submittingLabel: "Enviando...",
  successMessage:
    "Si el correo está registrado y verificado, te enviamos un enlace para restablecer tu contraseña. Revisá tu bandeja de entrada.",
};

export function Component() {
  return (
    <PasswordTokenFlow
      tokenModeCopy={TOKEN_MODE_COPY}
      resendModeCopy={RESEND_MODE_COPY}
      onSubmitPassword={({ token, password }) =>
        usuarioService.cambiarContrasenia({ token, password })
      }
      onResend={({ email }) => usuarioService.recuperarContrasenia({ email })}
    />
  );
}
