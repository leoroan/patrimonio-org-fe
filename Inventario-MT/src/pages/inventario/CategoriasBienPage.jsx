// Clasificador jerárquico de categorías de bien: distingue categoría general y subcategoría/tipo.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useCategoriaBien, useEmpresa } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esJerarquiaValida } from "@/domain";
import {
  NATURALEZA_CATEGORIA,
  NATURALEZA_CATEGORIA_LABELS,
  NATURALEZA_CATEGORIA_OPTIONS,
} from "@/domain/patrimonioConstants";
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
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmDelete,
  confirmRestore,
  confirmAction,
  showSuccess,
  showError,
} from "../../utils/alerts";

const NATURALEZA_BADGE_CLASSES = {
  PATRIMONIAL: "border border-primary/30 bg-primary-container text-primary",
  CONSUMIBLE: "border border-secondary/30 bg-secondary-container text-secondary",
  MIXTA: "border border-outline bg-surface-container text-on-surface-variant",
};

const NATURALEZA_DESCRIPCIONES = {
  PATRIMONIAL:
    "Bienes inventariables con seguimiento individual (ej. notebooks, escritorios).",
  CONSUMIBLE:
    "Insumos de stock que se consumen con el uso (ej. tóner, resmas).",
  MIXTA:
    "Permite clasificar tanto bienes patrimoniales como consumibles.",
};

const DEPENDENCY_LABELS = {
  bienes: "Bienes asociados",
  subcategorias: "Subcategorías",
  hijos: "Subcategorías",
  modelos: "Modelos asociados",
  insumos: "Insumos asociados",
  total: "Total de dependencias",
  totalDependencias: "Total de dependencias",
  puedeEliminar: "Puede eliminarse",
  puedeDesactivar: "Puede desactivarse",
};

const INITIAL_FORM = {
  nombre: "",
  codigo: "",
  descripcion: "",
  naturaleza: "PATRIMONIAL",
  empresaId: "",
  categoriaPadreId: "",
};

function renderNaturalezaBadge(naturaleza) {
  const nat = naturaleza || "PATRIMONIAL";
  return (
    <span
      title={NATURALEZA_DESCRIPCIONES[nat] || ""}
      className={`inline-flex cursor-help rounded px-2 py-0.5 text-[11px] font-medium ${
        NATURALEZA_BADGE_CLASSES[nat] ||
        "border border-outline bg-surface-container text-on-surface-variant"
      }`}
    >
      {NATURALEZA_CATEGORIA_LABELS[nat] || nat}
    </span>
  );
}

const ENVELOPE_KEYS = new Set([
  "status",
  "success",
  "requester",
  "message",
  "error",
  "errors",
  "meta",
  "code",
  "timestamp",
  "payload",
]);

function unwrapEnvelope(raw) {
  let value = raw;
  for (let i = 0; i < 4 && value && typeof value === "object" && !Array.isArray(value); i += 1) {
    if (Object.prototype.hasOwnProperty.call(value, "payload")) {
      value = value.payload;
    } else if (
      Object.prototype.hasOwnProperty.call(value, "data") &&
      (Object.prototype.hasOwnProperty.call(value, "status") ||
        Object.prototype.hasOwnProperty.call(value, "requester"))
    ) {
      value = value.data;
    } else {
      break;
    }
  }
  return value;
}

function extractSubcategoriasFromEstructura(rawEstructura) {
  const estructura = unwrapEnvelope(rawEstructura);
  if (!estructura) return [];
  if (Array.isArray(estructura)) return estructura;
  if (Array.isArray(estructura.subcategorias)) return estructura.subcategorias;
  if (Array.isArray(estructura.hijos)) return estructura.hijos;
  if (Array.isArray(estructura.children)) return estructura.children;
  return [];
}

