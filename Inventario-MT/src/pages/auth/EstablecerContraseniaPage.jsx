// Vista pública para definir la contraseña inicial de una cuenta nueva (?token=...).
import { usuarioService } from "@/services/usuarioService";
import PasswordTokenFlow from "@/components/auth/PasswordTokenFlow";

const TOKEN_MODE_COPY = {
  icon: "bi-shield-check",
  title: "Establecer contraseña",
  subtitle: "Definí tu contraseña inicial para activar tu acceso al sistema.",
  submitLabel: "Establecer contraseña",
  submittingLabel: "Guardando...",
  successTitle: "Contraseña establecida",
  successMessage:
    "Tu contraseña inicial se configuró correctamente. Ya podés iniciar sesión.",
  requestNewLinkLabel: "¿El enlace venció? Reenviá el enlace inicial",
};

const RESEND_MODE_COPY = {
  icon: "bi-envelope",
  title: "Reenviar enlace inicial",
  subtitle:
    "Ingresá tu correo electrónico para recibir un nuevo enlace y definir tu contraseña inicial.",
  missingTokenNotice:
    "El enlace para establecer tu contraseña inicial falta o está incompleto. Ingresá tu correo para solicitar uno nuevo.",
  submitLabel: "Reenviar enlace inicial",
  submittingLabel: "Enviando...",
  successMessage:
    "Si el correo corresponde a una cuenta pendiente de configuración inicial, te enviamos un nuevo enlace. Revisá tu bandeja de entrada.",
};

export function Component() {
  return (
    <PasswordTokenFlow
      tokenModeCopy={TOKEN_MODE_COPY}
      resendModeCopy={RESEND_MODE_COPY}
      onSubmitPassword={({ token, password }) =>
        usuarioService.establecerContraseniaInicial({ token, password })
      }
      onResend={({ email }) =>
        usuarioService.reenviarEnlaceContraseniaInicial({ email })
      }
    />
  );
}
