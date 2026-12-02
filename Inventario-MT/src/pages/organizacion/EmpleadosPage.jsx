// Nómina de empleados: jerarquía superiorId, estado activo y acceso al legajo relacional.
import { useState } from "react";
import { Link } from "react-router";
import { useEmpleado } from "@/hooks";
import { esJerarquiaValida } from "@/domain";
import {
  extractErrorMessage,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";

const INITIAL_FORM = {
  nombre: "",
  apellido: "",
  legajo: "",
  documento: "",
  email: "",
  superiorId: "",
};

export function Component() {
  const empleados = useEmpleado({ autoFetch: true });
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      apellido: row.apellido ?? "",
      legajo: row.legajo ?? "",
      documento: row.documento ?? row.dni ?? "",
      email: row.email ?? "",
      superiorId: String(row.superiorId ?? ""),
    });
    setFormError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!esJerarquiaValida(editId, form.superiorId)) {
      setFormError(
        "Un empleado no puede asignarse a sí mismo como superior directo.",
      );
      return;
    }

    const payload = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      ...(form.legajo.trim() ? { legajo: form.legajo.trim() } : {}),
      ...(form.documento.trim() ? { documento: form.documento.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      superiorId: form.superiorId
        ? Number(form.superiorId) || form.superiorId
        : null,
    };

    try {
      if (editId) await empleados.update(editId, payload);
      else await empleados.create(payload);
      setEditId(null);
      setForm(INITIAL_FORM);
    } catch {
      // Error gestionado por el hook.
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Empleados"
        description="Gestión del personal, línea de supervisión jerárquica (superiorId) y acceso al legajo de adscripciones, responsabilidades y bienes."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => empleados.fetchAll().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => empleados.fetchActivos().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo activos
            </button>
          </>
        }
      />

      <ErrorMessage
        message={formError || extractErrorMessage(empleados.error)}
      />
      {empleados.loading && <LoadingSpinner label="Procesando empleados..." />}

      <SectionCard
        title={editId ? `Editar empleado #${editId}` : "Nuevo empleado"}
        subtitle="Valida no autorreferencia en superiorId"
      >
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span>Nombre *</span>
            <input
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Apellido *</span>
            <input
              value={form.apellido}
              onChange={(e) => setForm({ ...form, apellido: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Legajo</span>
            <input
              value={form.legajo}
              onChange={(e) => setForm({ ...form, legajo: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Documento</span>
            <input
              value={form.documento}
              onChange={(e) => setForm({ ...form, documento: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Correo electrónico</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Superior jerárquico</span>
            <select
              value={form.superiorId}
              onChange={(e) => setForm({ ...form, superiorId: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            >
              <option value="">Sin superior asignado</option>
              {empleados.data.map((emp) => {
                const eId = getEntityId(emp);
                return (
                  <option key={eId} value={eId}>
                    {emp.apellido}, {emp.nombre} (#{eId})
                  </option>
                );
              })}
            </select>
          </label>
          <div className="flex gap-2 md:col-span-3">
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {editId ? "Guardar cambios" : "Registrar empleado"}
            </button>
            {editId && (
              <button
                type="button"
                onClick={() => {
                  setEditId(null);
                  setForm(INITIAL_FORM);
                }}
                className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </SectionCard>

      <SectionCard title="Listado de empleados">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            {
              key: "nombreCompleto",
              label: "Apellido y nombre",
              render: (r) =>
                [r.apellido, r.nombre].filter(Boolean).join(", ") || "—",
            },
            { key: "legajo", label: "Legajo", render: (r) => r.legajo || "—" },
            {
              key: "superiorId",
              label: "Superior ID",
              render: (r) => r.superiorId ?? "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={empleados.data}
          renderActions={(row) => {
            const id = getEntityId(row);
            return (
              <>
                <Link
                  to={`/organizacion/empleados/${id}`}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Legajo integral
                </Link>
                <button
                  type="button"
                  onClick={() => handleEditar(row)}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => empleados.activar(id).catch(() => {})}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Activar
                </button>
                <button
                  type="button"
                  onClick={() => empleados.desactivar(id).catch(() => {})}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Desactivar
                </button>
                <button
                  type="button"
                  onClick={() => empleados.restaurar(id).catch(() => {})}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={() => empleados.remove(id).catch(() => {})}
                  className="rounded border border-error px-2 py-1 text-xs text-error"
                >
                  Eliminar
                </button>
              </>
            );
          }}
        />
      </SectionCard>
    </div>
  );
}
