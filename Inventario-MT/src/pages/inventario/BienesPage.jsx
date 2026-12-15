// Padrón de bienes patrimoniales: alta con atributosEspecificos JSON, disponibilidad y acceso a ficha 360°.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useBien,
  useCategoriaBien,
  useMarca,
  useModelo,
  useOrdenCompra,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import RowActionMenu from "@/components/base/RowActionMenu";
import Pagination from "@/components/base/Pagination";
import KeyValueEditor from "@/components/base/KeyValueEditor";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
import CategoriaSubcategoriaFilter from "@/components/base/CategoriaSubcategoriaFilter";
import {
  BIEN_SORT_OPTIONS,
  NATURALEZAS_BIEN,
  buildCategoriaFilterParams,
  resolveCategoriaDisplay,
} from "@/components/base/categoriaFilterUtils";
import {
  confirmDelete,
  confirmRestore,
  showSuccess,
  showError,
} from "../../utils/alerts";

const ESTADO_BIEN_LABELS = {
  DISPONIBLE: "Disponible",
  ASIGNADO: "Asignado",
  EN_REPARACION: "En reparación",
  BAJA: "Baja",
};

const ESTADO_BIEN_BADGE_CLASSES = {
  DISPONIBLE:
    "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  ASIGNADO: "border border-primary/30 bg-primary-container text-primary",
  EN_REPARACION:
    "border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  BAJA: "border border-error/30 bg-error/15 text-error",
};

const INITIAL_FORM = {
  numeroPatrimonio: "",
  mtEquipo: "",
  descripcion: "",
  marcaId: "",
  modeloId: "",
  numeroSerie: "",
  categoriaGeneralId: "",
  categoriaBienId: "",
  ubicacionId: "",
  ordenCompraId: "",
  remitoProveedor: "",
  atributosEspecificos: undefined,
};

