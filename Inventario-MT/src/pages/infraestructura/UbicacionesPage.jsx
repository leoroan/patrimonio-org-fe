// Gestión transversal de ubicaciones: filtro por tipo/edificio y especialización contextual.
import { useMemo, useState } from "react";
import { useEdificio, useUbicacion } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { TIPOS_UBICACION } from "@/domain";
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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import RowActionMenu from "@/components/base/RowActionMenu";
import Pagination from "@/components/base/Pagination";
import JsonPreview from "@/components/base/JsonPreview";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

export function Component() {
  const { can } = useAuth();
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const edificios = useEdificio({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const edificioMap = useMemo(() => {
    const map = new Map();
    for (const ed of edificios.data) {
      map.set(String(getEntityId(ed)), ed);
    }
    return map;
  }, [edificios.data]);

  const edificiosOptions = useMemo(
    () =>
      edificios.data.map((ed) => {
        const edId = getEntityId(ed);
        return {
          value: String(edId),
          label: ed.nombre || `Edificio #${edId}`,
          sublabel: `#${edId}`,
        };
      }),
    [edificios.data],
  );

  const [showForm, setShowForm] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEdificioId, setFiltroEdificioId] = useState("");
  const [selectedUbicacion, setSelectedUbicacion] = useState(null);

  const [form, setForm] = useState({
    nombre: "",
    tipo: "OFICINA",
    edificioId: "",
    piso: "",
  });
  const [childNombre, setChildNombre] = useState("");
  const [direccionId, setDireccionId] = useState("");
  const [bienForm, setBienForm] = useState({
    numeroPatrimonio: "",
    descripcion: "",
    categoriaBienId: "",
  });

  function handleFiltrar(event) {
    event.preventDefault();
    ubicaciones
      .setFilters({
        tipo: filtroTipo || undefined,
        edificioId: filtroEdificioId || undefined,
        activo: undefined,
      })
      .catch(() => {});
  }

  function handleLimpiar() {
    setForm({ nombre: "", tipo: "OFICINA", edificioId: "", piso: "" });
    setShowForm(false);
  }

  function handleNuevaUbicacion() {
    if (showForm) {
      handleLimpiar();
      return;
    }
    setForm({ nombre: "", tipo: "OFICINA", edificioId: "", piso: "" });
    setShowForm(true);
  }

  async function handleCrearUbicacion(event) {
    event.preventDefault();
    try {
      await ubicaciones.create({
        nombre: form.nombre.trim(),
        tipo: form.tipo,
        edificioId: Number(form.edificioId) || form.edificioId,
        ...(form.piso.trim() ? { piso: form.piso.trim() } : {}),
      });
      handleLimpiar();
    } catch {
      // Error gestionado por el hook.
    }
  }

  function handleSeleccionar(row) {
    const uId = getEntityId(row);
    setSelectedUbicacion(row);
    ubicaciones.fetchEstructura(uId).catch(() => {});
    ubicaciones.fetchDependencias(uId).catch(() => {});
  }

  const selId = getEntityId(selectedUbicacion);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Infraestructura"
        title="Ubicaciones físicas"
        description="Espacios físicos tipificados (EDIFICIO, OFICINA, DEPOSITO) con acciones contextuales según su clasificación."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage message={extractErrorMessage(ubicaciones.error)} />
      {ubicaciones.mutating && <LoadingSpinner label="Procesando ubicaciones..." />}

      <SectionCard title="Filtros de consulta">
        <form onSubmit={handleFiltrar} className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs">
            <span>Tipo</span>
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todos</option>
              {TIPOS_UBICACION.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1 text-xs">
            <span>Edificio</span>
            <SearchableSelect
              value={filtroEdificioId}
              onChange={(val) => setFiltroEdificioId(val)}
              options={edificiosOptions}
              placeholder="Todos"
              emptyMessage="Sin edificios coincidentes"
              className="w-48"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded bg-primary px-3 text-xs font-semibold text-on-primary"
          >
            Aplicar filtro
          </button>
          <button
            type="button"
            onClick={() =>
              ubicaciones.setFilters({ activo: true }).catch(() => {})
            }
            className={`h-9 rounded border px-3 text-xs ${
              ubicaciones.params.activo === true
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Ver solo activas
          </button>
        </form>
      </SectionCard>

      {showForm && can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION)) && (
        <SectionCard
          title="Nueva ubicación física"
          focusKey="nueva-ubicacion"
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
        <form
          onSubmit={handleCrearUbicacion}
          className="grid gap-2 md:grid-cols-5"
        >
          <input
            placeholder="Nombre *"
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            required
          />
          <select
            value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            {TIPOS_UBICACION.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <SearchableSelect
            value={form.edificioId}
            onChange={(val) => setForm({ ...form, edificioId: val })}
            options={edificiosOptions}
            placeholder="Edificio *"
            emptyMessage="Sin edificios coincidentes"
            required
          />
          <input
            placeholder="Piso"
            value={form.piso}
            onChange={(e) => setForm({ ...form, piso: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={ubicaciones.mutating}
              className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {ubicaciones.mutating && <ButtonSpinner />}
              <span>
                {ubicaciones.mutating ? "Creando..." : "Crear ubicación"}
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
        title="Listado de ubicaciones"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION)) ? (
            <button
              type="button"
              onClick={handleNuevaUbicacion}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm ? "Cerrar formulario" : "+ Nueva ubicación"}
            </button>
          ) : null
        }
      >
        <DataTable
          actionsWidthClass="w-52"
          columns={[
            { key: "nombre", label: "Nombre" },
            { key: "tipo", label: "Tipo" },
            {
              key: "edificio",
              label: "Edificio",
              render: (r) => {
                const ed =
                  r.edificio || edificioMap.get(String(r.edificioId ?? ""));
                return (
                  ed?.nombre ||
                  (r.edificioId ? `Edificio #${r.edificioId}` : "—")
                );
              },
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={ubicaciones.data}
          loading={ubicaciones.loading}
          renderActions={(r) => {
            const uId = getEntityId(r);
            const estaActivo = r.activo !== false;
            const estaEliminado = Boolean(r.deletedAt || r.eliminado);
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.UBICACION));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.UBICACION));
            const menuItems = [
              canEdit &&
                !estaActivo &&
                !estaEliminado && {
                  label: "Activar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Activar ubicación?",
                      confirmText: "Sí, activar",
                    });
                    if (!ok) return;
                    try {
                      await ubicaciones.activar(uId);
                      showSuccess("Ubicación activada");
                    } catch (err) {
                      showError("Error al activar", extractErrorMessage(err));
                    }
                  },
                },
              canEdit &&
                estaActivo &&
                !estaEliminado && {
                  label: "Desactivar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Desactivar ubicación?",
                      confirmText: "Sí, desactivar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await ubicaciones.desactivar(uId);
                      showSuccess("Ubicación desactivada");
                    } catch (err) {
                      showError("Error al desactivar", extractErrorMessage(err));
                    }
                  },
                },
              estaEliminado
                ? canEdit && {
                    label: "Restaurar",
                    onClick: async () => {
                      const ok = await confirmRestore("esta ubicación");
                      if (!ok) return;
                      try {
                        await ubicaciones.restaurar(uId);
                        showSuccess("Ubicación restaurada");
                      } catch (err) {
                        showError("Error al restaurar", extractErrorMessage(err));
                      }
                    },
                  }
                : canDelete && {
                    label: "Eliminar",
                    danger: true,
                    onClick: async () => {
                      const ok = await confirmDelete("esta ubicación");
                      if (!ok) return;
                      try {
                        await ubicaciones.remove(uId);
                        showSuccess("Ubicación eliminada");
                      } catch (err) {
                        showError("Error al eliminar", extractErrorMessage(err));
                      }
                    },
                  },
            ];
            return (
              <>
                <button
                  type="button"
                  onClick={() => handleSeleccionar(r)}
                  className="whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Inspeccionar
                </button>
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={ubicaciones.pagination}
          onPageChange={ubicaciones.setPage}
          onLimitChange={ubicaciones.setLimit}
          loading={ubicaciones.loading}
        />
      </SectionCard>

      {selectedUbicacion && (
        <SectionCard
          title={`Operaciones contextuales: ${selectedUbicacion.nombre} (${selectedUbicacion.tipo})`}
          focusKey={selectedUbicacion.id ?? selectedUbicacion.nombre}
          actions={
            <button
              type="button"
              onClick={() => setSelectedUbicacion(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar
            </button>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            {can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA)) && selectedUbicacion.tipo === "OFICINA" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ubicaciones
                    .crearOficina(selId, {
                      nombre: childNombre.trim(),
                      direccionId: Number(direccionId) || direccionId,
                    })
                    .then(() => {
                      setChildNombre("");
                      setDireccionId("");
                    })
                    .catch(() => {});
                }}
                className="space-y-2 rounded border border-outline-variant p-3"
              >
                <p className="text-xs font-semibold">
                  Especializar como Oficina (POST /ubicacion/:id/oficinas)
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    placeholder="Nombre de oficina *"
                    value={childNombre}
                    onChange={(e) => setChildNombre(e.target.value)}
                    className="h-8 rounded border border-outline px-2 text-xs"
                    required
                  />
                  <input
                    placeholder="Dirección ID *"
                    value={direccionId}
                    onChange={(e) => setDireccionId(e.target.value)}
                    className="h-8 w-28 rounded border border-outline px-2 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                  >
                    Crear oficina
                  </button>
                </div>
              </form>
            )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO)) && selectedUbicacion.tipo === "DEPOSITO" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ubicaciones
                    .crearDeposito(selId, { nombre: childNombre.trim() })
                    .then(() => setChildNombre(""))
                    .catch(() => {});
                }}
                className="space-y-2 rounded border border-outline-variant p-3"
              >
                <p className="text-xs font-semibold">
                  Especializar como Depósito (POST /ubicacion/:id/depositos)
                </p>
                <div className="flex gap-2">
                  <input
                    placeholder="Nombre del depósito *"
                    value={childNombre}
                    onChange={(e) => setChildNombre(e.target.value)}
                    className="h-8 flex-1 rounded border border-outline px-2 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                  >
                    Crear depósito
                  </button>
                </div>
              </form>
            )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.BIEN)) && (
              <form
                onSubmit={(e) => {
                e.preventDefault();
                ubicaciones
                  .crearBien(selId, {
                    numeroPatrimonio: bienForm.numeroPatrimonio.trim(),
                    descripcion: bienForm.descripcion.trim(),
                    categoriaBienId:
                      Number(bienForm.categoriaBienId) ||
                      bienForm.categoriaBienId,
                  })
                  .then(() =>
                    setBienForm({
                      numeroPatrimonio: "",
                      descripcion: "",
                      categoriaBienId: "",
                    }),
                  )
                  .catch(() => {});
              }}
              className="space-y-2 rounded border border-outline-variant p-3"
            >
              <p className="text-xs font-semibold">
                Radicar nuevo bien en esta ubicación (POST /ubicacion/:id/bienes)
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="N.º patrimonio *"
                  value={bienForm.numeroPatrimonio}
                  onChange={(e) =>
                    setBienForm({
                      ...bienForm,
                      numeroPatrimonio: e.target.value,
                    })
                  }
                  className="h-8 w-32 rounded border border-outline px-2 text-xs"
                  required
                />
                <input
                  placeholder="Descripción *"
                  value={bienForm.descripcion}
                  onChange={(e) =>
                    setBienForm({ ...bienForm, descripcion: e.target.value })
                  }
                  className="h-8 flex-1 rounded border border-outline px-2 text-xs"
                  required
                />
                <input
                  placeholder="Categoría ID *"
                  value={bienForm.categoriaBienId}
                  onChange={(e) =>
                    setBienForm({
                      ...bienForm,
                      categoriaBienId: e.target.value,
                    })
                  }
                  className="h-8 w-28 rounded border border-outline px-2 text-xs"
                  required
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                >
                  Alta de bien
                </button>
              </div>
            </form>
            )}
          </div>

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <JsonPreview label="Estructura" data={ubicaciones.estructura} />
            <JsonPreview label="Dependencias" data={ubicaciones.dependencias} />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
