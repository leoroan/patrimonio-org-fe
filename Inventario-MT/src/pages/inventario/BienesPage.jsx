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
import {
  extractErrorMessage,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import KeyValueEditor from "@/components/base/KeyValueEditor";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmDelete,
  confirmRestore,
  showSuccess,
  showError,
} from "../../utils/alerts";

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
  const ordenesCompra = useOrdenCompra({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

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
        (c) => String(c.categoriaPadreId ?? "") === String(form.categoriaGeneralId),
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

  function handleEditar(row) {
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
        editId ? "Bien actualizado correctamente" : "Bien registrado correctamente",
      );
      setEditId(null);
      setForm(INITIAL_FORM);
    } catch (err) {
      showError("Error al guardar bien", extractErrorMessage(err));
    }
  }

  async function handleRestaurar(bId) {
    const ok = await confirmRestore("este bien");
    if (!ok) return;
    try {
      await bienes.restaurar(bId);
      showSuccess("Bien restaurado correctamente");
    } catch (err) {
      showError("Error al restaurar bien", extractErrorMessage(err));
    }
  }

  async function handleEliminar(bId) {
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
      {bienes.loading && <LoadingSpinner label="Consultando bienes..." />}

      {(editId
        ? can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN))
        : can(permiso(ACCIONES.CREAR, RECURSOS.BIEN))) && (
        <SectionCard
          title={editId ? `Editar bien #${editId}` : "Alta de bien patrimonial"}
          subtitle="Completá los datos del activo y agregá atributos técnicos opcionales si corresponde."
          focusKey={editId}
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
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            required
          />
          <select
            value={form.marcaId}
            onChange={(e) => handleMarcaChange(e.target.value)}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Marca (opcional)</option>
            {marcas.data.map((m) => {
              const mId = getEntityId(m);
              return (
                <option key={mId} value={mId}>
                  {m.nombre}
                </option>
              );
            })}
          </select>
          <select
            value={form.modeloId}
            onChange={(e) => handleModeloChange(e.target.value)}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Modelo (opcional)</option>
            {modelosFiltrados.map((m) => {
              const mId = getEntityId(m);
              return (
                <option key={mId} value={mId}>
                  {m.nombre}
                </option>
              );
            })}
          </select>
          <input
            placeholder="Número de serie"
            value={form.numeroSerie}
            onChange={(e) => setForm({ ...form, numeroSerie: e.target.value })}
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
          <select
            value={form.ordenCompraId}
            onChange={(e) =>
              setForm({ ...form, ordenCompraId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Orden de compra (opcional)</option>
            {ordenesCompra.data.map((oc) => {
              const ocId = getEntityId(oc);
              const extra = [
                oc.proveedor?.razonSocial,
                oc.estado,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <option key={ocId} value={ocId}>
                  {oc.numero || `#${ocId}`}
                  {extra ? ` (${extra})` : ""}
                </option>
              );
            })}
          </select>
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
            onChange={(val) => setForm({ ...form, atributosEspecificos: val })}
            keyPlaceholder="Ej: Procesador, RAM, Disco"
            valuePlaceholder="Ej: Intel i7, 16GB, 512GB SSD"
            notesPlaceholder="Notas o descripción libre del bien (opcional)"
            className="md:col-span-4"
          />
          <div className="flex gap-2 md:col-span-4">
            <button
              type="submit"
              disabled={bienes.mutating || bienes.loading}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {editId ? "Guardar bien" : "Registrar bien"}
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

      <SectionCard title="Listado de bienes">
        <DataTable
          columns={[
            {
              key: "numeroPatrimonio",
              label: "N.º Patrimonio",
              render: (r) => r.numeroPatrimonio || "—",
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
              key: "estado",
              label: "Estado patrimonial",
              render: (r) => r.estado || "DISPONIBLE",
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
          renderActions={(r) => {
            const bId = getEntityId(r);
            return (
              <>
                <Link
                  to={`/inventario/bienes/${bId}`}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Ficha 360°
                </Link>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEditar(r)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestaurar(bId)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Restaurar
                    </button>
                  </>
                )}
                {can(permiso(ACCIONES.BORRAR, RECURSOS.BIEN)) && (
                  <button
                    type="button"
                    onClick={() => handleEliminar(bId)}
                    className="rounded border border-error px-2 py-1 text-xs text-error"
                  >
                    Eliminar
                  </button>
                )}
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
