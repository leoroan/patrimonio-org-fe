// Gestión de órdenes de compra: alta, edición, cierre y anulación con control de estado VIGENTE.
import { useMemo, useState } from "react";
import { useEmpresa, useOrdenCompra, useProveedor } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  ESTADO_ORDEN_COMPRA,
  ESTADO_ORDEN_COMPRA_BADGE_CLASSES,
  ESTADO_ORDEN_COMPRA_LABELS,
} from "@/domain";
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
import { Link } from "react-router";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  empresaId: "",
  proveedorId: "",
  numero: "",
  fecha: "",
  expediente: "",
  descripcion: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const ordenes = useOrdenCompra({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const empresas = useEmpresa({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const proveedores = useProveedor({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");

  const empresasOptions = useMemo(
    () =>
      empresas.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: emp.nombre || emp.razonSocial || `#${eId}`,
        };
      }),
    [empresas.data],
  );

  const proveedoresOptions = useMemo(
    () =>
      proveedores.data.map((prov) => {
        const pId = getEntityId(prov);
        return {
          value: String(pId),
          label: prov.razonSocial || prov.nombreFantasia || `#${pId}`,
        };
      }),
    [proveedores.data],
  );

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevaOrden() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      empresaId: String(row.empresaId ?? ""),
      proveedorId: String(row.proveedorId ?? ""),
      numero: row.numero ?? "",
      fecha: row.fecha ? String(row.fecha).slice(0, 10) : "",
      expediente: row.expediente ?? "",
      descripcion: row.descripcion ?? "",
      observaciones: row.observaciones ?? "",
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const numero = form.numero.trim();
    if (!numero) {
      setFormError("El número de orden de compra es obligatorio.");
      return;
    }

    const payload = {
      empresaId: Number(form.empresaId) || form.empresaId,
      proveedorId: Number(form.proveedorId) || form.proveedorId,
      numero,
      ...(form.fecha ? { fecha: form.fecha } : {}),
      ...(form.expediente.trim() ? { expediente: form.expediente.trim() } : {}),
      ...(form.descripcion.trim()
        ? { descripcion: form.descripcion.trim() }
        : {}),
      ...(form.observaciones.trim()
        ? { observaciones: form.observaciones.trim() }
        : {}),
    };

    try {
      if (editId) await ordenes.update(editId, payload);
      else await ordenes.create(payload);
      showSuccess(
        editId
          ? "Orden de compra actualizada correctamente"
          : "Orden de compra creada correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar orden de compra", extractErrorMessage(err));
    }
  }

  function handleFiltroEstado(estado) {
    setFiltroEstado(estado);
    ordenes.setFilters({ estado: estado || undefined }).catch(() => {});
  }

  async function handleCerrar(id) {
    const ok = await confirmAction({
      title: "¿Cerrar orden de compra?",
      text: "Una vez cerrada no podrá editarse ni anularse.",
      confirmText: "Sí, cerrar",
      icon: "question",
    });
    if (!ok) return;
    try {
      await ordenes.cerrar(id);
      showSuccess("Orden de compra cerrada correctamente");
    } catch (err) {
      showError("Error al cerrar orden de compra", extractErrorMessage(err));
    }
  }

  async function handleAnular(id) {
    const ok = await confirmAction({
      title: "¿Anular orden de compra?",
      text: "Esta acción marcará la orden como ANULADA y no podrá revertirse.",
      confirmText: "Sí, anular",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await ordenes.anular(id);
      showSuccess("Orden de compra anulada correctamente");
    } catch (err) {
      showError("Error al anular orden de compra", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("esta orden de compra");
    if (!ok) return;
    try {
      await ordenes.remove(id);
      showSuccess("Orden de compra eliminada correctamente");
    } catch (err) {
      showError("Error al eliminar orden de compra", extractErrorMessage(err));
    }
  }

  function getEmpresaNombre(row) {
    if (row.empresa?.nombre || row.empresa?.razonSocial) {
      return row.empresa.nombre || row.empresa.razonSocial;
    }
    const found = empresas.data.find(
      (e) => String(getEntityId(e)) === String(row.empresaId),
    );
    return (
      found?.nombre ||
      found?.razonSocial ||
      (row.empresaId ? `#${row.empresaId}` : "—")
    );
  }

  function getProveedorNombre(row) {
    if (row.proveedor?.razonSocial || row.proveedor?.nombreFantasia) {
      return row.proveedor.razonSocial || row.proveedor.nombreFantasia;
    }
    const found = proveedores.data.find(
      (p) => String(getEntityId(p)) === String(row.proveedorId),
    );
    return (
      found?.razonSocial ||
      found?.nombreFantasia ||
      (row.proveedorId ? `#${row.proveedorId}` : "—")
    );
  }

  function renderEstadoBadge(row) {
    const estado = row.estado || "VIGENTE";
    const classes =
      ESTADO_ORDEN_COMPRA_BADGE_CLASSES[estado] ||
      "border border-outline bg-surface-container text-on-surface-variant";
    const label = ESTADO_ORDEN_COMPRA_LABELS[estado] || estado;
    return (
      <span
        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${classes}`}
      >
        {label}
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Compras"
        title="Órdenes de compra"
        description="Registro de órdenes de compra institucionales y seguimiento de su estado (VIGENTE, CERRADA o ANULADA)."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => handleFiltroEstado("")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroEstado === ""
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            {ESTADO_ORDEN_COMPRA.map((estado) => (
              <button
                key={estado}
                type="button"
                onClick={() => handleFiltroEstado(estado)}
                className={`rounded border px-3 py-1.5 text-xs ${
                  filtroEstado === estado
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                {ESTADO_ORDEN_COMPRA_LABELS[estado]}
              </button>
            ))}
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(ordenes.error)} />
      {ordenes.loading && (
        <LoadingSpinner label="Consultando órdenes de compra..." />
      )}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.ORDEN_COMPRA))
          : can(permiso(ACCIONES.CREAR, RECURSOS.ORDEN_COMPRA))) && (
        <SectionCard
          title={
            editId
              ? `Editar orden de compra #${editId}`
              : "Nueva orden de compra"
          }
          focusKey={editId || "nueva-orden"}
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
            <SearchableSelect
              value={form.empresaId}
              onChange={(val) => setForm({ ...form, empresaId: val })}
              options={empresasOptions}
              placeholder="Empresa *"
              emptyMessage="Sin empresas coincidentes"
              required
            />
            <SearchableSelect
              value={form.proveedorId}
              onChange={(val) =>
                setForm({ ...form, proveedorId: val })
              }
              options={proveedoresOptions}
              placeholder="Proveedor *"
              emptyMessage="Sin proveedores coincidentes"
              required
            />
            <input
              placeholder="Número *"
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
            <input
              placeholder="Expediente"
              value={form.expediente}
              onChange={(e) => setForm({ ...form, expediente: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-3"
            />
            <input
              placeholder="Observaciones"
              value={form.observaciones}
              onChange={(e) =>
                setForm({ ...form, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-4"
            />
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={ordenes.mutating || ordenes.loading}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {ordenes.mutating && <ButtonSpinner />}
                <span>
                  {ordenes.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear orden de compra"}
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
        title="Listado de órdenes de compra"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.ORDEN_COMPRA)) ? (
            <button
              type="button"
              onClick={handleNuevaOrden}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nueva orden de compra"}
            </button>
          ) : null
        }
      >
        <DataTable
          columns={[
            { key: "numero", label: "Número" },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => (r.fecha ? formatDateValue(r.fecha) : "—"),
            },
            ...((empresas.data?.length ?? 0) > 1
              ? [{ key: "empresa", label: "Empresa", render: getEmpresaNombre }]
              : []),
            { key: "proveedor", label: "Proveedor", render: getProveedorNombre },
            {
              key: "expediente",
              label: "Expediente",
              render: (r) => r.expediente || "—",
            },
            { key: "estado", label: "Estado", render: renderEstadoBadge },
          ]}
          rows={ordenes.data}
          loading={ordenes.loading}
          actionsWidthClass="w-64"
          renderActions={(r) => {
            const id = getEntityId(r);
            const esVigente = (r.estado || "VIGENTE") === "VIGENTE";
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.ORDEN_COMPRA));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.ORDEN_COMPRA));
            const menuItems = esVigente
              ? [
                  canEdit && { label: "Cerrar", onClick: () => handleCerrar(id) },
                  canEdit && {
                    label: "Anular",
                    danger: true,
                    onClick: () => handleAnular(id),
                  },
                  canDelete && {
                    label: "Eliminar",
                    danger: true,
                    onClick: () => handleEliminar(id),
                  },
                ]
              : [];

            return (
              <>
                <Link
                  to={`/compras/ordenes-compra/${id}`}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Ver detalle
                </Link>
                {esVigente && canEdit && (
                  <button
                    type="button"
                    onClick={() => handleEditar(r)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={ordenes.pagination}
          onPageChange={ordenes.setPage}
          onLimitChange={ordenes.setLimit}
          loading={ordenes.loading}
        />
      </SectionCard>
    </div>
  );
}
