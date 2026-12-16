// Gestión de remitos de insumos: creación en estado PENDIENTE, filtros por estado, confirmación y anulación.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import Swal from "sweetalert2";
import { useEmpleado, useOrdenCompra, useRemitoInsumo } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { ESTADOS_REMITO } from "@/domain";
import {
  extractErrorMessage,
  formatDateTimeValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import RowActionMenu from "@/components/base/RowActionMenu";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
import {
  formatAuthenticatedOperatorLabel,
  getAuthenticatedEmpleadoId,
} from "@/pages/explorer/insumos/insumosEasyUtils";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  numero: "",
  fecha: "",
  empleadoEmisorId: "",
  empleadoReceptorId: "",
  ordenCompraId: "",
  remitoProveedor: "",
  observaciones: "",
};

const ESTADO_BADGE_CLASSES = Object.freeze({
  PENDIENTE:
    "border border-secondary/30 bg-secondary/10 text-secondary",
  CONFIRMADO:
    "border border-primary/30 bg-primary-container text-primary",
  ANULADO: "border border-error/30 bg-error/10 text-error",
});

function formatEmpleadoNombre(emp, fallbackId) {
  if (emp) {
    const nombre = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    return nombre || `#${getEntityId(emp)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

async function promptMotivoAnulacion() {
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

export function Component() {
  const { can, user } = useAuth();
  const authEmpleadoId = useMemo(
    () => getAuthenticatedEmpleadoId(user),
    [user],
  );
  const remitos = useRemitoInsumo({
    autoFetch: true,
    initialParams: { page: 1, limit: 10, order: "createdAt", direction: "DESC" },
  });
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [showForm, setShowForm] = useState(false);

  // Carga bajo demanda: solo se usa en el selector del formulario.
  const ordenesCompra = useOrdenCompra({
    autoFetch: showForm,
    initialParams: { noPagination: true },
  });
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

  const empleadosById = useMemo(() => {
    const map = new Map();
    for (const emp of empleados.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleados.data]);

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: `#${eId}`,
        };
      }),
    [empleados.data],
  );

  const ordenesCompraOptions = useMemo(
    () =>
      ordenesCompra.data.map((oc) => {
        const ocId = getEntityId(oc);
        return {
          value: String(ocId),
          label: oc.numero || `#${ocId}`,
          sublabel: [oc.proveedor?.razonSocial, oc.estado]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ordenesCompra.data],
  );

  function recargarLista(estado = filtroEstado) {
    return remitos
      .setFilters(
        { estado: estado === "TODOS" ? undefined : estado },
        { force: true },
      )
      .catch(() => {});
  }

  function handleFiltroEstado(estado) {
    setFiltroEstado(estado);
    remitos
      .setFilters({ estado: estado === "TODOS" ? undefined : estado })
      .catch(() => {});
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setShowForm(false);
  }

  function handleNuevoRemito() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm({ ...INITIAL_FORM, empleadoEmisorId: authEmpleadoId });
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      numero: row.numero ?? "",
      fecha: row.fecha ? String(row.fecha).slice(0, 10) : "",
      empleadoEmisorId: String(
        row.empleadoEmisorId ?? row.empleadoEmisor?.id ?? "",
      ),
      empleadoReceptorId: String(
        row.empleadoReceptorId ?? row.empleadoReceptor?.id ?? "",
      ),
      ordenCompraId: String(row.ordenCompraId ?? row.ordenCompra?.id ?? ""),
      remitoProveedor: row.remitoProveedor ?? "",
      observaciones: row.observaciones ?? "",
    });
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const resolvedEmisorId = editId ? form.empleadoEmisorId : authEmpleadoId;
    if (!resolvedEmisorId) {
      showError(
        "No es posible emitir el remito",
        "Tu usuario no tiene un empleado vinculado; no es posible emitir remitos.",
      );
      return;
    }

    const payload = {
      numero: form.numero.trim(),
      ...(form.fecha ? { fecha: form.fecha } : {}),
      empleadoEmisorId: Number(resolvedEmisorId) || resolvedEmisorId,
      empleadoReceptorId:
        Number(form.empleadoReceptorId) || form.empleadoReceptorId,
      ordenCompraId: form.ordenCompraId ? Number(form.ordenCompraId) : null,
      remitoProveedor: form.remitoProveedor.trim() || null,
      observaciones: form.observaciones.trim() || null,
    };

    try {
      if (editId) {
        await remitos.update(editId, payload);
        showSuccess("Remito de insumos actualizado correctamente");
      } else {
        await remitos.create(payload);
        showSuccess("Remito de insumos pendiente creado correctamente");
      }
      handleLimpiar();
      await recargarLista();
    } catch (err) {
      showError(
        editId
          ? "Error al actualizar remito de insumos"
          : "Error al crear remito de insumos",
        extractErrorMessage(err),
      );
    }
  }

  async function handleConfirmar(rId) {
    const ok = await confirmAction({
      title: "¿Confirmar remito de insumos?",
      text: "Esta acción impactará el stock y asentará los movimientos de insumos. No podrá revertirse.",
      confirmText: "Sí, confirmar",
    });
    if (!ok) return;
    try {
      await remitos.confirmar(rId);
      showSuccess("Remito de insumos confirmado correctamente");
      await recargarLista();
    } catch (err) {
      showError("Error al confirmar remito", extractErrorMessage(err));
    }
  }

  async function handleAnular(rId) {
    const motivoAnulacion = await promptMotivoAnulacion();
    if (!motivoAnulacion) return;
    try {
      await remitos.anular(rId, { motivoAnulacion });
      showSuccess("Remito de insumos anulado correctamente");
      await recargarLista();
    } catch (err) {
      showError("Error al anular remito", extractErrorMessage(err));
    }
  }

  async function handleEliminar(rId) {
    const ok = await confirmDelete("este remito de insumos pendiente");
    if (!ok) return;
    try {
      await remitos.remove(rId);
      showSuccess("Remito de insumos eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar remito", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title="Remitos de insumos"
        description="Comprobantes de ingreso, entrega, traslado, devolución y baja de insumos. Todo remito nace en estado PENDIENTE."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => handleFiltroEstado("TODOS")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroEstado === "TODOS"
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            {ESTADOS_REMITO.map((est) => (
              <button
                key={est}
                type="button"
                onClick={() => handleFiltroEstado(est)}
                className={`rounded border px-3 py-1.5 text-xs ${
                  filtroEstado === est
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                {est}
              </button>
            ))}
          </>
        }
      />

      <ErrorMessage message={extractErrorMessage(remitos.error)} />
      {remitos.loading && (
        <LoadingSpinner label="Consultando remitos de insumos..." />
      )}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_INSUMO))) && (
        <SectionCard
          title={
            editId
              ? `Editar remito de insumos #${editId} (PENDIENTE)`
              : "Emitir borrador de remito de insumos (PENDIENTE)"
          }
          focusKey={editId || "nuevo-remito-insumo"}
          actions={
            <button
              type="button"
              onClick={handleLimpiar}
              className="rounded border border-outline bg-surface px-2 py-1 text-xs"
            >
              Cerrar
            </button>
          }
        >
          <div
            role="note"
            className="mb-3 flex items-start gap-2 rounded border border-outline-variant bg-surface-container-low/70 px-3 py-2 text-[11px] text-on-surface-variant"
          >
            <i
              className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              <strong className="text-on-surface">
                Trazabilidad del remito:
              </strong>{" "}
              todo remito registra dos responsables internos para la cadena de
              custodia —{" "}
              <strong className="text-on-surface">Emisor</strong> (siempre es el
              usuario autenticado que emite el comprobante) y{" "}
              <strong className="text-on-surface">Receptor</strong> (quién
              recibe físicamente y da conformidad; en ingresos por compra, quien
              recibe en depósito).
            </p>
          </div>
          {!editId && !authEmpleadoId && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded border border-warning/40 bg-warning-container px-3 py-2 text-xs text-on-warning-container"
            >
              <i
                className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Tu usuario no tiene un empleado vinculado; no es posible emitir
                remitos.
              </span>
            </div>
          )}
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-on-surface-variant">
                Número de remito *
              </label>
              <input
                placeholder="Número de remito *"
                value={form.numero}
                onChange={(e) => setForm({ ...form, numero: e.target.value })}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-on-surface-variant">
                Fecha
              </label>
              <input
                type="date"
                value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <span>
                  {editId ? "Emisor (original)" : "Emisor (usuario logueado)"}
                </span>
                <span
                  title="El emisor es siempre el usuario autenticado que emite el comprobante y no puede modificarse."
                  className="cursor-help text-on-surface-variant"
                  aria-label="Información sobre Emisor y Receptor"
                >
                  <i className="bi bi-info-circle" aria-hidden="true" />
                </span>
              </span>
              <div className="flex h-9 items-center gap-1.5 rounded border border-outline-variant bg-surface-container-low px-2.5 text-xs text-on-surface">
                <i
                  className="bi bi-person-lock shrink-0 text-on-surface-variant"
                  aria-hidden="true"
                />
                <span className="truncate font-medium">
                  {editId
                    ? formatEmpleadoNombre(
                        empleadosById.get(String(form.empleadoEmisorId ?? "")),
                        form.empleadoEmisorId,
                      )
                    : formatAuthenticatedOperatorLabel(
                        user,
                        empleadosById,
                        authEmpleadoId,
                      )}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <span>Empleado receptor *</span>
                <span
                  title="Quién recibe físicamente el insumo y da conformidad. En ingresos por compra, corresponde a quien recibe en depósito."
                  className="cursor-help text-on-surface-variant"
                  aria-label="Información sobre Emisor y Receptor"
                >
                  <i className="bi bi-info-circle" aria-hidden="true" />
                </span>
              </label>
              <SearchableSelect
                value={form.empleadoReceptorId}
                onChange={(val) =>
                  setForm({ ...form, empleadoReceptorId: val })
                }
                options={empleadosOptions}
                placeholder="Empleado receptor *"
                emptyMessage="Sin empleados coincidentes"
                required
              />
            </div>
            <SearchableSelect
              value={form.ordenCompraId}
              onChange={(val) =>
                setForm({ ...form, ordenCompraId: val })
              }
              options={ordenesCompraOptions}
              placeholder="Orden de compra (opcional)"
              emptyMessage="Sin órdenes de compra coincidentes"
            />
            <input
              placeholder="Remito proveedor (opcional)"
              maxLength={80}
              value={form.remitoProveedor}
              onChange={(e) =>
                setForm({ ...form, remitoProveedor: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Observaciones"
              value={form.observaciones}
              onChange={(e) =>
                setForm({ ...form, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
            />
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={
                  remitos.mutating ||
                  remitos.loading ||
                  (!editId && !authEmpleadoId)
                }
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {remitos.mutating && <ButtonSpinner />}
                <span>
                  {remitos.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear remito pendiente"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLimpiar}
                className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Listado de remitos de insumos"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_INSUMO)) ? (
            <button
              type="button"
              onClick={handleNuevoRemito}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo remito"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={remitos}
          searchFields={["numero", "remitoProveedor", "observaciones"]}
          searchPlaceholder="Buscar por número, remito proveedor u observaciones..."
          sortOptions={[
            { value: "createdAt", label: "Fecha y hora" },
            { value: "fecha", label: "Fecha de remito" },
            { value: "numero", label: "Número" },
            { value: "estado", label: "Estado" },
          ]}
          defaultOrder="createdAt"
          defaultDirection="DESC"
          extraFilters={{
            estado: filtroEstado === "TODOS" ? undefined : filtroEstado,
          }}
          hasExtraFilters={filtroEstado !== "TODOS"}
          onResetExtraFilters={() => setFiltroEstado("TODOS")}
        >
          <select
            aria-label="Filtrar por estado"
            value={filtroEstado}
            onChange={(e) => handleFiltroEstado(e.target.value)}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface"
          >
            <option value="TODOS">Todos los estados</option>
            {ESTADOS_REMITO.map((est) => (
              <option key={est} value={est}>
                {est}
              </option>
            ))}
          </select>
        </TableToolbar>
        <DataTable
          actionsWidthClass="w-40"
          columns={[
            {
              key: "numero",
              label: "Número",
              render: (r) => r.numero || "—",
            },
            {
              key: "fecha",
              label: "Fecha y hora",
              render: (r) => formatDateTimeValue(r.createdAt ?? r.fecha),
            },
            {
              key: "estado",
              label: "Estado",
              render: (r) => {
                const est = r.estado || "PENDIENTE";
                return (
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                      ESTADO_BADGE_CLASSES[est] ??
                      "border border-outline bg-surface-container text-on-surface-variant"
                    }`}
                  >
                    {est}
                  </span>
                );
              },
            },
            {
              key: "partes",
              label: "Emisor / Receptor",
              render: (r) => {
                const emisor =
                  r.empleadoEmisor ??
                  empleadosById.get(String(r.empleadoEmisorId ?? ""));
                const receptor =
                  r.empleadoReceptor ??
                  empleadosById.get(String(r.empleadoReceptorId ?? ""));
                return `${formatEmpleadoNombre(emisor, r.empleadoEmisorId)} -> ${formatEmpleadoNombre(receptor, r.empleadoReceptorId)}`;
              },
            },
            {
              key: "ordenCompra",
              label: "OC / Remito prov.",
              render: (r) => {
                const oc =
                  r.ordenCompra?.numero ||
                  (r.ordenCompraId ? `OC #${r.ordenCompraId}` : null);
                const prov = r.remitoProveedor || null;
                return [oc, prov].filter(Boolean).join(" · ") || "—";
              },
            },
          ]}
          rows={remitos.data}
          loading={remitos.loading}
          renderActions={(r) => {
            const rId = getEntityId(r);
            const esPendiente = (r.estado || "PENDIENTE") === "PENDIENTE";
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO_INSUMO));
            const menuItems = [
              esPendiente &&
                canEdit && {
                  label: "Editar",
                  onClick: () => handleEditar(r),
                },
              esPendiente &&
                canEdit && {
                  label: "Confirmar",
                  onClick: () => handleConfirmar(rId),
                },
              esPendiente &&
                canEdit && {
                  label: "Anular",
                  danger: true,
                  onClick: () => handleAnular(rId),
                },
              esPendiente &&
                canDelete && {
                  label: "Eliminar",
                  danger: true,
                  onClick: () => handleEliminar(rId),
                },
            ];
            return (
              <>
                <Link
                  to={`/insumos/remitos/${rId}`}
                  className="whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                >
                  Ver detalle
                </Link>
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={remitos.pagination}
          onPageChange={remitos.setPage}
          onLimitChange={remitos.setLimit}
          loading={remitos.loading}
        />
      </SectionCard>
    </div>
  );
}
