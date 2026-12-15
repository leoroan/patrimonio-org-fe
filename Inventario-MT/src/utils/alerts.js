import Swal from "sweetalert2";

const baseSwal = Swal.mixin({
  buttonsStyling: false,
  reverseButtons: true,
  focusCancel: true,
  customClass: {
    popup: "swal-institutional-popup",
    title: "swal-institutional-title",
    htmlContainer: "swal-institutional-html",
    actions: "swal-institutional-actions",
    confirmButton: "swal-institutional-confirm",
    cancelButton: "swal-institutional-cancel",
    denyButton: "swal-institutional-deny",
  },
});

const toastSwal = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 2800,
  timerProgressBar: true,
  customClass: {
    popup: "swal-institutional-toast",
    title: "swal-institutional-toast-title",
  },
});

export async function confirmAction({
  title = "¿Confirmar acción?",
  text = "",
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  icon = "question",
  danger = false,
} = {}) {
  const result = await baseSwal.fire({
    title,
    text,
    icon,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    customClass: {
      popup: "swal-institutional-popup",
      title: "swal-institutional-title",
      htmlContainer: "swal-institutional-html",
      actions: "swal-institutional-actions",
      confirmButton: danger
        ? "swal-institutional-confirm-danger"
        : "swal-institutional-confirm",
      cancelButton: "swal-institutional-cancel",
    },
  });

  return result.isConfirmed;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function confirmBajaDefinitiva({
  bienLabel = "",
  numeroPatrimonio = "",
  mtEquipo = "",
  descripcion = "",
  motivo = "",
} = {}) {
  const idParts = [];
  if (mtEquipo) idParts.push(`MT: ${escapeHtml(mtEquipo)}`);
  if (numeroPatrimonio) idParts.push(`Pat.: ${escapeHtml(numeroPatrimonio)}`);

  const primaryTitle = descripcion
    ? escapeHtml(descripcion)
    : bienLabel
      ? escapeHtml(bienLabel)
      : "Bien patrimonial";

  const motivoText = String(motivo ?? "").trim();

  const html = `
    <div style="text-align: left; font-size: 0.8125rem; line-height: 1.45;">
      <div style="padding: 0.75rem; border-radius: 6px; border: 1px solid rgba(186, 26, 26, 0.35); background: rgba(186, 26, 26, 0.08); color: var(--color-error); margin-bottom: 0.75rem;">
        <p style="margin: 0 0 0.35rem 0; font-weight: 700;">
          La baja patrimonial es DEFINITIVA e IRREVERSIBLE.
        </p>
        <p style="margin: 0;">
          El bien pasará permanentemente al estado <strong>BAJA</strong> y <strong>no podrá</strong> volver a <strong>DISPONIBLE</strong>, editarse, asignarse, repararse, autorizarse para uso ni vincularse a componentes o líneas móviles.
        </p>
      </div>

      <div style="padding: 0.65rem 0.75rem; border-radius: 6px; border: 1px solid var(--color-outline-variant, var(--color-outline)); background: var(--color-surface-container-low, transparent); margin-bottom: 0.75rem;">
        <div style="font-weight: 600; color: var(--color-on-surface); margin-bottom: 0.2rem;">
          ${primaryTitle}
        </div>
        ${
          idParts.length > 0
            ? `<div style="font-size: 0.75rem; color: var(--color-on-surface-variant); margin-bottom: 0.35rem;">${idParts.join(" · ")}</div>`
            : ""
        }
        <div style="font-size: 0.75rem; color: var(--color-on-surface-variant);">
          <strong>Motivo:</strong> ${motivoText ? escapeHtml(motivoText) : "<em>Sin motivo especificado</em>"}
        </div>
      </div>

      <p style="margin: 0; font-size: 0.8125rem; color: var(--color-on-surface);">
        Para continuar, escribí la palabra <strong>BAJA</strong> en el campo inferior:
      </p>
    </div>
  `;

  const result = await baseSwal.fire({
    title: "Confirmar baja patrimonial definitiva",
    html,
    icon: "warning",
    input: "text",
    inputPlaceholder: "Escribí BAJA para confirmar",
    inputAttributes: {
      autocapitalize: "characters",
      autocomplete: "off",
      spellcheck: "false",
      "aria-label": "Escribí BAJA para confirmar la baja definitiva",
    },
    showCancelButton: true,
    focusCancel: false,
    confirmButtonText: "Confirmar baja definitiva",
    cancelButtonText: "Cancelar",
    customClass: {
      popup: "swal-institutional-popup",
      title: "swal-institutional-title",
      htmlContainer: "swal-institutional-html",
      actions: "swal-institutional-actions",
      confirmButton: "swal-institutional-confirm-danger",
      cancelButton: "swal-institutional-cancel",
      input: "swal-institutional-input",
      validationMessage: "swal-institutional-validation",
    },
    preConfirm: (value) => {
      if (String(value ?? "").trim().toUpperCase() !== "BAJA") {
        Swal.showValidationMessage(
          'Debés escribir exactamente "BAJA" para confirmar esta acción irreversible.',
        );
        return false;
      }
      return true;
    },
  });

  return Boolean(result.isConfirmed);
}

export function confirmDelete(entityLabel = "este registro") {
  return confirmAction({
    title: "¿Eliminar registro?",
    text: `Se dará de baja ${entityLabel}.`,
    confirmText: "Sí, eliminar",
    cancelText: "Cancelar",
    icon: "warning",
    danger: true,
  });
}

export function confirmRestore(entityLabel = "este registro") {
  return confirmAction({
    title: "¿Restaurar registro?",
    text: `Se volverá a habilitar ${entityLabel}.`,
    confirmText: "Sí, restaurar",
    cancelText: "Cancelar",
    icon: "question",
    danger: false,
  });
}

export function showSuccess(title = "Operación exitosa", text = "") {
  if (!text) {
    return toastSwal.fire({
      icon: "success",
      title,
    });
  }

  return baseSwal.fire({
    icon: "success",
    title,
    text,
    confirmButtonText: "Aceptar",
  });
}

export function showError(title = "Ocurrió un error", text = "") {
  return baseSwal.fire({
    icon: "error",
    title,
    text: text || "No se pudo completar la operación.",
    confirmButtonText: "Aceptar",
  });
}

export function showWarning(title = "Atención", text = "") {
  return baseSwal.fire({
    icon: "warning",
    title,
    text,
    confirmButtonText: "Aceptar",
  });
}
