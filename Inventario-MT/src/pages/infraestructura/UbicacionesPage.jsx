// Gestión transversal de ubicaciones: filtro por tipo/edificio, alta/edición e inspección relacional.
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
import ResumenRelacionalCard from "@/components/base/ResumenRelacionalCard";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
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
  const [editingId, setEditingId] = useState(null);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEdificioId, setFiltroEdificioId] = useState("");
  const [soloActivas, setSoloActivas] = useState(false);
  const [selectedUbicacion, setSelectedUbicacion] = useState(null);

  const [form, setForm] = useState({
    nombre: "",
    tipo: "OFICINA",
    edificioId: "",
    piso: "",
  });

  function aplicarFiltros({
    tipo = filtroTipo,
    edificioId = filtroEdificioId,
    activas = soloActivas,
  } = {}) {
    ubicaciones
      .setFilters({
        tipo: tipo || undefined,
        edificioId: edificioId ? Number(edificioId) || edificioId : undefined,
        activo: activas ? true : undefined,
      })
      .catch(() => {});
  }

  function handleLimpiar() {
    setForm({ nombre: "", tipo: "OFICINA", edificioId: "", piso: "" });
    setEditingId(null);
    setShowForm(false);
  }

  function handleNuevaUbicacion() {
    if (showForm && !editingId) {
      handleLimpiar();
      return;
    }
    setForm({ nombre: "", tipo: "OFICINA", edificioId: "", piso: "" });
    setEditingId(null);
    setShowForm(true);
  }

  function handleEditarUbicacion(row) {
    const uId = getEntityId(row);
    setEditingId(uId);
    setForm({
      nombre: row.nombre ?? "",
      tipo: row.tipo ?? "OFICINA",
      edificioId: String(row.edificioId ?? row.edificio?.id ?? ""),
      piso: row.piso ?? "",
    });
    setShowForm(true);
  }

  async function handleGuardarUbicacion(event) {
    event.preventDefault();
    const payload = {
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      edificioId: Number(form.edificioId) || form.edificioId,
      ...(form.piso.trim() ? { piso: form.piso.trim() } : {}),
    };
    try {
      if (editingId) {
        const updated = await ubicaciones.update(editingId, payload);
        showSuccess("Ubicación actualizada");
        if (
          selectedUbicacion &&
          String(getEntityId(selectedUbicacion)) === String(editingId)
        ) {
          setSelectedUbicacion(updated || { ...selectedUbicacion, ...payload });
          ubicaciones.fetchEstructura(editingId).catch(() => {});
          ubicaciones.fetchDependencias(editingId).catch(() => {});
        }
      } else {
        await ubicaciones.create(payload);
        showSuccess("Ubicación creada");
      }
      handleLimpiar();
    } catch (err) {
      showError(
        editingId
          ? "Error al actualizar ubicación"
          : "Error al crear ubicación",
        extractErrorMessage(err),
      );
    }
  }

  function handleSeleccionar(row) {
    const uId = getEntityId(row);
    setSelectedUbicacion(row);
    ubicaciones.fetchEstructura(uId).catch(() => {});
    ubicaciones.fetchDependencias(uId).catch(() => {});
  }

  const estructuraData = useMemo(() => {
    const raw = ubicaciones.estructura;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const enriched = { ...raw };
    if (!enriched.edificio && enriched.edificioId != null) {
      const ed = edificioMap.get(String(enriched.edificioId));
      if (ed?.nombre) enriched.edificio = ed.nombre;
    }
    return enriched;
  }, [ubicaciones.estructura, edificioMap]);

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
      {ubicaciones.mutating && (
        <LoadingSpinner label="Procesando ubicaciones..." />
      )}

      {showForm &&
        (editingId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.UBICACION))
          : can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION))) && (
          <SectionCard
            title={
              editingId ? `Editar ubicación física` : "Nueva ubicación física"
            }
            focusKey={
              editingId ? `editar-ubicacion-${editingId}` : "nueva-ubicacion"
            }
          >
            <form
              onSubmit={handleGuardarUbicacion}
              className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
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
              {/* <input
                placeholder="Piso"
                value={form.piso}
                onChange={(e) => setForm({ ...form, piso: e.target.value })}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              /> */}
              <div className="flex items-center justify-end gap-2 md:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={ubicaciones.mutating}
                  className="inline-flex h-9 min-w-36 items-center justify-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {ubicaciones.mutating && <ButtonSpinner />}
                  <span>
                    {ubicaciones.mutating
                      ? editingId
                        ? "Guardando..."
                        : "Creando..."
                      : editingId
                        ? "Guardar cambios"
                        : "Crear ubicación"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLimpiar}
                  className="inline-flex h-9 min-w-36 items-center justify-center rounded border border-outline bg-surface px-4 text-xs font-semibold text-on-surface hover:bg-surface-container"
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
        <TableToolbar
          crud={ubicaciones}
          searchFields={["nombre", "piso"]}
          searchPlaceholder="Buscar por nombre o piso..."
          sortOptions={[
            { value: "nombre", label: "Nombre" },
            { value: "tipo", label: "Tipo" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="nombre"
          extraFilters={{
            tipo: filtroTipo || undefined,
            edificioId: filtroEdificioId
              ? Number(filtroEdificioId) || filtroEdificioId
              : undefined,
            activo: soloActivas ? true : undefined,
          }}
          hasExtraFilters={Boolean(
            filtroTipo || filtroEdificioId || soloActivas,
          )}
          onResetExtraFilters={() => {
            setFiltroTipo("");
            setFiltroEdificioId("");
            setSoloActivas(false);
          }}
        >
          <select
            aria-label="Filtrar por tipo de ubicación"
            value={filtroTipo}
            onChange={(e) => {
              const next = e.target.value;
              setFiltroTipo(next);
              aplicarFiltros({ tipo: next });
            }}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Tipo: Todos</option>
            {TIPOS_UBICACION.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <SearchableSelect
            value={filtroEdificioId}
            onChange={(val) => {
              setFiltroEdificioId(val);
              aplicarFiltros({ edificioId: val });
            }}
            options={edificiosOptions}
            placeholder="Filtrar por edificio..."
            emptyMessage="Sin edificios coincidentes"
            className="w-52"
          />
          <button
            type="button"
            onClick={() => {
              const next = !soloActivas;
              setSoloActivas(next);
              aplicarFiltros({ activas: next });
            }}
            className={`h-9 rounded border px-3 text-xs ${
              soloActivas
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Solo activas
          </button>
        </TableToolbar>
        <DataTable
          actionsWidthClass="w-52"
          columns={[
            { key: "nombre", label: "Nombre" },
            { key: "tipo", label: "Tipo" },
            {
              key: "edificio",
              label: "Edificio perteneciente",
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
                !estaEliminado && {
                  label: "Editar",
                  onClick: () => handleEditarUbicacion(r),
                },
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
                      showError(
                        "Error al desactivar",
                        extractErrorMessage(err),
                      );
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
                        showError(
                          "Error al restaurar",
                          extractErrorMessage(err),
                        );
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
                        showError(
                          "Error al eliminar",
                          extractErrorMessage(err),
                        );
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
          title={`Detalle de ubicación: ${selectedUbicacion.nombre} (${selectedUbicacion.tipo})`}
          focusKey={selectedUbicacion.id ?? selectedUbicacion.nombre}
          actions={
            <div className="flex items-center gap-2">
              {can(permiso(ACCIONES.EDITAR, RECURSOS.UBICACION)) && (
                <button
                  type="button"
                  onClick={() => handleEditarUbicacion(selectedUbicacion)}
                  className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-primary px-3 text-xs font-semibold text-primary hover:bg-primary-container"
                >
                  Editar
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedUbicacion(null)}
                className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-outline bg-surface px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Cerrar
              </button>
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            <ResumenRelacionalCard
              title="Estructura de ubicación"
              data={estructuraData}
            />
            <ResumenRelacionalCard
              title="Dependencias de ubicación"
              data={ubicaciones.dependencias}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
