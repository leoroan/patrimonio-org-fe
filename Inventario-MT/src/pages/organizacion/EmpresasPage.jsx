// Gestión de empresas: listado general/activas, validación de CUIT, ciclo de vida y acceso al detalle raíz.
import { useState } from "react";
import { Link } from "react-router";
import { useEmpresa } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esCuitValido } from "@/domain";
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
import RowActionMenu from "@/components/base/RowActionMenu";
import TableToolbar from "@/components/base/TableToolbar";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  razonSocial: "",
  cuit: "",
  descripcion: "",
};

export function Component() {
  const { can } = useAuth();
  const empresa = useEmpresa({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const [modoFiltro, setModoFiltro] = useState("activas");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

  async function handleCambiarFiltro(modo) {
    setModoFiltro(modo);
    try {
      if (modo === "activas") await empresa.setFilters({ activo: true });
      else await empresa.setFilters({ activo: undefined });
    } catch {
      // El hook conserva el error para su visualización.
    }
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      razonSocial: row.razonSocial ?? "",
      cuit: row.cuit ?? "",
      descripcion: row.descripcion ?? "",
    });
    setFormError("");
    setShowForm(true);
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNueva() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.nombre.trim()) {
      setFormError("El nombre de la empresa es obligatorio.");
      return;
    }
    if (form.cuit.trim() && !esCuitValido(form.cuit)) {
      setFormError(
        "El CUIT debe respetar el formato XX-XXXXXXXX-X o 11 dígitos.",
      );
      return;
    }

    const payload = {
      nombre: form.nombre.trim(),
      ...(form.razonSocial.trim()
        ? { razonSocial: form.razonSocial.trim() }
        : {}),
      ...(form.cuit.trim() ? { cuit: form.cuit.trim() } : {}),
      ...(form.descripcion.trim()
        ? { descripcion: form.descripcion.trim() }
        : {}),
    };

    try {
      if (editId) await empresa.update(editId, payload);
      else await empresa.create(payload);
      handleLimpiar();
    } catch {
      // Error gestionado en el estado del hook.
    }
  }

  const columns = [
    {
      key: "nombre",
      label: "Nombre / Razón social",
      render: (row) => row.nombre || row.razonSocial || "—",
    },
    { key: "cuit", label: "CUIT", render: (row) => row.cuit || "—" },
    {
      key: "estado",
      label: "Estado",
      render: (row) => formatEstadoActivo(row),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Empresas"
        description="Administración de entidades organizacionales raíz y punto de entrada a direcciones, edificios y clasificador de bienes."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            {can(permiso(ACCIONES.CREAR, RECURSOS.EMPRESA)) && (
              <button
                type="button"
                onClick={handleNueva}
                className="rounded border border-transparent bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Nueva empresa
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCambiarFiltro("todas")}
              className={`rounded border px-3 py-1.5 text-xs ${
                modoFiltro === "todas"
                  ? "border-primary bg-primary-container text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => handleCambiarFiltro("activas")}
              className={`rounded border px-3 py-1.5 text-xs ${
                modoFiltro === "activas"
                  ? "border-primary bg-primary-container text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activas
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(empresa.error)} />
      {empresa.mutating && <LoadingSpinner label="Procesando empresas..." />}

      {(showForm || Boolean(editId)) &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.EMPRESA))
          : can(permiso(ACCIONES.CREAR, RECURSOS.EMPRESA))) && (
        <SectionCard
          title={editId ? `Editar empresa #${editId}` : "Nueva empresa"}
          subtitle="Validación previa de CUIT en cliente antes de enviar al servidor"
          focusKey={editId}
        >
        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span>Nombre *</span>
            <input
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Razón social</span>
            <input
              value={form.razonSocial}
              onChange={(e) =>
                setForm({ ...form, razonSocial: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>CUIT</span>
            <input
              value={form.cuit}
              placeholder="30-12345678-9"
              onChange={(e) => setForm({ ...form, cuit: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Descripción</span>
            <input
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
            />
          </label>
          <div className="flex items-center gap-2 md:col-span-4">
            <button
              type="submit"
              disabled={empresa.mutating || empresa.loading}
              className="inline-flex items-center gap-1.5 rounded border border-transparent bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {empresa.mutating && <ButtonSpinner />}
              <span>
                {empresa.mutating
                  ? "Guardando..."
                  : editId
                    ? "Guardar cambios"
                    : "Crear empresa"}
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

      <SectionCard title="Listado de empresas">
        <TableToolbar
          crud={empresa}
          searchFields={["nombre", "cuit", "razonSocial"]}
          searchPlaceholder="Buscar por nombre, razón social o CUIT..."
          sortOptions={[
            { value: "nombre", label: "Nombre" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="nombre"
        />
        <DataTable
          columns={columns}
          rows={empresa.data}
          loading={empresa.loading}
          emptyMessage="No se encontraron empresas registradas."
          actionsWidthClass="w-52"
          renderActions={(row) => {
            const id = getEntityId(row);
            const estaActivo = row.activo !== false;
            const estaEliminado = Boolean(row.deletedAt || row.eliminado);
            const menuItems = [
              can(permiso(ACCIONES.EDITAR, RECURSOS.EMPRESA)) && {
                label: "Editar",
                onClick: () => handleEditar(row),
              },
              can(permiso(ACCIONES.EDITAR, RECURSOS.EMPRESA)) &&
                !estaActivo &&
                !estaEliminado && {
                  label: "Activar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Activar empresa?",
                      confirmText: "Sí, activar",
                    });
                    if (!ok) return;
                    try {
                      await empresa.activar(id);
                      showSuccess("Empresa activada");
                    } catch (err) {
                      showError("Error al activar", extractErrorMessage(err));
                    }
                  },
                },
              can(permiso(ACCIONES.EDITAR, RECURSOS.EMPRESA)) &&
                estaActivo &&
                !estaEliminado && {
                  label: "Desactivar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Desactivar empresa?",
                      confirmText: "Sí, desactivar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await empresa.desactivar(id);
                      showSuccess("Empresa desactivada");
                    } catch (err) {
                      showError(
                        "Error al desactivar",
                        extractErrorMessage(err),
                      );
                    }
                  },
                },
              estaEliminado
                ? can(permiso(ACCIONES.EDITAR, RECURSOS.EMPRESA)) && {
                    label: "Restaurar",
                    onClick: async () => {
                      const ok = await confirmRestore("esta empresa");
                      if (!ok) return;
                      try {
                        await empresa.restaurar(id);
                        showSuccess("Empresa restaurada");
                      } catch (err) {
                        showError(
                          "Error al restaurar",
                          extractErrorMessage(err),
                        );
                      }
                    },
                  }
                : can(permiso(ACCIONES.BORRAR, RECURSOS.EMPRESA)) && {
                    label: "Eliminar",
                    danger: true,
                    onClick: async () => {
                      const ok = await confirmDelete("esta empresa");
                      if (!ok) return;
                      try {
                        await empresa.remove(id);
                        showSuccess("Empresa eliminada");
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
                <Link
                  to={`/organizacion/empresas/${id}`}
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
          pagination={empresa.pagination}
          onPageChange={empresa.setPage}
          onLimitChange={empresa.setLimit}
          loading={empresa.loading}
        />
      </SectionCard>
    </div>
  );
}
