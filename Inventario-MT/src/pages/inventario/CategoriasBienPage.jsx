// Clasificador jerárquico de categorías de bien: distingue categoría general y subcategoría/tipo.
import { useState } from "react";
import { useCategoriaBien, useEmpresa } from "@/hooks";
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
  confirmDelete,
  confirmRestore,
  confirmAction,
  showSuccess,
  showError,
} from "../../utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  codigo: "",
  descripcion: "",
  empresaId: "",
  categoriaPadreId: "",
};

export function Component() {
  const { can } = useAuth();
  const categorias = useCategoriaBien({ autoFetch: true });
  const empresas = useEmpresa({ autoFetch: true });

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedCat, setSelectedCat] = useState(null);
  const [subNombre, setSubNombre] = useState("");

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      descripcion: row.descripcion ?? "",
      empresaId: String(row.empresaId ?? ""),
      categoriaPadreId: String(row.categoriaPadreId ?? ""),
    });
    setFormError("");
  }

  function handleSeleccionar(row) {
    const cId = getEntityId(row);
    setSelectedCat(row);
    categorias.fetchEstructura(cId).catch(() => {});
    categorias.fetchDependencias(cId).catch(() => {});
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
      showSuccess(
        editId
          ? "Categoría actualizada correctamente"
          : "Categoría creada correctamente",
      );
      setEditId(null);
      setForm(INITIAL_FORM);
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

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario"
        title="Categorías y subcategorías de bien"
        description="Clasificador jerárquico: sin categoriaPadreId actúa como Categoría General; con categoriaPadreId actúa como Subcategoría / Tipo de Bien."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => categorias.fetchAll().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => categorias.fetchActivas().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Solo activas
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(categorias.error)} />
      {categorias.loading && <LoadingSpinner label="Actualizando clasificador..." />}

      {(editId ? can("editar") : can("crear")) && (
        <SectionCard
          title={editId ? `Editar categoría #${editId}` : "Nueva categoría o subcategoría"}
        >
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-5">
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
            value={form.empresaId}
            onChange={(e) => setForm({ ...form, empresaId: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Empresa</option>
            {empresas.data.map((emp) => {
              const eId = getEntityId(emp);
              return (
                <option key={eId} value={eId}>
                  {emp.nombre || emp.razonSocial || `#${eId}`}
                </option>
              );
            })}
          </select>
          <select
            value={form.categoriaPadreId}
            onChange={(e) =>
              setForm({ ...form, categoriaPadreId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Categoría general (sin padre)</option>
            {categorias.data.map((cat) => {
              const cId = getEntityId(cat);
              return (
                <option key={cId} value={cId}>
                  {cat.nombre} (#{cId})
                </option>
              );
            })}
          </select>
          <div className="flex gap-2 md:col-span-5">
            <button
              type="submit"
              disabled={categorias.mutating || categorias.loading}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {editId ? "Guardar cambios" : "Crear categoría"}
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

      <SectionCard title="Listado de categorías">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            { key: "nombre", label: "Nombre" },
            {
              key: "nivel",
              label: "Jerarquía",
              render: (r) =>
                r.categoriaPadreId
                  ? `Subcategoría / Tipo (padre #${r.categoriaPadreId})`
                  : "Categoría General",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={categorias.data}
          renderActions={(r) => {
            const cId = getEntityId(r);
            return (
              <>
                <button
                  type="button"
                  onClick={() => handleSeleccionar(r)}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Subcategorías / árbol
                </button>
                {can("editar") && (
                  <button
                    type="button"
                    onClick={() => handleEditar(r)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                {can("borrar") && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleActivar(cId)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Activar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDesactivar(cId)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Desactivar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestaurar(cId)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminar(cId)}
                      className="rounded border border-error px-2 py-1 text-xs text-error"
                    >
                      Eliminar
                    </button>
                  </>
                )}
              </>
            );
          }}
        />
      </SectionCard>

      {selectedCat && (
        <SectionCard
          title={`Detalle jerárquico: ${selectedCat.nombre} (#${getEntityId(selectedCat)})`}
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
          {can("crear") && (
            <form
              onSubmit={async (e) => {
              e.preventDefault();
              if (!subNombre.trim()) return;
              try {
                await categorias.crearSubcategoria(getEntityId(selectedCat), {
                  nombre: subNombre.trim(),
                });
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
          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <JsonPreview label="Estructura" data={categorias.estructura} />
            <JsonPreview label="Dependencias" data={categorias.dependencias} />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
