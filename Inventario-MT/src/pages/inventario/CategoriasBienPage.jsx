// Clasificador jerárquico de categorías de bien: distingue categoría general y subcategoría/tipo.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCategoriaBien, useEmpresa } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { categoriaBienService } from "@/services";
import { queryKeys } from "@/lib/queryClient";
import { normalizeCollection } from "@/features/ui-mode";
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
  tipoNivel: "general",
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
  const { can, user } = useAuth();
  const queryClient = useQueryClient();

  // Única consulta TanStack Query compartida para todo el clasificador (evita doble fetch y paginación mezclada).
  const catalogoQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    staleTime: 1000 * 60 * 5,
  });

  // Hook en modo solo mutaciones/detalle bajo demanda (sin autoFetch duplicado).
  const categorias = useCategoriaBien({ autoFetch: false });
  const subcategoriasDetalle = useCategoriaBien({
    autoFetch: false,
    initialParams: { page: 1, limit: 5 },
  });
  const empresas = useEmpresa({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [filtroActivo, setFiltroActivo] = useState("activas");
  const [filtroNaturaleza, setFiltroNaturaleza] = useState("");
  const [genSearch, setGenSearch] = useState("");
  const [genPage, setGenPage] = useState(1);
  const [genLimit, setGenLimit] = useState(10);
  const [subSearch, setSubSearch] = useState("");
  const [subFiltroPadreId, setSubFiltroPadreId] = useState("");
  const [subPage, setSubPage] = useState(1);
  const [subLimit, setSubLimit] = useState(10);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedCat, setSelectedCat] = useState(null);
  const [subNombre, setSubNombre] = useState("");

  const allCategorias = useMemo(() => {
    const { items } = normalizeCollection(catalogoQuery.data);
    return [...items].sort((a, b) => {
      const idA = Number(getEntityId(a)) || 0;
      const idB = Number(getEntityId(b)) || 0;
      return idB - idA;
    });
  }, [catalogoQuery.data]);

  const defaultEmpresaId = useMemo(() => {
    const fromUser =
      user?.empresaId ??
      user?.empresa_id ??
      user?.empleado?.empresaId ??
      user?.empleado?.empresa_id ??
      getEntityId(user?.empresa);
    if (fromUser !== "" && fromUser != null) return String(fromUser);
    if (empresas.data.length === 1) {
      return String(getEntityId(empresas.data[0]));
    }
    return "";
  }, [user, empresas.data]);

  const empresaActivaNombre = useMemo(() => {
    if (!defaultEmpresaId) return "";
    const match = empresas.data.find(
      (e) => String(getEntityId(e)) === String(defaultEmpresaId),
    );
    return match?.nombre || match?.razonSocial || "";
  }, [defaultEmpresaId, empresas.data]);

  const mostrarSelectorEmpresa = empresas.data.length > 1;

  const categoriasFiltradasBase = useMemo(() => {
    return allCategorias.filter((c) => {
      if (filtroActivo === "activas" && c.activo === false) return false;
      if (filtroNaturaleza === "MIXTA") {
        if (
          c.naturaleza !== "MIXTA" &&
          c.naturaleza !== "PATRIMONIAL" &&
          c.naturaleza !== "CONSUMIBLE"
        ) {
          return false;
        }
      } else if (filtroNaturaleza && c.naturaleza !== filtroNaturaleza) {
        return false;
      }
      return true;
    });
  }, [allCategorias, filtroActivo, filtroNaturaleza]);

  const categoriasGeneralesFiltradas = useMemo(() => {
    const q = genSearch.trim().toLowerCase();
    return categoriasFiltradasBase.filter((c) => {
      if (c.categoriaPadreId) return false;
      if (!q) return true;
      return (
        String(c.nombre || "").toLowerCase().includes(q) ||
        String(c.codigo || "").toLowerCase().includes(q) ||
        String(c.descripcion || "").toLowerCase().includes(q)
      );
    });
  }, [categoriasFiltradasBase, genSearch]);

  const genTotalPages = Math.max(
    1,
    Math.ceil(categoriasGeneralesFiltradas.length / genLimit),
  );
  const safeGenPage = Math.min(genPage, genTotalPages);
  const categoriasGeneralesPaginadas = useMemo(() => {
    const start = (safeGenPage - 1) * genLimit;
    return categoriasGeneralesFiltradas.slice(start, start + genLimit);
  }, [categoriasGeneralesFiltradas, safeGenPage, genLimit]);

  const subcategoriasFiltradas = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return categoriasFiltradasBase.filter((c) => {
      if (!c.categoriaPadreId) return false;
      if (
        subFiltroPadreId &&
        String(c.categoriaPadreId) !== String(subFiltroPadreId)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(c.nombre || "").toLowerCase().includes(q) ||
        String(c.codigo || "").toLowerCase().includes(q) ||
        String(c.descripcion || "").toLowerCase().includes(q)
      );
    });
  }, [categoriasFiltradasBase, subFiltroPadreId, subSearch]);

  const subTotalPages = Math.max(
    1,
    Math.ceil(subcategoriasFiltradas.length / subLimit),
  );
  const safeSubPage = Math.min(subPage, subTotalPages);
  const subcategoriasPaginadas = useMemo(() => {
    const start = (safeSubPage - 1) * subLimit;
    return subcategoriasFiltradas.slice(start, start + subLimit);
  }, [subcategoriasFiltradas, safeSubPage, subLimit]);

  const categoriasPorId = useMemo(() => {
    const map = new Map();
    for (const cat of allCategorias) {
      map.set(String(getEntityId(cat)), cat);
    }
    return map;
  }, [allCategorias]);

  const posiblesPadres = useMemo(
    () =>
      allCategorias.filter(
        (cat) =>
          !cat.categoriaPadreId &&
          (!editId || String(getEntityId(cat)) !== String(editId)),
      ),
    [allCategorias, editId],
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

  function invalidateCatalogo() {
    return queryClient.invalidateQueries({
      queryKey: queryKeys.all("categoriabien"),
    });
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleAbrirNuevo(tipoNivel = "general") {
    if (showForm && !editId && form.tipoNivel === tipoNivel) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm({
      ...INITIAL_FORM,
      tipoNivel,
      empresaId: defaultEmpresaId,
    });
    setFormError("");
    setShowForm(true);
  }

  function handleEditar(row) {
    const esSub = Boolean(row.categoriaPadreId);
    setEditId(getEntityId(row));
    setForm({
      tipoNivel: esSub ? "sub" : "general",
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      descripcion: row.descripcion ?? "",
      naturaleza: row.naturaleza || "PATRIMONIAL",
      empresaId: String(row.empresaId ?? defaultEmpresaId ?? ""),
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

    const esSubcategoria = form.tipoNivel === "sub";
    if (esSubcategoria && !form.categoriaPadreId) {
      setFormError(
        "Para crear una subcategoría debés seleccionar su Categoría General padre.",
      );
      return;
    }

    const padreFinal = esSubcategoria ? form.categoriaPadreId : "";
    if (!esJerarquiaValida(editId, padreFinal)) {
      setFormError("Una categoría no puede referenciarse a sí misma como padre.");
      return;
    }

    const empresaEfectiva = form.empresaId || defaultEmpresaId;
    const payload = {
      nombre: form.nombre.trim(),
      naturaleza: form.naturaleza || "PATRIMONIAL",
      ...(form.codigo.trim() ? { codigo: form.codigo.trim() } : {}),
      ...(form.descripcion.trim() ? { descripcion: form.descripcion.trim() } : {}),
      ...(empresaEfectiva
        ? { empresaId: Number(empresaEfectiva) || empresaEfectiva }
        : {}),
      categoriaPadreId: padreFinal ? Number(padreFinal) || padreFinal : null,
    };

    try {
      if (editId) await categorias.update(editId, payload);
      else await categorias.create(payload);
      await invalidateCatalogo();
      if (esSubcategoria) setSubPage(1);
      else setGenPage(1);
      showSuccess(
        editId
          ? "Categoría actualizada correctamente"
          : esSubcategoria
            ? "Subcategoría creada correctamente"
            : "Categoría general creada correctamente",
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
      await invalidateCatalogo();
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
      await invalidateCatalogo();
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
      await invalidateCatalogo();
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
      await invalidateCatalogo();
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
      ? allCategorias.filter(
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
  }, [estructuraData, allCategorias, selectedCat]);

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
              onClick={() => {
                setFiltroActivo("todas");
                setFiltroNaturaleza("");
                setGenPage(1);
                setSubPage(1);
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroActivo === "todas" && !filtroNaturaleza
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => {
                setFiltroActivo("activas");
                setGenPage(1);
                setSubPage(1);
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroActivo === "activas"
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activas
            </button>
            {NATURALEZA_CATEGORIA.map((nat) => {
              const isSelected = filtroNaturaleza === nat;
              return (
                <button
                  key={nat}
                  type="button"
                  title={NATURALEZA_DESCRIPCIONES[nat]}
                  onClick={() => {
                    setFiltroNaturaleza((prev) => (prev === nat ? "" : nat));
                    setGenPage(1);
                    setSubPage(1);
                  }}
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

      <ErrorMessage
        message={
          formError ||
          extractErrorMessage(catalogoQuery.error || categorias.error)
        }
      />
      {categorias.mutating && <LoadingSpinner label="Actualizando clasificador..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.CATEGORIA_BIEN))
          : can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN))) && (
        <SectionCard
          title={
            editId
              ? `Editar ${form.tipoNivel === "sub" ? "subcategoría" : "categoría general"} #${editId}`
              : form.tipoNivel === "sub"
                ? "Nueva subcategoría / tipo de bien"
                : "Nueva categoría general"
          }
          subtitle={
            empresaActivaNombre && !mostrarSelectorEmpresa
              ? `Ámbito organizativo: ${empresaActivaNombre}`
              : undefined
          }
          focusKey={editId || `nueva-${form.tipoNivel}`}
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
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Selector explícito de nivel: Categoría General vs Subcategoría */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-on-surface-variant">
                ¿Qué querés {editId ? "gestionar" : "crear"}? *
              </span>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      tipoNivel: "general",
                      categoriaPadreId: "",
                    }))
                  }
                  className={`rounded-lg border p-3 text-left text-xs transition ${
                    form.tipoNivel === "general"
                      ? "border-primary bg-primary-container/60 text-on-surface ring-1 ring-primary"
                      : "border-outline-variant bg-surface hover:border-primary/60"
                  }`}
                >
                  <p className="font-semibold text-on-surface">
                    Categoría general (nivel principal)
                  </p>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant">
                    Agrupa rubros principales sin depender de otra categoría (ej.: Informática, Mobiliario).
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      tipoNivel: "sub",
                    }))
                  }
                  className={`rounded-lg border p-3 text-left text-xs transition ${
                    form.tipoNivel === "sub"
                      ? "border-primary bg-primary-container/60 text-on-surface ring-1 ring-primary"
                      : "border-outline-variant bg-surface hover:border-primary/60"
                  }`}
                >
                  <p className="font-semibold text-on-surface">
                    Subcategoría / Tipo de bien
                  </p>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant">
                    Pertenece a una Categoría General existente (ej.: Notebook dentro de Informática).
                  </p>
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {form.tipoNivel === "sub" && (
                <div className="space-y-1 text-xs sm:col-span-2 lg:col-span-3">
                  <span className="font-semibold text-on-surface">
                    Categoría General padre *
                  </span>
                  <SearchableSelect
                    value={form.categoriaPadreId}
                    onChange={(val) => {
                      const padre = categoriasPorId.get(String(val));
                      setForm((prev) => ({
                        ...prev,
                        categoriaPadreId: val,
                        ...(padre?.naturaleza
                          ? { naturaleza: padre.naturaleza }
                          : {}),
                      }));
                    }}
                    options={posiblesPadresOptions}
                    placeholder="Buscá y seleccioná la categoría general a la que pertenece..."
                    emptyMessage="Sin categorías generales coincidentes"
                    required
                  />
                </div>
              )}

              <label className="space-y-1 text-xs">
                <span className="font-medium text-on-surface">Nombre *</span>
                <input
                  placeholder={
                    form.tipoNivel === "sub"
                      ? "Ej.: Notebook, Impresora láser..."
                      : "Ej.: Informática, Mobiliario..."
                  }
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  maxLength={120}
                  className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface"
                  required
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-on-surface">Naturaleza *</span>
                <select
                  value={form.naturaleza}
                  onChange={(e) => setForm({ ...form, naturaleza: e.target.value })}
                  title={NATURALEZA_DESCRIPCIONES[form.naturaleza] || ""}
                  className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface"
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
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-on-surface">Código (opcional)</span>
                <input
                  placeholder="Ej.: INF-01"
                  value={form.codigo}
                  onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                  maxLength={30}
                  className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface"
                />
              </label>

              <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-3">
                <span className="flex items-center justify-between font-medium text-on-surface">
                  <span>Descripción (opcional)</span>
                  <span className="text-[11px] font-normal tabular-nums text-on-surface-variant">
                    {form.descripcion.length}/255
                  </span>
                </span>
                <input
                  placeholder="Breve aclaración del alcance de esta categoría"
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  maxLength={255}
                  className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface"
                />
              </label>

              {mostrarSelectorEmpresa && (
                <div className="space-y-1 text-xs sm:col-span-2">
                  <span className="font-medium text-on-surface">Empresa</span>
                  <SearchableSelect
                    value={form.empresaId || defaultEmpresaId}
                    onChange={(val) => setForm({ ...form, empresaId: val })}
                    options={empresasOptions}
                    placeholder="Seleccionar empresa"
                    emptyMessage="Sin empresas coincidentes"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={categorias.mutating || catalogoQuery.isLoading}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {categorias.mutating && <ButtonSpinner />}
                <span>
                  {categorias.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : form.tipoNivel === "sub"
                        ? "Crear subcategoría"
                        : "Crear categoría general"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLimpiar}
                className="rounded border border-outline bg-surface px-3 py-2 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title={`Categorías Generales (${categoriasGeneralesFiltradas.length})`}
        subtitle="Agrupaciones principales de primer nivel — ordenadas de la más reciente a la más antigua"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN)) ? (
            <button
              type="button"
              onClick={() => handleAbrirNuevo("general")}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId && form.tipoNivel === "general"
                ? "Cerrar formulario"
                : "+ Nueva categoría general"}
            </button>
          ) : null
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={genSearch}
            onChange={(e) => {
              setGenSearch(e.target.value);
              setGenPage(1);
            }}
            placeholder="Filtrar categorías generales por nombre o código..."
            className="h-9 w-full max-w-sm rounded border border-outline bg-surface px-2.5 text-xs text-on-surface"
          />
          {genSearch && (
            <button
              type="button"
              onClick={() => {
                setGenSearch("");
                setGenPage(1);
              }}
              className="rounded border border-outline bg-surface px-2.5 py-1.5 text-xs"
            >
              Limpiar
            </button>
          )}
        </div>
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
          rows={categoriasGeneralesPaginadas}
          loading={catalogoQuery.isLoading}
          renderActions={renderRowActions}
        />
        <Pagination
          pagination={{
            page: safeGenPage,
            limit: genLimit,
            total: categoriasGeneralesFiltradas.length,
            totalPages: genTotalPages,
          }}
          onPageChange={setGenPage}
          onLimitChange={(nextLimit) => {
            setGenLimit(nextLimit);
            setGenPage(1);
          }}
          loading={catalogoQuery.isLoading}
        />
      </SectionCard>

      <SectionCard
        title={`Subcategorías / Tipos de Bien (${subcategoriasFiltradas.length})`}
        subtitle="Tipos específicos de activos que pertenecen a una Categoría General"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN)) ? (
            <button
              type="button"
              onClick={() => handleAbrirNuevo("sub")}
              className="rounded border border-primary bg-surface px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container"
            >
              {showForm && !editId && form.tipoNivel === "sub"
                ? "Cerrar formulario"
                : "+ Nueva subcategoría"}
            </button>
          ) : null
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={subSearch}
            onChange={(e) => {
              setSubSearch(e.target.value);
              setSubPage(1);
            }}
            placeholder="Filtrar subcategorías por nombre o código..."
            className="h-9 w-full max-w-xs rounded border border-outline bg-surface px-2.5 text-xs text-on-surface"
          />
          <div className="w-full max-w-xs">
            <SearchableSelect
              value={subFiltroPadreId}
              onChange={(val) => {
                setSubFiltroPadreId(val);
                setSubPage(1);
              }}
              options={posiblesPadresOptions}
              placeholder="Filtrar por categoría general..."
              emptyMessage="Sin categorías generales"
            />
          </div>
          {(subSearch || subFiltroPadreId) && (
            <button
              type="button"
              onClick={() => {
                setSubSearch("");
                setSubFiltroPadreId("");
                setSubPage(1);
              }}
              className="rounded border border-outline bg-surface px-2.5 py-1.5 text-xs"
            >
              Limpiar
            </button>
          )}
        </div>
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
          rows={subcategoriasPaginadas}
          loading={catalogoQuery.isLoading}
          renderActions={renderRowActions}
        />
        <Pagination
          pagination={{
            page: safeSubPage,
            limit: subLimit,
            total: subcategoriasFiltradas.length,
            totalPages: subTotalPages,
          }}
          onPageChange={setSubPage}
          onLimitChange={(nextLimit) => {
            setSubLimit(nextLimit);
            setSubPage(1);
          }}
          loading={catalogoQuery.isLoading}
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
                  await invalidateCatalogo();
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
