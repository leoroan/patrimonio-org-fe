// Padrón de bienes patrimoniales: alta con atributosEspecificos JSON, disponibilidad y acceso a ficha 360°.
import { useState } from "react";
import { Link } from "react-router";
import { useBien, useCategoriaBien, useUbicacion } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import {
  extractErrorMessage,
  getEntityId,
  parsePlainJsonObject,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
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
  marca: "",
  modelo: "",
  numeroSerie: "",
  categoriaBienId: "",
  ubicacionId: "",
  atributosEspecificosText: "",
};

export function Component() {
  const { can } = useAuth();
  const bienes = useBien({ autoFetch: true });
  const categorias = useCategoriaBien({ autoFetch: true });
  const ubicaciones = useUbicacion({ autoFetch: true });

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      numeroPatrimonio: row.numeroPatrimonio ?? "",
      mtEquipo: row.mtEquipo ?? "",
      descripcion: row.descripcion ?? row.nombre ?? "",
      marca: row.marca ?? "",
      modelo: row.modelo ?? "",
      numeroSerie: row.numeroSerie ?? "",
      categoriaBienId: String(row.categoriaBienId ?? ""),
      ubicacionId: String(row.ubicacionId ?? ""),
      atributosEspecificosText: row.atributosEspecificos
        ? JSON.stringify(row.atributosEspecificos, null, 2)
        : "",
    });
    setFormError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const parsedJson = parsePlainJsonObject(form.atributosEspecificosText);
    if (!parsedJson.ok) {
      setFormError(parsedJson.error);
      return;
    }

    const payload = {
      numeroPatrimonio: form.numeroPatrimonio.trim(),
      descripcion: form.descripcion.trim(),
      ...(form.mtEquipo.trim() ? { mtEquipo: form.mtEquipo.trim() } : {}),
      ...(form.marca.trim() ? { marca: form.marca.trim() } : {}),
      ...(form.modelo.trim() ? { modelo: form.modelo.trim() } : {}),
      ...(form.numeroSerie.trim()
        ? { numeroSerie: form.numeroSerie.trim() }
        : {}),
      categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
      ...(form.ubicacionId
        ? { ubicacionId: Number(form.ubicacionId) || form.ubicacionId }
        : {}),
      ...(parsedJson.value !== undefined
        ? { atributosEspecificos: parsedJson.value }
        : {}),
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
        description="Padrón general de activos inventariables con identificadores institucionales, atributos específicos JSON y acceso a la ficha 360°."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => bienes.fetchAll().catch(() => {})}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => bienes.fetchDisponibles().catch(() => {})}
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

      {(editId ? can("editar") : can("crear")) && (
        <SectionCard
          title={editId ? `Editar bien #${editId}` : "Alta de bien patrimonial"}
          subtitle="Valida que atributosEspecificos sea un objeto JSON clave-valor"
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
          <input
            placeholder="Marca"
            value={form.marca}
            onChange={(e) => setForm({ ...form, marca: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Modelo"
            value={form.modelo}
            onChange={(e) => setForm({ ...form, modelo: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Número de serie"
            value={form.numeroSerie}
            onChange={(e) => setForm({ ...form, numeroSerie: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <select
            value={form.categoriaBienId}
            onChange={(e) =>
              setForm({ ...form, categoriaBienId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            required
          >
            <option value="">Categoría de bien *</option>
            {categorias.data.map((c) => {
              const cId = getEntityId(c);
              return (
                <option key={cId} value={cId}>
                  {c.nombre} (#{cId})
                </option>
              );
            })}
          </select>
          <select
            value={form.ubicacionId}
            onChange={(e) => setForm({ ...form, ubicacionId: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Ubicación actual (opcional)</option>
            {ubicaciones.data.map((u) => {
              const uId = getEntityId(u);
              return (
                <option key={uId} value={uId}>
                  {u.nombre} ({u.tipo} #{uId})
                </option>
              );
            })}
          </select>
          <label className="space-y-1 text-xs md:col-span-4">
            <span>Atributos específicos (objeto JSON opcional)</span>
            <textarea
              rows={2}
              placeholder='{"procesador": "i7", "memoriaRamGb": 16}'
              value={form.atributosEspecificosText}
              onChange={(e) =>
                setForm({ ...form, atributosEspecificosText: e.target.value })
              }
              className="w-full rounded border border-outline bg-surface p-2 font-mono text-xs"
            />
          </label>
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
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            {
              key: "numeroPatrimonio",
              label: "N.º Patrimonio",
              render: (r) => r.numeroPatrimonio || "—",
            },
            {
              key: "descripcion",
              label: "Descripción / Equipo",
              render: (r) =>
                [r.descripcion, r.marca, r.modelo].filter(Boolean).join(" · ") ||
                "—",
            },
            {
              key: "estado",
              label: "Estado patrimonial",
              render: (r) => r.estado || "DISPONIBLE",
            },
            {
              key: "ubicacionId",
              label: "Ubicación ID",
              render: (r) => r.ubicacionId ?? "—",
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
                      onClick={() => handleRestaurar(bId)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminar(bId)}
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
    </div>
  );
}
