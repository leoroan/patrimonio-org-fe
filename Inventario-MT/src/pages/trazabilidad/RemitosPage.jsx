// Gestión de comprobantes de remito: creación en estado PENDIENTE, filtro pendientes y acceso a su detalle.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEmpleado, useOrdenCompra, useRemito } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import RowActionMenu from "@/components/base/RowActionMenu";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  generarNumeroRemitoSugerido,
  ModalComprobantePdf,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import { confirmDelete, showSuccess, showError } from "../../utils/alerts";

const INITIAL_FORM = {
  numero: "",
  fecha: "",
  empleadoEmisorId: "",
  empleadoReceptorId: "",
  ordenCompraId: "",
  remitoProveedor: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const remitos = useRemito({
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
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [pdfRemitoTarget, setPdfRemitoTarget] = useState(null);

  const empleadoMap = useMemo(() => {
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

  function formatEmpleado(emp, fallbackId) {
    if (emp) {
      const full = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
      return full || `Empleado #${getEntityId(emp)}`;
    }
    return fallbackId ? `Empleado #${fallbackId}` : "—";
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
    setForm({
      ...INITIAL_FORM,
      numero: generarNumeroRemitoSugerido("TRA"),
    });
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      numero: row.numero ?? "",
      fecha: row.fecha ? String(row.fecha).slice(0, 10) : "",
      empleadoEmisorId: String(row.empleadoEmisorId ?? ""),
      empleadoReceptorId: String(row.empleadoReceptorId ?? ""),
      ordenCompraId: String(row.ordenCompraId ?? row.ordenCompra?.id ?? ""),
      remitoProveedor: row.remitoProveedor ?? "",
      observaciones: row.observaciones ?? "",
    });
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const payload = {
      numero: form.numero.trim(),
      ...(form.fecha ? { fecha: form.fecha } : {}),
      ...(form.empleadoEmisorId
        ? {
            empleadoEmisorId:
              Number(form.empleadoEmisorId) || form.empleadoEmisorId,
          }
        : {}),
      ...(form.empleadoReceptorId
        ? {
            empleadoReceptorId:
              Number(form.empleadoReceptorId) || form.empleadoReceptorId,
          }
        : {}),
      ordenCompraId: form.ordenCompraId ? Number(form.ordenCompraId) : null,
      remitoProveedor: form.remitoProveedor.trim() || null,
      ...(form.observaciones.trim()
        ? { observaciones: form.observaciones.trim() }
        : {}),
    };

    try {
      if (editId) {
        await remitos.update(editId, payload);
        showSuccess("Remito actualizado correctamente");
      } else {
        await remitos.create(payload);
        showSuccess("Remito pendiente creado correctamente");
      }
      handleLimpiar();
    } catch (err) {
      showError(
        editId ? "Error al actualizar remito" : "Error al crear remito",
        extractErrorMessage(err),
      );
    }
  }

  async function handleEliminar(rId) {
    const ok = await confirmDelete("este remito pendiente");
    if (!ok) return;
    try {
      await remitos.remove(rId);
      showSuccess("Remito eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar remito", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Trazabilidad documental"
        title="Remitos patrimoniales"
        description="Comprobantes formales que respaldan entregas, devoluciones, traslados, altas o bajas de bienes patrimoniales."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            {can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) && (
              <button
                type="button"
                onClick={() => setEntregaModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />
                <span>Nueva entrega con comprobante</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => remitos.setFilters({ estado: undefined })}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => remitos.setFilters({ estado: "PENDIENTE" })}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo pendientes
            </button>
          </>
        }
      />

      <ErrorMessage message={extractErrorMessage(remitos.error)} />
      {remitos.mutating && <LoadingSpinner label="Procesando remitos..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.REMITO))) && (
        <SectionCard
          title={
            editId
              ? `Editar remito #${editId} (PENDIENTE)`
              : "Emitir borrador de remito (PENDIENTE)"
          }
          focusKey={editId || "nuevo-remito"}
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
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
          <input
            placeholder="Número de remito *"
            value={form.numero}
            onChange={(e) => setForm({ ...form, numero: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            required
          />
          <input
            type="date"
            value={form.fecha}
            onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <SearchableSelect
            value={form.empleadoEmisorId}
            onChange={(val) =>
              setForm({ ...form, empleadoEmisorId: val })
            }
            options={empleadosOptions}
            placeholder="Empleado emisor"
            emptyMessage="Sin empleados coincidentes"
          />
          <SearchableSelect
            value={form.empleadoReceptorId}
            onChange={(val) =>
              setForm({ ...form, empleadoReceptorId: val })
            }
            options={empleadosOptions}
            placeholder="Empleado receptor"
            emptyMessage="Sin empleados coincidentes"
          />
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
              disabled={remitos.mutating || remitos.loading}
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
        title="Listado de remitos"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) && (
              <button
                type="button"
                onClick={() => setEntregaModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
              >
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                <span>Nueva entrega con comprobante</span>
              </button>
            )}
            {can(permiso(ACCIONES.CREAR, RECURSOS.REMITO)) && (
              <button
                type="button"
                onClick={handleNuevoRemito}
                className="rounded border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                {showForm && !editId
                  ? "Cerrar borrador manual"
                  : "Remito manual / traslado"}
              </button>
            )}
          </div>
        }
      >
        <DataTable
          columns={[
            {
              key: "numero",
              label: "Número",
              render: (r) => (
                <span className="font-medium tabular-nums">
                  {r.numero || `#${getEntityId(r)}`}
                </span>
              ),
            },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateValue(r.fecha ?? r.createdAt),
            },
            {
              key: "estado",
              label: "Estado",
              render: (r) => {
                const est = r.estado || "PENDIENTE";
                const cls =
                  est === "CONFIRMADO"
                    ? "border-success/30 bg-success-container text-on-success-container"
                    : est === "ANULADO"
                      ? "border-error/30 bg-error-container text-on-error-container"
                      : "border-warning/30 bg-warning-container text-on-warning-container";
                return (
                  <span
                    className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${cls}`}
                  >
                    {est}
                  </span>
                );
              },
            },
            {
              key: "emisor",
              label: "Emisor",
              render: (r) => {
                const emisor =
                  r.empleadoEmisor ||
                  empleadoMap.get(String(r.empleadoEmisorId ?? ""));
                return formatEmpleado(emisor, r.empleadoEmisorId);
              },
            },
            {
              key: "receptor",
              label: "Receptor",
              render: (r) => {
                const receptor =
                  r.empleadoReceptor ||
                  empleadoMap.get(String(r.empleadoReceptorId ?? ""));
                return formatEmpleado(receptor, r.empleadoReceptorId);
              },
            },
          ]}
          rows={remitos.data}
          loading={remitos.loading}
          actionsWidthClass="w-80"
          renderActions={(r) => {
            const rId = getEntityId(r);
            const esPendiente = (r.estado || "PENDIENTE") === "PENDIENTE";
            return (
              <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setPdfRemitoTarget(r)}
                  className="inline-flex items-center gap-1 rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                >
                  <i className="bi bi-printer" aria-hidden="true" />
                  <span>Imprimir / PDF</span>
                </button>
                <Link
                  to={`/trazabilidad/remitos/${rId}`}
                  className="rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:bg-surface-container"
                >
                  Ver detalle
                </Link>
                {esPendiente && can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO)) && (
                  <button
                    type="button"
                    onClick={() => handleEditar(r)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                <RowActionMenu
                  items={[
                    esPendiente &&
                      can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO)) && {
                        label: "Eliminar",
                        danger: true,
                        onClick: () => handleEliminar(rId),
                      },
                  ]}
                />
              </div>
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

      <ModalEntregaPatrimonial
        open={entregaModalOpen}
        onClose={() => setEntregaModalOpen(false)}
        onSuccess={() => {
          remitos.refreshList();
        }}
      />

      <ModalComprobantePdf
        open={Boolean(pdfRemitoTarget)}
        onClose={() => setPdfRemitoTarget(null)}
        remito={pdfRemitoTarget}
        remitoId={pdfRemitoTarget ? getEntityId(pdfRemitoTarget) : null}
        tituloModal={
          pdfRemitoTarget?.numero
            ? `Comprobante ${pdfRemitoTarget.numero}`
            : "Comprobante de remito patrimonial"
        }
        catalogos={{
          empleados: empleadoMap,
        }}
      />
    </div>
  );
}

