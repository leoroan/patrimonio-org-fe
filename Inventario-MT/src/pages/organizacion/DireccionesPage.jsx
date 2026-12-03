// Gestión de direcciones: jerarquía recursiva (direccionPadreId) y creación contextual de hijos.
import { useState } from "react";
import { useDireccion, useEmpresa } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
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
import JsonPreview from "@/components/base/JsonPreview";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  codigo: "",
  empresaId: "",
  direccionPadreId: "",
};

export function Component() {
  const { can } = useAuth();
  const direcciones = useDireccion({ autoFetch: true });
  const empresas = useEmpresa({ autoFetch: true });

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const [subNombre, setSubNombre] = useState("");
  const [ofiForm, setOfiForm] = useState({ nombre: "", ubicacionId: "" });
  const [adsForm, setAdsForm] = useState({ empleadoId: "", fechaDesde: "" });
  const [asigForm, setAsigForm] = useState({ bienId: "", fechaDesde: "" });

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      empresaId: String(row.empresaId ?? ""),
      direccionPadreId: String(row.direccionPadreId ?? ""),
    });
    setFormError("");
  }

  function handleSeleccionar(row) {
    const id = getEntityId(row);
    setSelectedRow(row);
    direcciones.fetchEstructura(id).catch(() => {});
    direcciones.fetchDependencias(id).catch(() => {});
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const empresaIdEfectiva =
      form.empresaId ||
      (empresas.data.length === 1 ? String(getEntityId(empresas.data[0])) : "");

    if (!form.nombre.trim()) {
      setFormError("El nombre de la dirección es obligatorio.");
      return;
    }

    if (!empresaIdEfectiva) {
      setFormError("Debe seleccionar una empresa para la dirección.");
      return;
    }

    if (!esJerarquiaValida(editId, form.direccionPadreId)) {
      setFormError("Una dirección no puede referenciarse a sí misma como dirección padre.");
      return;
    }

    const ok = await confirmAction({
      title: editId ? "¿Guardar cambios de la dirección?" : "¿Crear nueva dirección?",
      confirmText: editId ? "Sí, guardar" : "Sí, crear",
    });
    if (!ok) return;

    const payload = {
      nombre: form.nombre.trim(),
      ...(form.codigo.trim() ? { codigo: form.codigo.trim() } : {}),
      empresaId: Number(empresaIdEfectiva) || empresaIdEfectiva,
      direccionPadreId: form.direccionPadreId
        ? Number(form.direccionPadreId) || form.direccionPadreId
        : null,
    };

    try {
      if (editId) {
        await direcciones.update(editId, payload);
        showSuccess("Dirección actualizada");
      } else {
        await direcciones.create(payload);
        showSuccess("Dirección creada");
      }
      setEditId(null);
      setForm(INITIAL_FORM);
    } catch {
      // Error conservado por el hook.
    }
  }

  const selectedId = getEntityId(selectedRow);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Direcciones y jerarquía organizativa"
        description="Unidades organizativas con jerarquía recursiva (direccionPadreId) y alta directa de subdirecciones, oficinas, adscripciones y asignaciones."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => direcciones.fetchAll().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => direcciones.fetchActivas().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo activas
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(direcciones.error)} />
      {direcciones.loading && <LoadingSpinner label="Actualizando direcciones..." />}

      {(editId ? can("editar") : can("crear")) && (
        <SectionCard
          title={editId ? `Editar dirección #${editId}` : "Nueva dirección"}
          subtitle="Valida ausencia de autorreferencia jerárquica"
          focusKey={editId}
        >
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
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
            <span>Código</span>
            <input
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Empresa *</span>
            <select
              value={
                form.empresaId ||
                (empresas.data.length === 1
                  ? String(getEntityId(empresas.data[0]))
                  : "")
              }
              onChange={(e) => setForm({ ...form, empresaId: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              required
            >
              <option value="">Seleccionar...</option>
              {empresas.data.map((emp) => {
                const empId = getEntityId(emp);
                return (
                  <option key={empId} value={empId}>
                    {emp.nombre || emp.razonSocial || `#${empId}`}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>Dirección padre (opcional)</span>
            <select
              value={form.direccionPadreId}
              onChange={(e) =>
                setForm({ ...form, direccionPadreId: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            >
              <option value="">Sin padre (raíz)</option>
              {direcciones.data.map((dir) => {
                const dId = getEntityId(dir);
                return (
                  <option key={dId} value={dId}>
                    {dir.nombre} (#{dId})
                  </option>
                );
              })}
            </select>
          </label>
          <div className="flex gap-2 md:col-span-4">
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {editId ? "Guardar dirección" : "Crear dirección"}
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
      )}

      <SectionCard title="Listado de direcciones">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            { key: "nombre", label: "Nombre" },
            { key: "empresaId", label: "Empresa ID" },
            {
              key: "direccionPadreId",
              label: "Padre ID",
              render: (r) => r.direccionPadreId ?? "Raíz",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={direcciones.data}
          renderActions={(row) => {
            const id = getEntityId(row);
            const estaActivo = row.activo !== false;
            const estaEliminado = Boolean(row.deletedAt || row.eliminado);
            return (
              <>
                <button
                  type="button"
                  onClick={() => handleSeleccionar(row)}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Operar hijos
                </button>
                {can("editar") && (
                  <button
                    type="button"
                    onClick={() => handleEditar(row)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                {can("borrar") && !estaActivo && !estaEliminado && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Activar dirección?",
                        confirmText: "Sí, activar",
                      });
                      if (!ok) return;
                      try {
                        await direcciones.activar(id);
                        showSuccess("Dirección activada");
                      } catch (err) {
                        showError("Error al activar", extractErrorMessage(err));
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Activar
                  </button>
                )}
                {can("borrar") && estaActivo && !estaEliminado && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Desactivar dirección?",
                        confirmText: "Sí, desactivar",
                        icon: "warning",
                        danger: true,
                      });
                      if (!ok) return;
                      try {
                        await direcciones.desactivar(id);
                        showSuccess("Dirección desactivada");
                      } catch (err) {
                        showError("Error al desactivar", extractErrorMessage(err));
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Desactivar
                  </button>
                )}
                {can("borrar") && (estaEliminado ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmRestore("esta dirección");
                      if (!ok) return;
                      try {
                        await direcciones.restaurar(id);
                        showSuccess("Dirección restaurada");
                      } catch (err) {
                        showError("Error al restaurar", extractErrorMessage(err));
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Restaurar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDelete("esta dirección");
                      if (!ok) return;
                      try {
                        await direcciones.remove(id);
                        showSuccess("Dirección eliminada");
                      } catch (err) {
                        showError("Error al eliminar", extractErrorMessage(err));
                      }
                    }}
                    className="rounded border border-error px-2 py-1 text-xs text-error"
                  >
                    Eliminar
                  </button>
                ))}
              </>
            );
          }}
        />
      </SectionCard>

      {selectedRow && (
        <SectionCard
          title={`Panel relacional: ${selectedRow.nombre} (#${selectedId})`}
          subtitle="Subrutas anidadas de Dirección"
          focusKey={selectedId || selectedRow.nombre}
          actions={
            <button
              type="button"
              onClick={() => setSelectedRow(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar panel
            </button>
          }
        >
          {can("crear") && (
            <div className="grid gap-4 md:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!subNombre.trim()) return;
                const ok = await confirmAction({
                  title: "¿Crear subdirección hija?",
                  confirmText: "Sí, crear",
                });
                if (!ok) return;
                try {
                  await direcciones.crearSubdireccion(selectedId, {
                    nombre: subNombre.trim(),
                  });
                  setSubNombre("");
                  await Promise.all([
                    direcciones.fetchEstructura(selectedId),
                    direcciones.fetchAll({}, { silent: true }),
                  ]);
                  showSuccess("Subdirección creada");
                } catch (err) {
                  showError("Error al crear subdirección", extractErrorMessage(err));
                }
              }}
              className="space-y-2 rounded border border-outline-variant p-3"
            >
              <p className="text-xs font-semibold">Crear subdirección hija</p>
              <div className="flex gap-2">
                <input
                  placeholder="Nombre de subdirección"
                  value={subNombre}
                  onChange={(e) => setSubNombre(e.target.value)}
                  className="h-8 flex-1 rounded border border-outline px-2 text-xs"
                  required
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                >
                  Crear
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ofiForm.nombre.trim()) return;
                direcciones
                  .crearOficina(selectedId, {
                    nombre: ofiForm.nombre.trim(),
                    ...(ofiForm.ubicacionId
                      ? { ubicacionId: Number(ofiForm.ubicacionId) || ofiForm.ubicacionId }
                      : {}),
                  })
                  .then(() => setOfiForm({ nombre: "", ubicacionId: "" }))
                  .catch(() => {});
              }}
              className="space-y-2 rounded border border-outline-variant p-3"
            >
              <p className="text-xs font-semibold">Crear oficina dependiente</p>
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="Nombre de oficina"
                  value={ofiForm.nombre}
                  onChange={(e) => setOfiForm({ ...ofiForm, nombre: e.target.value })}
                  className="h-8 rounded border border-outline px-2 text-xs"
                  required
                />
                <input
                  placeholder="Ubicación ID"
                  value={ofiForm.ubicacionId}
                  onChange={(e) =>
                    setOfiForm({ ...ofiForm, ubicacionId: e.target.value })
                  }
                  className="h-8 w-28 rounded border border-outline px-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                >
                  Crear
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!adsForm.empleadoId) return;
                direcciones
                  .crearAdscripcion(selectedId, {
                    empleadoId: Number(adsForm.empleadoId) || adsForm.empleadoId,
                    ...(adsForm.fechaDesde ? { fechaDesde: adsForm.fechaDesde } : {}),
                  })
                  .then(() => setAdsForm({ empleadoId: "", fechaDesde: "" }))
                  .catch(() => {});
              }}
              className="space-y-2 rounded border border-outline-variant p-3"
            >
              <p className="text-xs font-semibold">Adscribir empleado a dirección</p>
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="Empleado ID"
                  value={adsForm.empleadoId}
                  onChange={(e) =>
                    setAdsForm({ ...adsForm, empleadoId: e.target.value })
                  }
                  className="h-8 w-28 rounded border border-outline px-2 text-xs"
                  required
                />
                <input
                  type="date"
                  value={adsForm.fechaDesde}
                  onChange={(e) =>
                    setAdsForm({ ...adsForm, fechaDesde: e.target.value })
                  }
                  className="h-8 rounded border border-outline px-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                >
                  Adscribir
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!asigForm.bienId) return;
                direcciones
                  .crearAsignacion(selectedId, {
                    bienId: Number(asigForm.bienId) || asigForm.bienId,
                    ...(asigForm.fechaDesde ? { fechaDesde: asigForm.fechaDesde } : {}),
                  })
                  .then(() => setAsigForm({ bienId: "", fechaDesde: "" }))
                  .catch(() => {});
              }}
              className="space-y-2 rounded border border-outline-variant p-3"
            >
              <p className="text-xs font-semibold">Asignar bien a dirección</p>
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="Bien ID"
                  value={asigForm.bienId}
                  onChange={(e) =>
                    setAsigForm({ ...asigForm, bienId: e.target.value })
                  }
                  className="h-8 w-28 rounded border border-outline px-2 text-xs"
                  required
                />
                <input
                  type="date"
                  value={asigForm.fechaDesde}
                  onChange={(e) =>
                    setAsigForm({ ...asigForm, fechaDesde: e.target.value })
                  }
                  className="h-8 rounded border border-outline px-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                >
                  Asignar
                </button>
              </div>
            </form>
          </div>
          )}

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <JsonPreview label="Estructura de dirección" data={direcciones.estructura} />
            <JsonPreview
              label="Dependencias de dirección"
              data={direcciones.dependencias}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
