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