export function Component() {
  const { can } = useAuth();
  const bienes = useBien({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const categorias = useCategoriaBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [showForm, setShowForm] = useState(false);

  // Carga bajo demanda: solo se usa en el selector del formulario.
  const ordenesCompra = useOrdenCompra({
    autoFetch: showForm,
    initialParams: { noPagination: true },
  });
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });

  const categoriaFilterParams = useMemo(
    () =>
      buildCategoriaFilterParams(categoriaFilter, categorias.data, {
        includeUndefined: true,
      }),
    [categoriaFilter, categorias.data],
  );

  function handleCategoriaFilterChange(next) {
    setCategoriaFilter(next);
    bienes
      .setFilters(
        buildCategoriaFilterParams(next, categorias.data, {
          includeUndefined: true,
        }),
      )
      .catch(() => {});
  }

  const marcaMap = useMemo(() => {
    const map = new Map();
    for (const m of marcas.data) {
      map.set(String(getEntityId(m)), m);
    }
    return map;
  }, [marcas.data]);

  const modeloMap = useMemo(() => {
    const map = new Map();
    for (const m of modelos.data) {
      map.set(String(getEntityId(m)), m);
    }
    return map;
  }, [modelos.data]);

  const modelosFiltrados = useMemo(() => {
    if (!form.marcaId) return modelos.data;
    return modelos.data.filter(
      (m) => Number(m.marcaId) === Number(form.marcaId),
    );
  }, [modelos.data, form.marcaId]);

  const categoriaMap = useMemo(() => {
    const map = new Map();
    for (const c of categorias.data) {
      map.set(String(getEntityId(c)), c);
    }
    return map;
  }, [categorias.data]);

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    for (const u of ubicaciones.data) {
      map.set(String(getEntityId(u)), u);
    }
    return map;
  }, [ubicaciones.data]);

  const categoriasGeneralesOptions = useMemo(
    () =>
      categorias.data
        .filter((c) => !c.categoriaPadreId)
        .map((c) => ({
          value: String(getEntityId(c)),
          label: c.nombre || `Categoría #${getEntityId(c)}`,
          sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
        })),
    [categorias.data],
  );

  const subcategoriasOptions = useMemo(() => {
    if (!form.categoriaGeneralId) return [];
    return categorias.data
      .filter(
        (c) =>
          String(c.categoriaPadreId ?? "") === String(form.categoriaGeneralId),
      )
      .map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Subcategoría #${getEntityId(c)}`,
        sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
      }));
  }, [categorias.data, form.categoriaGeneralId]);

  const ubicacionesOptions = useMemo(
    () =>
      ubicaciones.data.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.nombre || `Ubicación #${uId}`,
          sublabel: [
            u.tipo,
            u.codigo,
            u.oficina?.nombre,
            u.edificio?.nombre,
            `#${uId}`,
          ]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ubicaciones.data],
  );

  const marcasOptions = useMemo(
    () =>
      marcas.data.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas.data],
  );

  const modelosOptions = useMemo(
    () =>
      modelosFiltrados.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Modelo #${getEntityId(m)}`,
      })),
    [modelosFiltrados],
  );

  const ordenesCompraOptions = useMemo(
    () =>
      ordenesCompra.data.map((oc) => {
        const ocId = getEntityId(oc);
        return {
          value: String(ocId),
          label: oc.numero || `#${ocId}`,
          sublabel: [oc.proveedor?.razonSocial, oc.estado]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ordenesCompra.data],
  );

  function handleMarcaChange(newMarcaId) {
    let nextModeloId = form.modeloId;
    if (nextModeloId && newMarcaId) {
      const selectedModelo = modeloMap.get(String(nextModeloId));
      if (
        selectedModelo &&
        Number(selectedModelo.marcaId) !== Number(newMarcaId)
      ) {
        nextModeloId = "";
      }
    }
    setForm({ ...form, marcaId: newMarcaId, modeloId: nextModeloId });
  }

  function handleModeloChange(newModeloId) {
    let nextMarcaId = form.marcaId;
    if (newModeloId && !nextMarcaId) {
      const selectedModelo = modeloMap.get(String(newModeloId));
      if (selectedModelo?.marcaId != null) {
        nextMarcaId = String(selectedModelo.marcaId);
      }
    }
    setForm({ ...form, marcaId: nextMarcaId, modeloId: newModeloId });
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevoBien() {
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
    if (row?.estado === "BAJA") return;
    setEditId(getEntityId(row));
    let attrs;
    if (
      row.atributosEspecificos &&
      typeof row.atributosEspecificos === "object" &&
      !Array.isArray(row.atributosEspecificos)
    ) {
      attrs = row.atributosEspecificos;
    } else if (
      typeof row.atributosEspecificos === "string" &&
      row.atributosEspecificos.trim()
    ) {
      try {
        const parsed = JSON.parse(row.atributosEspecificos);
        attrs =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : { notas: row.atributosEspecificos.trim() };
      } catch {
        attrs = { notas: row.atributosEspecificos.trim() };
      }
    }
    const catId = String(row.categoriaBienId ?? row.categoriaBien?.id ?? "");
    const catObj = categoriaMap.get(catId) || row.categoriaBien;
    const parentCatId = catObj?.categoriaPadreId
      ? String(catObj.categoriaPadreId)
      : catObj && !catObj.categoriaPadreId
        ? catId
        : "";

    setForm({
      numeroPatrimonio: row.numeroPatrimonio ?? "",
      mtEquipo: row.mtEquipo ?? "",
      descripcion: row.descripcion ?? row.nombre ?? "",
      marcaId: String(row.marcaId ?? row.marca?.id ?? ""),
      modeloId: String(row.modeloId ?? row.modelo?.id ?? ""),
      numeroSerie: row.numeroSerie ?? "",
      categoriaGeneralId: parentCatId,
      categoriaBienId: catObj?.categoriaPadreId ? catId : "",
      ubicacionId: String(row.ubicacionId ?? ""),
      ordenCompraId: String(row.ordenCompraId ?? row.ordenCompra?.id ?? ""),
      remitoProveedor: row.remitoProveedor ?? "",
      atributosEspecificos: attrs,
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.ubicacionId) {
      setFormError("La ubicación actual del bien es obligatoria.");
      return;
    }

    const atributosEspecificos =
      form.atributosEspecificos &&
      typeof form.atributosEspecificos === "object" &&
      Object.keys(form.atributosEspecificos).length > 0
        ? form.atributosEspecificos
        : undefined;

    const payload = {
      numeroPatrimonio: form.numeroPatrimonio.trim(),
      descripcion: form.descripcion.trim(),
      ...(form.mtEquipo.trim() ? { mtEquipo: form.mtEquipo.trim() } : {}),
      marcaId: form.marcaId ? Number(form.marcaId) : null,
      modeloId: form.modeloId ? Number(form.modeloId) : null,
      ...(form.numeroSerie.trim()
        ? { numeroSerie: form.numeroSerie.trim() }
        : {}),
      categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
      ubicacionId: Number(form.ubicacionId) || form.ubicacionId,
      ordenCompraId: form.ordenCompraId ? Number(form.ordenCompraId) : null,
      remitoProveedor: form.remitoProveedor.trim() || null,
      ...(atributosEspecificos !== undefined ? { atributosEspecificos } : {}),
    };

    try {
      if (editId) await bienes.update(editId, payload);
      else await bienes.create(payload);
      showSuccess(
        editId
          ? "Bien actualizado correctamente"
          : "Bien registrado correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar bien", extractErrorMessage(err));
    }
  }

  async function handleRestaurar(bId, row) {
    if (row?.estado === "BAJA") return;
    const ok = await confirmRestore("este bien");
    if (!ok) return;
    try {
      await bienes.restaurar(bId);
      showSuccess("Bien restaurado correctamente");
    } catch (err) {
      showError("Error al restaurar bien", extractErrorMessage(err));
    }
  }

  async function handleEliminar(bId, row) {
    if (row?.estado === "BAJA") return;
    const ok = await confirmDelete("este bien");
    if (!ok) return;
    try {
      await bienes.remove(bId);
      showSuccess("Bien eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar bien", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario"
        title="Bienes patrimoniales"
        description="Padrón general de activos inventariables con identificadores institucionales, atributos técnicos específicos y acceso a la ficha 360°."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                bienes.setFilters({ estado: undefined }).catch(() => {})
              }
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() =>
                bienes.setFilters({ estado: "DISPONIBLE" }).catch(() => {})
              }
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo disponibles
            </button>
            <Link
              to="/inventario/operaciones"
              className="rounded border border-primary px-3 py-1.5 text-xs text-primary"
            >
              Operaciones vigentes
            </Link>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(bienes.error)} />
      {bienes.mutating && <LoadingSpinner label="Procesando bienes..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN))
          : can(permiso(ACCIONES.CREAR, RECURSOS.BIEN))) && (
          <SectionCard
            title={
              editId ? `Editar bien #${editId}` : "Alta de bien patrimonial"
            }
            subtitle="Completá los datos del activo y agregá atributos técnicos opcionales si corresponde."
            focusKey={editId || "nuevo-bien"}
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
              <input
                placeholder="N.º patrimonio *"
                value={form.numeroPatrimonio}
                onChange={(e) =>
                  setForm({ ...form, numeroPatrimonio: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <input
                placeholder="MT Equipo"
                value={form.mtEquipo}
                onChange={(e) => setForm({ ...form, mtEquipo: e.target.value })}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <input
                placeholder="Descripción *"
                value={form.descripcion}
                onChange={(e) =>
                  setForm({ ...form, descripcion: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <SearchableSelect
                value={form.marcaId}
                onChange={(val) => handleMarcaChange(val)}
                options={marcasOptions}
                placeholder="Marca (opcional)"
                emptyMessage="Sin marcas coincidentes"
              />
              <SearchableSelect
                value={form.modeloId}
                onChange={(val) => handleModeloChange(val)}
                options={modelosOptions}
                placeholder="Modelo (opcional)"
                emptyMessage="Sin modelos coincidentes"
              />
              <input
                placeholder="Número de serie"
                value={form.numeroSerie}
                onChange={(e) =>
                  setForm({ ...form, numeroSerie: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <SearchableSelect
                value={form.categoriaGeneralId}
                onChange={(val) =>
                  setForm({
                    ...form,
                    categoriaGeneralId: val,
                    categoriaBienId: "",
                  })
                }
                options={categoriasGeneralesOptions}
                placeholder="Categoría General *"
                emptyMessage="Sin categorías generales"
                required
              />
              <SearchableSelect
                value={form.categoriaBienId}
                onChange={(val) => setForm({ ...form, categoriaBienId: val })}
                options={subcategoriasOptions}
                placeholder={
                  form.categoriaGeneralId
                    ? "Subcategoría / Tipo de Bien *"
                    : "Primero elegí Categoría General"
                }
                emptyMessage="Sin subcategorías en esta categoría"
                disabled={!form.categoriaGeneralId}
                required
              />
              <SearchableSelect
                value={form.ubicacionId}
                onChange={(val) => setForm({ ...form, ubicacionId: val })}
                options={ubicacionesOptions}
                placeholder="Ubicación actual *"
                emptyMessage="Sin ubicaciones coincidentes"
                required
              />
              <SearchableSelect
                value={form.ordenCompraId}
                onChange={(val) => setForm({ ...form, ordenCompraId: val })}
                options={ordenesCompraOptions}
                placeholder="Orden de compra (opcional)"
                emptyMessage="Sin órdenes de compra coincidentes"
              />
              <input
                placeholder="Remito proveedor (opcional)"
                maxLength={80}
                value={form.remitoProveedor}
                onChange={(e) =>
                  setForm({ ...form, remitoProveedor: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <KeyValueEditor
                label="Atributos específicos (opcional)"
                value={form.atributosEspecificos}
                onChange={(val) =>
                  setForm({ ...form, atributosEspecificos: val })
                }
                keyPlaceholder="Ej: Procesador, RAM, Disco"
                valuePlaceholder="Ej: Intel i7, 16GB, 512GB SSD"
                notesPlaceholder="Notas o descripción libre del bien (opcional)"
                className="md:col-span-4"
              />
              <div className="flex justify-end gap-2 md:col-span-4">
                <button
                  type="submit"
                  disabled={bienes.mutating || bienes.loading}
                  className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {bienes.mutating && <ButtonSpinner />}
                  <span>
                    {bienes.mutating
                      ? "Guardando..."
                      : editId
                        ? "Guardar bien"
                        : "Registrar bien"}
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
        title="Listado de bienes"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.BIEN)) ? (
            <button
              type="button"
              onClick={handleNuevoBien}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo bien"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={bienes}
          searchFields={[
            "numeroPatrimonio",
            "mtEquipo",
            "descripcion",
            "numeroSerie",
          ]}
          searchPlaceholder="Buscar por patrimonio, MT equipo, descripción o serie..."
          sortOptions={BIEN_SORT_OPTIONS}
          defaultOrder="numeroPatrimonio"
          extraFilters={categoriaFilterParams}
          hasExtraFilters={Boolean(categoriaFilter.categoriaId)}
          onResetExtraFilters={() =>
            setCategoriaFilter({ categoriaId: "", subcategoriaId: "" })
          }
        >
          <CategoriaSubcategoriaFilter
            categorias={categorias.data}
            naturalezas={NATURALEZAS_BIEN}
            categoriaId={categoriaFilter.categoriaId}
            subcategoriaId={categoriaFilter.subcategoriaId}
            onChange={handleCategoriaFilterChange}
          />
        </TableToolbar>
        <DataTable
          actionsWidthClass="w-52"
          columns={[
            {
              key: "numeroPatrimonio",
              label: "N.º Patrimonio",
              render: (r) => r.numeroPatrimonio || "—",
            },
            {
              key: "mtEquipo",
              label: "MT Equipo",
              render: (r) => r.mtEquipo || "—",
            },
            {
              key: "descripcion",
              label: "Descripción / Equipo",
              render: (r) => {
                const marcaNombre =
                  r.marca?.nombre ||
                  (typeof r.marca === "string" ? r.marca : null) ||
                  marcaMap.get(String(r.marcaId))?.nombre;
                const modeloNombre =
                  r.modelo?.nombre ||
                  (typeof r.modelo === "string" ? r.modelo : null) ||
                  modeloMap.get(String(r.modeloId))?.nombre;
                return (
                  [r.descripcion, marcaNombre, modeloNombre]
                    .filter(Boolean)
                    .join(" · ") || "—"
                );
              },
            },
            {
              key: "categoria",
              label: "Categoría / Subcategoría",
              render: (r) => {
                const cat = resolveCategoriaDisplay(r, categoriaMap);
                if (!cat.label) return "—";
                if (cat.categoriaGeneral && cat.subcategoria) {
                  return (
                    <div>
                      <div className="font-medium">{cat.subcategoria}</div>
                      <div className="text-[11px] text-on-surface-variant">
                        {cat.categoriaGeneral}
                      </div>
                    </div>
                  );
                }
                return cat.label;
              },
            },
            {
              key: "estado",
              label: "Estado patrimonial",
              render: (r) => {
                const estado = r.estado || "DISPONIBLE";
                const label = ESTADO_BIEN_LABELS[estado] ?? estado;
                const badgeClass =
                  ESTADO_BIEN_BADGE_CLASSES[estado] ??
                  "border border-outline bg-surface-container text-on-surface-variant";
                return (
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                  >
                    {label}
                  </span>
                );
              },
            },
            {
              key: "ubicacion",
              label: "Ubicación",
              render: (r) => {
                const ub =
                  r.ubicacion || ubicacionMap.get(String(r.ubicacionId ?? ""));
                return (
                  ub?.nombre ||
                  (r.ubicacionId ? `Ubicación #${r.ubicacionId}` : "—")
                );
              },
            },
          ]}
          rows={bienes.data}
          loading={bienes.loading}
          renderActions={(r) => {
            const bId = getEntityId(r);
            const esBaja = r.estado === "BAJA";
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.BIEN));
            const bajaTooltip = esBaja
              ? "Bien dado de baja definitiva (solo lectura)"
              : undefined;
            const menuItems = [
              canEdit && {
                label: "Editar",
                disabled: esBaja,
                title: bajaTooltip,
                onClick: () => {
                  if (!esBaja) handleEditar(r);
                },
              },
              canEdit && {
                label: "Restaurar",
                disabled: esBaja,
                title: bajaTooltip,
                onClick: () => {
                  if (!esBaja) handleRestaurar(bId, r);
                },
              },
              canDelete && {
                label: "Eliminar",
                danger: true,
                disabled: esBaja,
                title: bajaTooltip,
                onClick: () => {
                  if (!esBaja) handleEliminar(bId, r);
                },
              },
            ];
            return (
              <>
                <Link
                  to={`/inventario/bienes/${bId}`}
                  className="whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Ver detalle
                </Link>
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={bienes.pagination}
          onPageChange={bienes.setPage}
          onLimitChange={bienes.setLimit}
          loading={bienes.loading}
        />
      </SectionCard>
    </div>
  );
}
