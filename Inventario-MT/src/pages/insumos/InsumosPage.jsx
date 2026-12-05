// Catálogo de insumos y consumibles: gestión de alta, edición, tóners y compatibilidad con modelos.
import { useMemo, useState } from "react";
import {
  useCategoriaBien,
  useCompatibilidadModeloInsumo,
  useInsumo,
  useMarca,
  useModelo,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_IMPRESION_BADGE_CLASSES,
  TIPO_IMPRESION_LABELS,
  TIPO_IMPRESION_OPTIONS,
  TIPO_INSUMO_BADGE_CLASSES,
  TIPO_INSUMO_LABELS,
  TIPO_INSUMO_OPTIONS,
} from "@/domain";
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
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  codigo: "",
  nombre: "",
  descripcion: "",
  categoriaBienId: "",
  marcaId: "",
  modeloId: "",
  unidadMedida: "UNIDAD",
  tipoInsumo: "GENERAL",
  tipoImpresion: "",
  colorToner: "",
  esGenerico: false,
  stockMinimo: 0,
  activo: true,
};

const INITIAL_COMPAT_FORM = {
  modeloId: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const insumos = useInsumo({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const categorias = useCategoriaBien({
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
  const compatibilidades = useCompatibilidadModeloInsumo({ autoFetch: false });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [filtroVista, setFiltroVista] = useState("activos");

  const [selectedInsumo, setSelectedInsumo] = useState(null);
  const [compatForm, setCompatForm] = useState(INITIAL_COMPAT_FORM);
  const [compatError, setCompatError] = useState("");

  const modelosFiltrados = useMemo(() => {
    if (!form.marcaId) return modelos.data;
    return modelos.data.filter(
      (m) => String(m.marcaId ?? m.marca?.id ?? "") === String(form.marcaId),
    );
  }, [modelos.data, form.marcaId]);

  const categoriasOptions = useMemo(
    () =>
      categorias.data.map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Categoría #${getEntityId(c)}`,
      })),
    [categorias.data],
  );

  const marcasOptions = useMemo(
    () =>
      marcas.data.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas.data],
  );

  const modelosFiltradosOptions = useMemo(
    () =>
      modelosFiltrados.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Modelo #${getEntityId(m)}`,
      })),
    [modelosFiltrados],
  );

  const modelosCompatOptions = useMemo(
    () =>
      modelos.data.map((m) => {
        const mId = getEntityId(m);
        const marcaNombre =
          m.marca?.nombre ||
          marcas.data.find(
            (ma) => String(getEntityId(ma)) === String(m.marcaId),
          )?.nombre;
        return {
          value: String(mId),
          label: marcaNombre ? `${marcaNombre} ${m.nombre}` : m.nombre || `#${mId}`,
        };
      }),
    [modelos.data, marcas.data],
  );

  const esToner = form.tipoInsumo === "TONER_CARTUCHO";

  function handleMarcaChange(marcaId) {
    setForm((prev) => {
      const modeloActual = modelos.data.find(
        (m) => String(getEntityId(m)) === String(prev.modeloId),
      );
      const pertenece =
        !marcaId ||
        !modeloActual ||
        String(modeloActual.marcaId ?? modeloActual.marca?.id ?? "") ===
          String(marcaId);
      return {
        ...prev,
        marcaId,
        modeloId: pertenece ? prev.modeloId : "",
      };
    });
  }

  function handleTipoInsumoChange(tipoInsumo) {
    setForm((prev) => ({
      ...prev,
      tipoInsumo,
      ...(tipoInsumo !== "TONER_CARTUCHO"
        ? { tipoImpresion: "", colorToner: "" }
        : {}),
    }));
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevoInsumo() {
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
      codigo: row.codigo ?? "",
      nombre: row.nombre ?? "",
      descripcion: row.descripcion ?? "",
      categoriaBienId: String(row.categoriaBienId ?? ""),
      marcaId: String(row.marcaId ?? row.modelo?.marcaId ?? ""),
      modeloId: String(row.modeloId ?? ""),
      unidadMedida: row.unidadMedida || "UNIDAD",
      tipoInsumo: row.tipoInsumo || "GENERAL",
      tipoImpresion: row.tipoImpresion ?? "",
      colorToner: row.colorToner ?? "",
      esGenerico: Boolean(row.esGenerico),
      stockMinimo: Number(row.stockMinimo ?? 0),
      activo: row.activo !== false,
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const codigo = form.codigo.trim().toUpperCase();
    const nombre = form.nombre.trim();
    if (!codigo || !nombre) {
      setFormError("Código y nombre son obligatorios.");
      return;
    }

    const stockMinimo = Number(form.stockMinimo);
    if (Number.isNaN(stockMinimo) || stockMinimo < 0) {
      setFormError("El stock mínimo debe ser un número mayor o igual a 0.");
      return;
    }

    if (esToner && !form.tipoImpresion) {
      setFormError(
        "El tipo de impresión es obligatorio para insumos de tipo Tóner / Cartucho.",
      );
      return;
    }

    const payload = {
      codigo,
      nombre,
      ...(form.descripcion.trim()
        ? { descripcion: form.descripcion.trim() }
        : { descripcion: null }),
      categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
      marcaId: form.marcaId ? Number(form.marcaId) || form.marcaId : null,
      modeloId: form.modeloId ? Number(form.modeloId) || form.modeloId : null,
      unidadMedida: form.unidadMedida.trim() || "UNIDAD",
      tipoInsumo: form.tipoInsumo,
      tipoImpresion: esToner ? form.tipoImpresion : null,
      colorToner: esToner && form.colorToner.trim()
        ? form.colorToner.trim()
        : null,
      esGenerico: Boolean(form.esGenerico),
      stockMinimo,
      activo: Boolean(form.activo),
    };

    try {
      if (editId) await insumos.update(editId, payload);
      else await insumos.create(payload);
      showSuccess(
        editId
          ? "Insumo actualizado correctamente"
          : "Insumo creado correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar insumo", extractErrorMessage(err));
    }
  }

  function handleFiltroVista(vista) {
    setFiltroVista(vista);
    if (vista === "todos") {
      insumos
        .setFilters({ activo: undefined, tipoInsumo: undefined })
        .catch(() => {});
    } else if (vista === "toners") {
      insumos
        .setFilters({ activo: undefined, tipoInsumo: "TONER_CARTUCHO" })
        .catch(() => {});
    } else {
      insumos
        .setFilters({ activo: true, tipoInsumo: undefined })
        .catch(() => {});
    }
  }

  async function handleActivar(id) {
    const ok = await confirmAction({
      title: "¿Activar insumo?",
      text: "Se habilitará este insumo en el catálogo operativo.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await insumos.activar(id);
      showSuccess("Insumo activado correctamente");
    } catch (err) {
      showError("Error al activar insumo", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(id) {
    const ok = await confirmAction({
      title: "¿Desactivar insumo?",
      text: "Se deshabilitará este insumo del catálogo activo.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await insumos.desactivar(id);
      showSuccess("Insumo desactivado correctamente");
    } catch (err) {
      showError("Error al desactivar insumo", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("este insumo");
    if (!ok) return;
    try {
      await insumos.remove(id);
      if (selectedInsumo && String(getEntityId(selectedInsumo)) === String(id)) {
        setSelectedInsumo(null);
      }
      showSuccess("Insumo eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar insumo", extractErrorMessage(err));
    }
  }

  async function handleVerCompatibilidades(row) {
    setSelectedInsumo(row);
    setCompatForm(INITIAL_COMPAT_FORM);
    setCompatError("");
    try {
      await compatibilidades.fetchPorInsumo(getEntityId(row));
    } catch (err) {
      setCompatError(extractErrorMessage(err));
    }
  }

  async function handleAgregarCompatibilidad(event) {
    event.preventDefault();
    if (!selectedInsumo) return;
    setCompatError("");

    if (!compatForm.modeloId) {
      setCompatError("Debe seleccionar un modelo compatible.");
      return;
    }

    const insumoId = getEntityId(selectedInsumo);
    const payload = {
      insumoId: Number(insumoId) || insumoId,
      modeloId: Number(compatForm.modeloId) || compatForm.modeloId,
      ...(compatForm.observaciones.trim()
        ? { observaciones: compatForm.observaciones.trim() }
        : {}),
    };

    try {
      await compatibilidades.create(payload);
      showSuccess("Compatibilidad agregada correctamente");
      setCompatForm(INITIAL_COMPAT_FORM);
      await compatibilidades.fetchPorInsumo(insumoId);
    } catch (err) {
      showError("Error al agregar compatibilidad", extractErrorMessage(err));
    }
  }

  async function handleEliminarCompatibilidad(id) {
    const ok = await confirmDelete("esta compatibilidad");
    if (!ok) return;
    try {
      await compatibilidades.remove(id);
      showSuccess("Compatibilidad eliminada correctamente");
    } catch (err) {
      showError("Error al eliminar compatibilidad", extractErrorMessage(err));
    }
  }

  function getCategoriaNombre(row) {
    if (row.categoriaBien?.nombre) return row.categoriaBien.nombre;
    const found = categorias.data.find(
      (c) => String(getEntityId(c)) === String(row.categoriaBienId),
    );
    return found?.nombre || (row.categoriaBienId ? `#${row.categoriaBienId}` : "—");
  }

  function getModeloLabel(modeloId, modeloObj) {
    if (modeloObj?.nombre) {
      const marcaNombre = modeloObj.marca?.nombre;
      return marcaNombre ? `${marcaNombre} ${modeloObj.nombre}` : modeloObj.nombre;
    }
    const found = modelos.data.find(
      (m) => String(getEntityId(m)) === String(modeloId),
    );
    if (!found) return modeloId ? `#${modeloId}` : "—";
    const marca = marcas.data.find(
      (ma) => String(getEntityId(ma)) === String(found.marcaId),
    );
    return marca?.nombre ? `${marca.nombre} ${found.nombre}` : found.nombre;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title="Insumos y Consumibles"
        description="Catálogo de insumos, tóners y consumibles con control de stock mínimo y compatibilidad con modelos."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => handleFiltroVista("todos")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "todos"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => handleFiltroVista("activos")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "activos"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
            <button
              type="button"
              onClick={() => handleFiltroVista("toners")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "toners"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Solo tóners
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(insumos.error)} />
      {insumos.mutating && <LoadingSpinner label="Actualizando insumos..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.INSUMO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.INSUMO))) && (
        <SectionCard
          title={editId ? `Editar insumo #${editId}` : "Nuevo insumo"}
          focusKey={editId || "nuevo-insumo"}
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
              placeholder="Código *"
              value={form.codigo}
              onChange={(e) =>
                setForm({ ...form, codigo: e.target.value.toUpperCase() })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs uppercase"
              required
            />
            <input
              placeholder="Nombre *"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <SearchableSelect
              value={form.categoriaBienId}
              onChange={(val) =>
                setForm({ ...form, categoriaBienId: val })
              }
              options={categoriasOptions}
              placeholder="Categoría de bien *"
              emptyMessage="Sin categorías coincidentes"
              required
            />
            <select
              value={form.tipoInsumo}
              onChange={(e) => handleTipoInsumoChange(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              {TIPO_INSUMO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <SearchableSelect
              value={form.marcaId}
              onChange={(val) => handleMarcaChange(val)}
              options={marcasOptions}
              placeholder="Marca (opcional)"
              emptyMessage="Sin marcas coincidentes"
            />
            <SearchableSelect
              value={form.modeloId}
              onChange={(val) => setForm({ ...form, modeloId: val })}
              options={modelosFiltradosOptions}
              placeholder="Modelo (opcional)"
              emptyMessage="Sin modelos coincidentes"
            />
            <input
              placeholder="Unidad de medida"
              value={form.unidadMedida}
              onChange={(e) =>
                setForm({ ...form, unidadMedida: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              type="number"
              min={0}
              placeholder="Stock mínimo"
              value={form.stockMinimo}
              onChange={(e) =>
                setForm({ ...form, stockMinimo: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />

            {esToner && (
              <>
                <select
                  value={form.tipoImpresion}
                  onChange={(e) =>
                    setForm({ ...form, tipoImpresion: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  required
                >
                  <option value="">Tipo de impresión *</option>
                  {TIPO_IMPRESION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Color de tóner (opcional, ej: Negro, Cian)"
                  value={form.colorToner}
                  onChange={(e) =>
                    setForm({ ...form, colorToner: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
              </>
            )}

            <input
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
            />

            <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={form.esGenerico}
                onChange={(e) =>
                  setForm({ ...form, esGenerico: e.target.checked })
                }
              />
              Es genérico
            </label>
            <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              />
              Activo
            </label>

            <div className="flex items-center gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={insumos.mutating}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {insumos.mutating && <ButtonSpinner />}
                <span>
                  {insumos.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear insumo"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLimpiar}
                className="h-9 rounded border border-outline bg-surface px-3 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Listado de insumos"
        subtitle={`${insumos.pagination?.total ?? insumos.data.length} registros`}
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.INSUMO)) ? (
            <button
              type="button"
              onClick={handleNuevoInsumo}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo insumo"}
            </button>
          ) : null
        }
      >
        <DataTable
          rows={insumos.data}
          loading={insumos.loading}
          emptyMessage="No hay insumos registrados para el filtro seleccionado."
          columns={[
            {
              key: "codigo",
              header: "Código",
              render: (r) => (
                <span className="font-mono text-xs font-semibold">
                  {r.codigo || "—"}
                </span>
              ),
            },
            {
              key: "nombre",
              header: "Insumo",
              render: (r) => (
                <div>
                  <div className="font-medium">{r.nombre || "—"}</div>
                  {r.descripcion && (
                    <div className="text-[11px] text-on-surface-variant">
                      {r.descripcion}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "tipoInsumo",
              header: "Tipo",
              render: (r) => (
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TIPO_INSUMO_BADGE_CLASSES[r.tipoInsumo] ||
                      "border border-outline bg-surface-container text-on-surface"
                    }`}
                  >
                    {TIPO_INSUMO_LABELS[r.tipoInsumo] || r.tipoInsumo || "—"}
                  </span>
                  {r.tipoImpresion && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        TIPO_IMPRESION_BADGE_CLASSES[r.tipoImpresion] ||
                        "border border-outline bg-surface-container text-on-surface"
                      }`}
                    >
                      {TIPO_IMPRESION_LABELS[r.tipoImpresion] || r.tipoImpresion}
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: "categoriaBienId",
              header: "Categoría",
              render: (r) => getCategoriaNombre(r),
            },
            {
              key: "stockMinimo",
              header: "Stock mín.",
              render: (r) =>
                `${r.stockMinimo ?? 0} ${r.unidadMedida || "UNIDAD"}`,
            },
            {
              key: "activo",
              header: "Estado",
              render: (r) => formatEstadoActivo(r.activo),
            },
            {
              key: "acciones",
              header: "Acciones",
              render: (r) => {
                const id = getEntityId(r);
                return (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerCompatibilidades(r)}
                      className="text-xs font-medium text-secondary hover:underline"
                    >
                      Compatibilidades
                    </button>
                    {can(permiso(ACCIONES.EDITAR, RECURSOS.INSUMO)) && (
                      <button
                        type="button"
                        onClick={() => handleEditar(r)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Editar
                      </button>
                    )}
                    {can(permiso(ACCIONES.EDITAR, RECURSOS.INSUMO)) &&
                      (r.activo === false ? (
                        <button
                          type="button"
                          onClick={() => handleActivar(id)}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Activar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDesactivar(id)}
                          className="text-xs font-medium text-on-surface-variant hover:underline"
                        >
                          Desactivar
                        </button>
                      ))}
                    {can(permiso(ACCIONES.BORRAR, RECURSOS.INSUMO)) && (
                      <button
                        type="button"
                        onClick={() => handleEliminar(id)}
                        className="text-xs font-medium text-error hover:underline"
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
        <Pagination
          pagination={insumos.pagination}
          onPageChange={insumos.setPage}
          onLimitChange={insumos.setLimit}
          loading={insumos.loading}
        />
      </SectionCard>

      {selectedInsumo && (
        <SectionCard
          title={`Compatibilidades de ${selectedInsumo.codigo} — ${selectedInsumo.nombre}`}
          subtitle={`${compatibilidades.data.length} modelos compatibles`}
          focusKey={selectedInsumo.id ?? selectedInsumo.codigo}
          actions={
            <button
              type="button"
              onClick={() => setSelectedInsumo(null)}
              className="rounded border border-outline bg-surface px-3 py-1 text-xs"
            >
              Cerrar panel
            </button>
          }
        >
          <div className="space-y-4">
            <ErrorMessage
              message={compatError || extractErrorMessage(compatibilidades.error)}
            />
            {compatibilidades.loading && (
              <LoadingSpinner label="Cargando compatibilidades..." />
            )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.COMPATIBILIDAD_MODELO_INSUMO)) && (
              <form
                onSubmit={handleAgregarCompatibilidad}
                className="grid gap-3 md:grid-cols-4"
              >
                <SearchableSelect
                  value={compatForm.modeloId}
                  onChange={(val) =>
                    setCompatForm({ ...compatForm, modeloId: val })
                  }
                  options={modelosCompatOptions}
                  placeholder="Seleccionar modelo *"
                  emptyMessage="Sin modelos coincidentes"
                  required
                />
                <input
                  placeholder="Observaciones (opcional)"
                  value={compatForm.observaciones}
                  onChange={(e) =>
                    setCompatForm({
                      ...compatForm,
                      observaciones: e.target.value,
                    })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
                />
                <button
                  type="submit"
                  className="h-9 rounded bg-primary px-4 text-xs font-semibold text-on-primary"
                >
                  Agregar compatibilidad
                </button>
              </form>
            )}

            <DataTable
              rows={compatibilidades.data}
            loading={compatibilidades.loading}
              emptyMessage="Este insumo aún no tiene modelos compatibles asociados."
              columns={[
                {
                  key: "modeloId",
                  header: "Modelo compatible",
                  render: (c) => getModeloLabel(c.modeloId, c.modelo),
                },
                {
                  key: "observaciones",
                  header: "Observaciones",
                  render: (c) => c.observaciones || "—",
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (c) =>
                    can(permiso(ACCIONES.BORRAR, RECURSOS.COMPATIBILIDAD_MODELO_INSUMO)) ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleEliminarCompatibilidad(getEntityId(c))
                        }
                        className="text-xs font-medium text-error hover:underline"
                      >
                        Quitar
                      </button>
                    ) : (
                      "—"
                    ),
                },
              ]}
            />
            <Pagination
              size="small"
              pagination={compatibilidades.pagination}
              onPageChange={compatibilidades.setPage}
              loading={compatibilidades.loading}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
