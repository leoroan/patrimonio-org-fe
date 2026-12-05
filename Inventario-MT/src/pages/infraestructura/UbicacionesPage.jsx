// Gestión transversal de ubicaciones: filtro por tipo/edificio y especialización contextual.
import { useMemo, useState } from "react";
import {
  useCategoriaBien,
  useDireccion,
  useEdificio,
  useUbicacion,
} from "@/hooks";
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
  const direcciones = useDireccion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const categoriasBien = useCategoriaBien({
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

  const direccionesOptions = useMemo(
    () =>
      direcciones.data.map((d) => {
        const dId = getEntityId(d);
        return {
          value: String(dId),
          label: d.nombre || `Dirección #${dId}`,
          sublabel: d.codigo || `#${dId}`,
        };
      }),
    [direcciones.data],
  );

  const categoriasOptions = useMemo(
    () =>
      categoriasBien.data.map((c) => {
        const cId = getEntityId(c);
        return {
          value: String(cId),
          label: c.nombre || `Categoría #${cId}`,
          sublabel: c.codigo || `#${cId}`,
        };
      }),
    [categoriasBien.data],
  );

  const [showForm, setShowForm] = useState(false);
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
  const [childNombre, setChildNombre] = useState("");
  const [direccionId, setDireccionId] = useState("");
  const [bienForm, setBienForm] = useState({
    numeroPatrimonio: "",
    descripcion: "",
    categoriaBienId: "",
  });

  function aplicarFiltros({ tipo = filtroTipo, edificioId = filtroEdificioId, activas = soloActivas } = {}) {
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
          hasExtraFilters={Boolean(filtroTipo || filtroEdificioId || soloActivas)}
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
          title={`Detalle de ubicación: ${selectedUbicacion.nombre} (${selectedUbicacion.tipo})`}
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
            {can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA)) &&
              selectedUbicacion.tipo === "OFICINA" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!direccionId) {
                      showError(
                        "Campo obligatorio",
                        "Seleccioná una dirección para la oficina.",
                      );
                      return;
                    }
                    try {
                      await ubicaciones.crearOficina(selId, {
                        nombre: childNombre.trim(),
                        direccionId: Number(direccionId) || direccionId,
                      });
                      setChildNombre("");
                      setDireccionId("");
                      await Promise.all([
                        ubicaciones.fetchEstructura(selId),
                        ubicaciones.fetchDependencias(selId),
                      ]);
                      showSuccess("Oficina registrada en esta ubicación");
                    } catch (err) {
                      showError(
                        "Error al crear oficina",
                        extractErrorMessage(err),
                      );
                    }
                  }}
                  className="space-y-2 rounded border border-outline-variant p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      Registrar oficina en esta ubicación
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Vincula una oficina funcional de una dirección dentro de
                      este espacio físico.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <input
                      placeholder="Nombre de la oficina *"
                      value={childNombre}
                      onChange={(e) => setChildNombre(e.target.value)}
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <SearchableSelect
                      value={direccionId}
                      onChange={(val) => setDireccionId(val)}
                      options={direccionesOptions}
                      placeholder="Seleccionar dirección *"
                      emptyMessage="Sin direcciones coincidentes"
                      required
                    />
                    <div>
                      <button
                        type="submit"
                        disabled={ubicaciones.mutating}
                        className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                      >
                        Crear oficina
                      </button>
                    </div>
                  </div>
                </form>
              )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO)) &&
              selectedUbicacion.tipo === "DEPOSITO" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await ubicaciones.crearDeposito(selId, {
                        nombre: childNombre.trim(),
                      });
                      setChildNombre("");
                      await Promise.all([
                        ubicaciones.fetchEstructura(selId),
                        ubicaciones.fetchDependencias(selId),
                      ]);
                      showSuccess("Depósito registrado en esta ubicación");
                    } catch (err) {
                      showError(
                        "Error al crear depósito",
                        extractErrorMessage(err),
                      );
                    }
                  }}
                  className="space-y-2 rounded border border-outline-variant p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      Registrar depósito en esta ubicación
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Habilita un depósito de resguardo o almacenamiento dentro
                      de este espacio físico.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      placeholder="Nombre del depósito *"
                      value={childNombre}
                      onChange={(e) => setChildNombre(e.target.value)}
                      className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <button
                      type="submit"
                      disabled={ubicaciones.mutating}
                      className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      Crear depósito
                    </button>
                  </div>
                </form>
              )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.BIEN)) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!bienForm.categoriaBienId) {
                    showError(
                      "Campo obligatorio",
                      "Seleccioná una categoría para el bien.",
                    );
                    return;
                  }
                  try {
                    await ubicaciones.crearBien(selId, {
                      numeroPatrimonio: bienForm.numeroPatrimonio.trim(),
                      descripcion: bienForm.descripcion.trim(),
                      categoriaBienId:
                        Number(bienForm.categoriaBienId) ||
                        bienForm.categoriaBienId,
                    });
                    setBienForm({
                      numeroPatrimonio: "",
                      descripcion: "",
                      categoriaBienId: "",
                    });
                    await Promise.all([
                      ubicaciones.fetchEstructura(selId),
                      ubicaciones.fetchDependencias(selId),
                    ]);
                    showSuccess("Bien registrado en esta ubicación");
                  } catch (err) {
                    showError(
                      "Error al registrar bien",
                      extractErrorMessage(err),
                    );
                  }
                }}
                className="space-y-2 rounded border border-outline-variant p-3"
              >
                <div>
                  <p className="text-xs font-semibold text-on-surface">
                    Registrar nuevo bien en esta ubicación
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Da de alta un bien patrimonial asignado directamente a este
                    espacio físico.
                  </p>
                </div>
                <div className="grid gap-2">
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
                      className="h-9 w-36 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <input
                      placeholder="Descripción *"
                      value={bienForm.descripcion}
                      onChange={(e) =>
                        setBienForm({ ...bienForm, descripcion: e.target.value })
                      }
                      className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                  </div>
                  <SearchableSelect
                    value={bienForm.categoriaBienId}
                    onChange={(val) =>
                      setBienForm({ ...bienForm, categoriaBienId: val })
                    }
                    options={categoriasOptions}
                    placeholder="Seleccionar categoría de bien *"
                    emptyMessage="Sin categorías coincidentes"
                    required
                  />
                  <div>
                    <button
                      type="submit"
                      disabled={ubicaciones.mutating}
                      className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      Alta de bien
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <ResumenRelacionalCard
              title="Estructura de ubicación"
              data={ubicaciones.estructura}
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
