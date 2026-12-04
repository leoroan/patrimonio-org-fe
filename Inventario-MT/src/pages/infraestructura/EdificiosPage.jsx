// Gestión de edificios: inmuebles institucionales vinculados a empresa y acceso a su sede física.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEdificio, useEmpresa } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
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
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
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
  direccion: "",
  localidad: "",
  empresaId: "",
};

export function Component() {
  const { can } = useAuth();
  const edificios = useEdificio({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const empresas = useEmpresa({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

  const empresaMap = useMemo(() => {
    const map = new Map();
    for (const emp of empresas.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empresas.data]);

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

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      direccion: row.direccion ?? row.domicilio ?? "",
      localidad: row.localidad ?? "",
      empresaId: String(row.empresaId ?? ""),
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const payload = {
      nombre: form.nombre.trim(),
      ...(form.codigo.trim() ? { codigo: form.codigo.trim() } : {}),
      ...(form.direccion.trim() ? { direccion: form.direccion.trim() } : {}),
      ...(form.localidad.trim() ? { localidad: form.localidad.trim() } : {}),
      ...(form.empresaId
        ? { empresaId: Number(form.empresaId) || form.empresaId }
        : {}),
    };
    try {
      if (editId) await edificios.update(editId, payload);
      else await edificios.create(payload);
      setEditId(null);
      setForm(INITIAL_FORM);
    } catch {
      // Error gestionado por el hook.
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Infraestructura"
        title="Edificios"
        description="Inmuebles institucionales donde se estructuran ubicaciones físicas, oficinas operativas y depósitos de resguardo."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                edificios.setFilters({ activo: undefined }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                edificios.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() =>
                edificios.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                edificios.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
          </>
        }
      />

      <ErrorMessage message={extractErrorMessage(edificios.error)} />
      {edificios.loading && <LoadingSpinner label="Procesando edificios..." />}

      {(editId
        ? can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO))
        : can(permiso(ACCIONES.CREAR, RECURSOS.EDIFICIO))) && (
        <SectionCard
          title={editId ? `Editar edificio #${editId}` : "Nuevo edificio"}
          focusKey={editId}
        >
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-5">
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
            <span>Domicilio</span>
            <input
              value={form.direccion}
              onChange={(e) => setForm({ ...form, direccion: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Localidad</span>
            <input
              value={form.localidad}
              onChange={(e) => setForm({ ...form, localidad: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <div className="space-y-1 text-xs">
            <span>Empresa *</span>
            <SearchableSelect
              value={form.empresaId}
              onChange={(val) => setForm({ ...form, empresaId: val })}
              options={empresasOptions}
              placeholder="Seleccionar..."
              emptyMessage="Sin empresas coincidentes"
              required
            />
          </div>
          <div className="flex gap-2 md:col-span-5">
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {editId ? "Guardar edificio" : "Crear edificio"}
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

      <SectionCard title="Listado de edificios">
        <DataTable
          columns={[
            { key: "nombre", label: "Nombre" },
            {
              key: "direccion",
              label: "Domicilio",
              render: (r) => r.direccion || r.domicilio || "—",
            },
            ...((empresas.data?.length ?? 0) > 1
              ? [
                  {
                    key: "empresa",
                    label: "Empresa",
                    render: (r) => {
                      const emp =
                        r.empresa || empresaMap.get(String(r.empresaId ?? ""));
                      return (
                        emp?.nombre ||
                        emp?.razonSocial ||
                        (r.empresaId ? `Empresa #${r.empresaId}` : "—")
                      );
                    },
                  },
                ]
              : []),
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={edificios.data}
          renderActions={(row) => {
            const id = getEntityId(row);
            const estaActivo = row.activo !== false;
            const estaEliminado = Boolean(row.deletedAt || row.eliminado);
            return (
              <>
                <Link
                  to={`/infraestructura/edificios/${id}`}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Ubicaciones, oficinas y depósitos
                </Link>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO)) && (
                  <button
                    type="button"
                    onClick={() => handleEditar(row)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO)) && !estaActivo && !estaEliminado && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Activar edificio?",
                      confirmText: "Sí, activar",
                    });
                    if (!ok) return;
                    try {
                      await edificios.activar(id);
                      showSuccess("Edificio activado");
                    } catch (err) {
                      showError("Error al activar", extractErrorMessage(err));
                    }
                  }}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Activar
                </button>
                )}
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO)) && estaActivo && !estaEliminado && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Desactivar edificio?",
                      confirmText: "Sí, desactivar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await edificios.desactivar(id);
                      showSuccess("Edificio desactivado");
                    } catch (err) {
                      showError("Error al desactivar", extractErrorMessage(err));
                    }
                  }}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Desactivar
                </button>
                )}
                {estaEliminado ? (
                  can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmRestore("este edificio");
                        if (!ok) return;
                        try {
                          await edificios.restaurar(id);
                          showSuccess("Edificio restaurado");
                        } catch (err) {
                          showError("Error al restaurar", extractErrorMessage(err));
                        }
                      }}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Restaurar
                    </button>
                  )
                ) : (
                  can(permiso(ACCIONES.BORRAR, RECURSOS.EDIFICIO)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDelete("este edificio");
                        if (!ok) return;
                        try {
                          await edificios.remove(id);
                          showSuccess("Edificio eliminado");
                        } catch (err) {
                          showError("Error al eliminar", extractErrorMessage(err));
                        }
                      }}
                      className="rounded border border-error px-2 py-1 text-xs text-error"
                    >
                      Eliminar
                    </button>
                  )
                )}
              </>
            );
          }}
        />
        <Pagination
          pagination={edificios.pagination}
          onPageChange={edificios.setPage}
          onLimitChange={edificios.setLimit}
          loading={edificios.loading}
        />
      </SectionCard>
    </div>
  );
}
