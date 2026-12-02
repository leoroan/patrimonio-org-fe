// Gestión de comprobantes de remito: creación en estado PENDIENTE, filtro pendientes y acceso a su detalle.
import { useState } from "react";
import { Link } from "react-router";
import { useEmpleado, useRemito } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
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
import { showSuccess, showError } from "../../utils/alerts";

const INITIAL_FORM = {
  numero: "",
  fecha: "",
  empleadoEmisorId: "",
  empleadoReceptorId: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const remitos = useRemito({ autoFetch: true });
  const empleados = useEmpleado({ autoFetch: true });
  const [form, setForm] = useState(INITIAL_FORM);

  async function handleCrear(event) {
    event.preventDefault();
    try {
      await remitos.create({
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
        ...(form.observaciones.trim()
          ? { observaciones: form.observaciones.trim() }
          : {}),
      });
      showSuccess("Remito pendiente creado correctamente");
      setForm(INITIAL_FORM);
    } catch (err) {
      showError("Error al crear remito", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Trazabilidad documental"
        title="Remitos patrimoniales"
        description="Comprobantes formales que respaldan entregas, traslados, devoluciones, altas o bajas. Todo remito nace en estado PENDIENTE."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => remitos.fetchAll().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => remitos.fetchPendientes().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo pendientes
            </button>
          </>
        }
      />

      <ErrorMessage message={extractErrorMessage(remitos.error)} />
      {remitos.loading && <LoadingSpinner label="Consultando remitos..." />}

      {can("crear") && (
        <SectionCard title="Emitir borrador de remito (PENDIENTE)">
        <form onSubmit={handleCrear} className="grid gap-3 md:grid-cols-5">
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
          <select
            value={form.empleadoEmisorId}
            onChange={(e) =>
              setForm({ ...form, empleadoEmisorId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Empleado emisor</option>
            {empleados.data.map((emp) => {
              const eId = getEntityId(emp);
              return (
                <option key={eId} value={eId}>
                  {emp.apellido}, {emp.nombre} (#{eId})
                </option>
              );
            })}
          </select>
          <select
            value={form.empleadoReceptorId}
            onChange={(e) =>
              setForm({ ...form, empleadoReceptorId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Empleado receptor</option>
            {empleados.data.map((emp) => {
              const eId = getEntityId(emp);
              return (
                <option key={eId} value={eId}>
                  {emp.apellido}, {emp.nombre} (#{eId})
                </option>
              );
            })}
          </select>
          <input
            placeholder="Observaciones"
            value={form.observaciones}
            onChange={(e) =>
              setForm({ ...form, observaciones: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <div className="md:col-span-5">
            <button
              type="submit"
              disabled={remitos.mutating || remitos.loading}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Crear remito pendiente
            </button>
          </div>
        </form>
      </SectionCard>
      )}

      <SectionCard title="Listado de remitos">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            {
              key: "numero",
              label: "Número",
              render: (r) => r.numero || "—",
            },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateValue(r.fecha ?? r.createdAt),
            },
            {
              key: "estado",
              label: "Estado",
              render: (r) => r.estado || "PENDIENTE",
            },
            {
              key: "partes",
              label: "Emisor / Receptor",
              render: (r) =>
                `${r.empleadoEmisorId ?? "—"} -> ${r.empleadoReceptorId ?? "—"}`,
            },
          ]}
          rows={remitos.data}
          renderActions={(r) => {
            const rId = getEntityId(r);
            return (
              <Link
                to={`/trazabilidad/remitos/${rId}`}
                className="rounded border border-primary px-2 py-1 text-xs text-primary"
              >
                Renglones y confirmación
              </Link>
            );
          }}
        />
      </SectionCard>
    </div>
  );
}