function normalizeDependencias(rawDependencias, subcategoriasCount = 0) {
  const dependencias = unwrapEnvelope(rawDependencias);
  if (dependencias === null || dependencias === undefined) return [];

  if (typeof dependencias === "number") {
    const entries = [
      {
        label: "Registros vinculados",
        value:
          dependencias === 0
            ? "Ninguno"
            : `${dependencias} registro${dependencias === 1 ? "" : "s"} vinculado${dependencias === 1 ? "" : "s"}`,
        linkTo: dependencias > 0 ? "/inventario/bienes" : null,
        linkLabel: "Ver bienes en padrón",
      },
    ];
    if (subcategoriasCount > 0) {
      entries.push({
        label: "Subcategorías directas",
        value: `${subcategoriasCount} subcategoría${subcategoriasCount === 1 ? "" : "s"}`,
      });
    }
    return entries;
  }

  if (Array.isArray(dependencias)) {
    return dependencias.map((item, idx) => {
      if (typeof item === "string" || typeof item === "number") {
        return { label: `Dependencia ${idx + 1}`, value: String(item) };
      }
      const label =
        item?.nombre ||
        item?.entidad ||
        item?.tipo ||
        item?.descripcion ||
        `Elemento ${idx + 1}`;
      const value =
        item?.cantidad ?? item?.count ?? item?.total ?? item?.estado ?? "Asociado";
      return { label, value: String(value) };
    });
  }

  if (typeof dependencias === "object") {
    const entries = [];
    for (const [key, val] of Object.entries(dependencias)) {
      if (
        ENVELOPE_KEYS.has(key) ||
        key === "id" ||
        key === "categoriaId" ||
        key === "categoriaBienId" ||
        val === null ||
        val === undefined
      ) {
        continue;
      }
      const label =
        DEPENDENCY_LABELS[key] ||
        key
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (c) => c.toUpperCase());

      const linkTo =
        key === "bienes"
          ? "/inventario/bienes"
          : key === "insumos"
            ? "/inventario/insumos"
            : null;
      const linkLabel =
        key === "bienes"
          ? "Ir a bienes"
          : key === "insumos"
            ? "Ir a insumos"
            : null;

      if (typeof val === "boolean") {
        entries.push({ label, value: val ? "Sí" : "No" });
      } else if (typeof val === "number" || typeof val === "string") {
        entries.push({
          label,
          value: String(val),
          ...(Number(val) > 0 && linkTo ? { linkTo, linkLabel } : {}),
        });
      } else if (Array.isArray(val)) {
        entries.push({
          label,
          value:
            val.length === 0
              ? "Ninguno"
              : `${val.length} registro${val.length === 1 ? "" : "s"}`,
          items: val
            .map((v) =>
              typeof v === "string"
                ? v
                : v?.nombre || v?.descripcion || v?.numeroPatrimonio || null,
            )
            .filter(Boolean),
          ...(val.length > 0 && linkTo ? { linkTo, linkLabel } : {}),
        });
      } else if (typeof val === "object") {
        const subCount = val.count ?? val.total ?? val.cantidad;
        if (subCount !== undefined) {
          entries.push({
            label,
            value: String(subCount),
            ...(Number(subCount) > 0 && linkTo ? { linkTo, linkLabel } : {}),
          });
        }
      }
    }
    return entries;
  }
  return [];
}

