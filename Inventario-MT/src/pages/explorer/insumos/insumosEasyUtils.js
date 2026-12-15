// Utilidades y formateadores compartidos para las vistas de Insumos en Modo Fácil.
import Swal from "sweetalert2";
import { queryKeys } from "@/lib/queryClient";
import { getEntityId } from "@/lib/formatters";
import { remitoInsumoService } from "@/services/insumos/remitoInsumoService";
import { normalizeCollection } from "@/features/ui-mode";
import { extractCreatedEntityId } from "@/components/insumos/insumoFormUtils";

export const REMITO_ESTADO_BADGE_CLASSES = Object.freeze({
  PENDIENTE: "border border-secondary/30 bg-secondary/10 text-secondary",
  CONFIRMADO: "border border-primary/30 bg-primary-container text-primary",
  ANULADO: "border border-error/30 bg-error/10 text-error",
});

export function getTodayIsoDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

export function formatInsumoNombre(ins, fallbackId) {
  if (ins) {
    return (
      [ins.codigo, ins.nombre].filter(Boolean).join(" — ") ||
      `#${getEntityId(ins)}`
    );
  }
  return fallbackId ? `Insumo #${fallbackId}` : "—";
}

export function formatUbicacionNombre(ub, fallbackId) {
  if (ub) {
    return ub.nombre || ub.descripcion || ub.codigo || `#${getEntityId(ub)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

export function formatEmpleadoNombre(emp, fallbackId) {
  if (emp) {
    const nombre = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    return nombre || emp.legajo || `#${getEntityId(emp)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

export function getAuthenticatedEmpleadoId(user) {
  const id =
    user?.empleadoId ?? user?.empleado_id ?? getEntityId(user?.empleado);
  return id !== "" && id !== null && id !== undefined ? String(id) : "";
}

export function formatAuthenticatedOperatorLabel(user, empleadosById, empleadoId) {
  const emp =
    user?.empleado ||
    (empleadoId ? empleadosById?.get(String(empleadoId)) : null);
  const nombreEmpleado = emp
    ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
    : "";
  if (nombreEmpleado) {
    const legajo = emp?.legajo ? ` · Leg. ${emp.legajo}` : "";
    return `${nombreEmpleado}${legajo}`;
  }
  const fallbackName = user?.nombre || user?.username || "Usuario actual";
  return empleadoId
    ? `${fallbackName} (Empleado #${empleadoId})`
    : `${fallbackName} (sin legajo de empleado vinculado)`;
}

export function invalidateInsumosCaches(queryClient) {
  return Promise.allSettled([
    queryClient.invalidateQueries({ queryKey: queryKeys.all("stockinsumo") }),
    queryClient.invalidateQueries({ queryKey: queryKeys.all("remitoinsumo") }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.all("remitoinsumodetalle"),
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.all("movimientoinsumo"),
    }),
  ]);
}

export async function resolveCreatedRemitoInsumo(createdRaw, numeroUsado) {
  const directId = extractCreatedEntityId(createdRaw);
  if (directId) {
    const entity =
      createdRaw?.payload?.data ??
      createdRaw?.payload ??
      createdRaw?.data ??
      createdRaw;
    return {
      id: directId,
      remito: typeof entity === "object" && entity ? entity : null,
    };
  }

  const targetNumero = String(numeroUsado ?? "").trim().toUpperCase();
  if (!targetNumero) {
    return { id: null, remito: null };
  }

  const raw = await remitoInsumoService
    .getPorEstado("PENDIENTE")
    .catch(() =>
      remitoInsumoService.getAll({ estado: "PENDIENTE", noPagination: true }),
    );
  const items = normalizeCollection(raw).items;
  const match =
    items.find(
      (r) => String(r?.numero ?? "").trim().toUpperCase() === targetNumero,
    ) ?? null;

  return {
    id: match ? getEntityId(match) : null,
    remito: match,
  };
}

export async function promptMotivoAnulacion() {
  const result = await Swal.fire({
    title: "Anular remito de insumos",
    text: "Indicá el motivo de anulación. Esta acción no puede revertirse.",
    input: "textarea",
    inputPlaceholder: "Motivo de anulación *",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, anular",
    cancelButtonText: "Cancelar",
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: true,
    customClass: {
      popup: "swal-institutional-popup",
      title: "swal-institutional-title",
      htmlContainer: "swal-institutional-html",
      actions: "swal-institutional-actions",
      confirmButton: "swal-institutional-confirm-danger",
      cancelButton: "swal-institutional-cancel",
    },
    inputValidator: (value) => {
      if (!value || !value.trim()) {
        return "El motivo de anulación es obligatorio.";
      }
      return undefined;
    },
  });

  return result.isConfirmed ? result.value.trim() : null;
}