export function Component() {
  const { can } = useAuth();
  const categorias = useCategoriaBien({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const categoriasLookup = useCategoriaBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const subcategoriasDetalle = useCategoriaBien({
    autoFetch: false,
    initialParams: { page: 1, limit: 5 },
  });
  const empresas = useEmpresa({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedCat, setSelectedCat] = useState(null);
  const [subNombre, setSubNombre] = useState("");

  const categoriasGenerales = useMemo(
    () => categorias.data.filter((c) => !c.categoriaPadreId),
    [categorias.data],
  );

  const subcategorias = useMemo(
    () => categorias.data.filter((c) => Boolean(c.categoriaPadreId)),
    [categorias.data],
  );

  const categoriasPorId = useMemo(() => {
    const map = new Map();
    for (const cat of categoriasLookup.data) {
      map.set(String(getEntityId(cat)), cat);
    }
    return map;
  }, [categoriasLookup.data]);

  const posiblesPadres = useMemo(
    () =>
      categoriasLookup.data.filter(
        (cat) =>
          !cat.categoriaPadreId &&
          (!editId || String(getEntityId(cat)) !== String(editId)),
      ),
    [categoriasLookup.data, editId],
  );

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

  const posiblesPadresOptions = useMemo(
    () =>
      posiblesPadres.map((cat) => ({
        value: String(getEntityId(cat)),
        label: cat.nombre || `Categoría #${getEntityId(cat)}`,
      })),
    [posiblesPadres],
  );

  function getNombrePadre(categoriaPadreId) {
    if (!categoriaPadreId) return "—";
    const padre = categoriasPorId.get(String(categoriaPadreId));
    return padre?.nombre || "Categoría general";
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevaCategoria() {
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
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      descripcion: row.descripcion ?? "",
      naturaleza: row.naturaleza || "PATRIMONIAL",
      empresaId: String(row.empresaId ?? ""),
      categoriaPadreId: String(row.categoriaPadreId ?? ""),
    });
    setFormError("");
    setShowForm(true);
  }

  function handleSeleccionar(row) {
    const cId = getEntityId(row);
    setSelectedCat(row);
    categorias.fetchEstructura(cId).catch(() => {});
    categorias.fetchDependencias(cId).catch(() => {});
    if (!row.categoriaPadreId) {
      subcategoriasDetalle
        .fetchAll({ categoriaPadreId: cId, page: 1, limit: 5 })
        .catch(() => {});
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!esJerarquiaValida(editId, form.categoriaPadreId)) {
      setFormError("Una categoría no puede referenciarse a sí misma como padre.");
      return;
    }

    const payload = {
      nombre: form.nombre.trim(),
      naturaleza: form.naturaleza || "PATRIMONIAL",
      ...(form.codigo.trim() ? { codigo: form.codigo.trim() } : {}),
      ...(form.descripcion.trim() ? { descripcion: form.descripcion.trim() } : {}),
      ...(form.empresaId
        ? { empresaId: Number(form.empresaId) || form.empresaId }
        : {}),
      categoriaPadreId: form.categoriaPadreId
        ? Number(form.categoriaPadreId) || form.categoriaPadreId
        : null,
    };

    try {
      if (editId) await categorias.update(editId, payload);
      else await categorias.create(payload);
      categoriasLookup.refreshList({ force: true });
      showSuccess(
        editId
          ? "Categoría actualizada correctamente"
          : "Categoría creada correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar categoría", extractErrorMessage(err));
    }
  }

  async function handleActivar(cId) {
    const ok = await confirmAction({
      title: "¿Activar categoría?",
      text: "Se habilitará esta categoría.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await categorias.activar(cId);
      showSuccess("Categoría activada correctamente");
    } catch (err) {
      showError("Error al activar categoría", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(cId) {
    const ok = await confirmAction({
      title: "¿Desactivar categoría?",
      text: "Se deshabilitará esta categoría.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await categorias.desactivar(cId);
      showSuccess("Categoría desactivada correctamente");
    } catch (err) {
      showError("Error al desactivar categoría", extractErrorMessage(err));
    }
  }

  async function handleRestaurar(cId) {
    const ok = await confirmRestore("esta categoría");
    if (!ok) return;
    try {
      await categorias.restaurar(cId);
      showSuccess("Categoría restaurada correctamente");
    } catch (err) {
      showError("Error al restaurar categoría", extractErrorMessage(err));
    }
  }

  async function handleEliminar(cId) {
    const ok = await confirmDelete("esta categoría");
    if (!ok) return;
    try {
      await categorias.remove(cId);
      showSuccess("Categoría eliminada correctamente");
    } catch (err) {
      showError("Error al eliminar categoría", extractErrorMessage(err));
    }
  }

  function renderRowActions(r) {
    const cId = getEntityId(r);
    const estaActivo = r.activo !== false;
    const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.CATEGORIA_BIEN));
    const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.CATEGORIA_BIEN));
    const menuItems = [
      canEdit && { label: "Editar", onClick: () => handleEditar(r) },
      canEdit &&
        (estaActivo
          ? { label: "Desactivar", onClick: () => handleDesactivar(cId) }
          : { label: "Activar", onClick: () => handleActivar(cId) }),
      canEdit && { label: "Restaurar", onClick: () => handleRestaurar(cId) },
      canDelete && {
        label: "Eliminar",
        danger: true,
        onClick: () => handleEliminar(cId),
      },
    ];
    return (
      <>
        <button
          type="button"
          onClick={() => handleSeleccionar(r)}
          className="whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary"
        >
          Ver detalle
        </button>
        <RowActionMenu items={menuItems} />
      </>
    );
  }

  const estructuraData = useMemo(
    () => unwrapEnvelope(categorias.estructura),
    [categorias.estructura],
  );

  const estructuraSubcategorias = useMemo(() => {
    const selectedId = selectedCat ? String(getEntityId(selectedCat)) : null;
    const fromApi = extractSubcategoriasFromEstructura(estructuraData);
    const fromList = selectedId
      ? categorias.data.filter(
          (c) => String(c.categoriaPadreId ?? "") === selectedId,
        )
      : [];

    const byId = new Map();
    const combined = [...fromList, ...fromApi];
    for (let idx = 0; idx < combined.length; idx += 1) {
      const item = combined[idx];
      const key = String(getEntityId(item) ?? item?.nombre ?? `idx-${idx}`);
      const existing = byId.get(key);
      byId.set(key, existing ? { ...existing, ...item } : item);
    }
    return Array.from(byId.values());
  }, [estructuraData, categorias.data, selectedCat]);

  const dependenciasItems = useMemo(
    () =>
      normalizeDependencias(
        categorias.dependencias,
        estructuraSubcategorias.length,
      ),
    [categorias.dependencias, estructuraSubcategorias.length],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario"
        title="Categorías y subcategorías de bien"
        description="Organizá el inventario en dos niveles: Categorías Generales para agrupar rubros (ej. Informática, Mobiliario) y Subcategorías / Tipos de Bien para clasificar cada activo (ej. Notebook, Escritorio)."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                categorias
                  .setFilters({
                    activo: undefined,
                    naturaleza: undefined,
                    naturaleza__in: undefined,
                  })
                  .catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                categorias.params.activo === undefined &&
                !categorias.params.naturaleza &&
                !categorias.params.naturaleza__in
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() =>
                categorias.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                categorias.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activas
            </button>
            {NATURALEZA_CATEGORIA.map((nat) => {
              const isMixta = nat === "MIXTA";
              const isSelected = isMixta
                ? Boolean(categorias.params.naturaleza__in)
                : categorias.params.naturaleza === nat;
              return (
                <button
                  key={nat}
                  type="button"
                  title={NATURALEZA_DESCRIPCIONES[nat]}
                  onClick={() =>
                    categorias
                      .setFilters(
                        isMixta
                          ? {
                              naturaleza: undefined,
                              naturaleza__in: "PATRIMONIAL,CONSUMIBLE",
                            }
                          : {
                              naturaleza: nat,
                              naturaleza__in: undefined,
                            },
                      )
                      .catch(() => {})
                  }
                  className={`rounded border px-3 py-1.5 text-xs ${
                    isSelected
                      ? "border-primary bg-primary-container font-semibold text-primary"
                      : "border-outline bg-surface"
                  }`}
                >
                  {NATURALEZA_CATEGORIA_LABELS[nat]}
                </button>
              );
            })}
          </>
        }
      />

      <div className="grid gap-2 rounded-lg border border-outline-variant bg-surface-container/40 p-3 text-xs md:grid-cols-3">
        {NATURALEZA_CATEGORIA.map((nat) => (
          <div key={nat} className="flex items-start gap-2">
            <div className="pt-0.5">{renderNaturalezaBadge(nat)}</div>
            <p className="text-on-surface-variant">
              {NATURALEZA_DESCRIPCIONES[nat]}
            </p>
          </div>
        ))}
      </div>

      <ErrorMessage message={formError || extractErrorMessage(categorias.error)} />
      {categorias.mutating && <LoadingSpinner label="Actualizando clasificador..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.CATEGORIA_BIEN))
          : can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN))) && (
        <SectionCard
          title={editId ? `Editar categoría #${editId}` : "Nueva categoría o subcategoría"}
          focusKey={editId || "nueva-categoria"}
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
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-6">
            <input
              placeholder="Nombre *"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Código"
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <select
              value={form.naturaleza}
              onChange={(e) => setForm({ ...form, naturaleza: e.target.value })}
              title={NATURALEZA_DESCRIPCIONES[form.naturaleza] || ""}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              {NATURALEZA_CATEGORIA_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  title={NATURALEZA_DESCRIPCIONES[opt.value] || ""}
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <SearchableSelect
              value={form.empresaId}
              onChange={(val) => setForm({ ...form, empresaId: val })}
              options={empresasOptions}
              placeholder="Empresa"
              emptyMessage="Sin empresas coincidentes"
            />
            <SearchableSelect
              value={form.categoriaPadreId}
              onChange={(val) =>
                setForm({ ...form, categoriaPadreId: val })
              }
              options={posiblesPadresOptions}
              placeholder="Categoría general (sin padre)"
              emptyMessage="Sin categorías coincidentes"
            />
            <div className="flex gap-2 md:col-span-6">
              <button
                type="submit"
                disabled={categorias.mutating || categorias.loading}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {categorias.mutating && <ButtonSpinner />}
                <span>
                  {categorias.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear categoría"}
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
        title="Categorías Generales"
        subtitle="Agrupaciones principales de primer nivel"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN)) ? (
            <button
              type="button"
              onClick={handleNuevaCategoria}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nueva categoría"}
            </button>
          ) : null
        }
      >
        <DataTable
          actionsWidthClass="w-52"
          columns={[
            { key: "nombre", label: "Nombre" },
            {
              key: "codigo",
              label: "Código",
              render: (r) => r.codigo || "—",
            },
            {
              key: "naturaleza",
              label: "Naturaleza",
              render: (r) => renderNaturalezaBadge(r.naturaleza),
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={categoriasGenerales}
          loading={categorias.loading}
          renderActions={renderRowActions}
        />
      </SectionCard>

      <SectionCard
        title="Subcategorías / Tipos de Bien"
        subtitle="Tipos específicos de activos que pertenecen a una Categoría General"
      >
        <DataTable
          actionsWidthClass="w-52"
          columns={[
            { key: "nombre", label: "Nombre" },
            {
              key: "categoriaPadre",
              label: "Categoría General",
              render: (r) => getNombrePadre(r.categoriaPadreId),
            },
            {
              key: "naturaleza",
              label: "Naturaleza",
              render: (r) => renderNaturalezaBadge(r.naturaleza),
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={subcategorias}
          loading={categorias.loading}
          renderActions={renderRowActions}
        />
        <Pagination
          pagination={categorias.pagination}
          onPageChange={categorias.setPage}
          onLimitChange={categorias.setLimit}
          loading={categorias.loading}
        />
      </SectionCard>

      {selectedCat && (
        <SectionCard
          title={`Detalle jerárquico: ${selectedCat.nombre}`}
          focusKey={selectedCat.id ?? selectedCat.nombre}
          subtitle={
            selectedCat.categoriaPadreId
              ? `Subcategoría de ${getNombrePadre(selectedCat.categoriaPadreId)}`
              : "Categoría General"
          }
          actions={
            <button
              type="button"
              onClick={() => setSelectedCat(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar
            </button>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN)) && !selectedCat.categoriaPadreId && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!subNombre.trim()) return;
                try {
                  await categorias.crearSubcategoria(getEntityId(selectedCat), {
                    nombre: subNombre.trim(),
                  });
                  subcategoriasDetalle.refreshList({ force: true });
                  categoriasLookup.refreshList({ force: true });
                  categorias.refreshList({ force: true });
                  showSuccess("Subcategoría creada correctamente");
                  setSubNombre("");
                } catch (err) {
                  showError("Error al crear subcategoría", extractErrorMessage(err));
                }
              }}
              className="flex gap-2"
            >
              <input
                placeholder="Nombre de nueva subcategoría *"
                value={subNombre}
                onChange={(e) => setSubNombre(e.target.value)}
                className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <button
                type="submit"
                disabled={categorias.mutating || categorias.loading}
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                Crear subcategoría
              </button>
            </form>
          )}

          <div className="grid gap-4 pt-2 md:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-outline-variant bg-surface p-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2">
                <h4 className="font-semibold text-on-surface">
                  Estructura y subcategorías
                </h4>
                {renderNaturalezaBadge(
                  estructuraData?.naturaleza || selectedCat.naturaleza,
                )}
              </div>

              <dl className="grid grid-cols-2 gap-2 rounded border border-outline-variant/60 bg-surface-container/20 p-2.5">
                <div>
                  <dt className="text-[11px] text-on-surface-variant">Nombre</dt>
                  <dd className="font-medium text-on-surface">
                    {estructuraData?.nombre || selectedCat.nombre}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-on-surface-variant">Estado</dt>
                  <dd className="font-medium text-on-surface">
                    {formatEstadoActivo(
                      typeof estructuraData === "object" && estructuraData
                        ? { ...selectedCat, ...estructuraData }
                        : selectedCat,
                    )}
                  </dd>
                </div>
                {(estructuraData?.codigo || selectedCat.codigo) && (
                  <div>
                    <dt className="text-[11px] text-on-surface-variant">Código</dt>
                    <dd className="font-medium text-on-surface">
                      {estructuraData?.codigo || selectedCat.codigo}
                    </dd>
                  </div>
                )}
                {selectedCat.categoriaPadreId && (
                  <div>
                    <dt className="text-[11px] text-on-surface-variant">
                      Categoría general
                    </dt>
                    <dd className="font-medium text-on-surface">
                      {getNombrePadre(selectedCat.categoriaPadreId)}
                    </dd>
                  </div>
                )}
                <div className="col-span-2">
                  <dt className="text-[11px] text-on-surface-variant">
                    Naturaleza
                  </dt>
                  <dd className="text-on-surface-variant">
                    {NATURALEZA_DESCRIPCIONES[
                      estructuraData?.naturaleza ||
                        selectedCat.naturaleza ||
                        "PATRIMONIAL"
                    ] || "Sin descripción de naturaleza."}
                  </dd>
                </div>
                {(estructuraData?.descripcion || selectedCat.descripcion) && (
                  <div className="col-span-2">
                    <dt className="text-[11px] text-on-surface-variant">
                      Descripción
                    </dt>
                    <dd className="text-on-surface">
                      {estructuraData?.descripcion || selectedCat.descripcion}
                    </dd>
                  </div>
                )}
              </dl>

              {selectedCat.categoriaPadreId ? (
                <p className="text-on-surface-variant">
                  Esta es una subcategoría perteneciente a{" "}
                  <span className="font-medium text-on-surface">
                    {getNombrePadre(selectedCat.categoriaPadreId)}
                  </span>
                  .
                </p>
              ) : subcategoriasDetalle.data.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Subcategorías registradas (
                    {subcategoriasDetalle.pagination?.total ??
                      subcategoriasDetalle.data.length}
                    )
                  </p>
                  <ul className="space-y-1.5">
                    {subcategoriasDetalle.data.map((sub, idx) => (
                      <li
                        key={getEntityId(sub) || idx}
                        className="rounded border border-outline-variant/60 bg-surface-container/30 px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-on-surface">
                            {sub.nombre || "Subcategoría"}
                          </span>
                          <div className="flex items-center gap-2">
                            {sub.naturaleza &&
                              renderNaturalezaBadge(sub.naturaleza)}
                            <span className="text-[11px] text-on-surface-variant">
                              {formatEstadoActivo(sub)}
                            </span>
                          </div>
                        </div>
                        {sub.descripcion && (
                          <p className="mt-1 text-[11px] text-on-surface-variant">
                            {sub.descripcion}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                  <Pagination
                    size="small"
                    pagination={subcategoriasDetalle.pagination}
                    onPageChange={subcategoriasDetalle.setPage}
                    loading={subcategoriasDetalle.loading}
                  />
                </div>
              ) : (
                <p className="text-on-surface-variant">
                  Esta categoría general todavía no tiene subcategorías registradas.
                </p>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-outline-variant bg-surface p-3 text-xs">
              <div className="border-b border-outline-variant pb-2">
                <h4 className="font-semibold text-on-surface">Dependencias</h4>
              </div>
              {dependenciasItems.length > 0 ? (
                <dl className="space-y-2">
                  {dependenciasItems.map((dep, idx) => (
                    <div
                      key={`${dep.label}-${idx}`}
                      className="rounded border border-outline-variant/60 bg-surface-container/30 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-on-surface-variant">{dep.label}</dt>
                        <dd className="font-semibold text-on-surface">
                          {dep.value}
                        </dd>
                      </div>
                      {dep.items && dep.items.length > 0 && (
                        <p className="mt-1 text-[11px] text-on-surface-variant">
                          {dep.items.join(", ")}
                        </p>
                      )}
                      {dep.linkTo && (
                        <div className="mt-1.5">
                          <Link
                            to={dep.linkTo}
                            className="text-[11px] font-medium text-primary hover:underline"
                          >
                            {dep.linkLabel || "Ver registros"} →
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-on-surface-variant">
                  No se registran dependencias asociadas a esta categoría.
                </p>
              )}
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
