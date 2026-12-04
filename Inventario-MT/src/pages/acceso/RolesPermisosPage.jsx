// Administración de roles, catálogo de permisos y matriz N:N RolPermiso.
import { useMemo, useState } from "react";
import { usePermiso, useRol, useRolPermiso } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatBooleanFlag,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import JsonPreview from "@/components/base/JsonPreview";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "../../utils/alerts";

export function Component() {
  const { can } = useAuth();
  const roles = useRol({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const permisos = usePermiso({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const permisosCatalogo = usePermiso({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const rolPermisos = useRolPermiso({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [rolForm, setRolForm] = useState({ nombre: "", descripcion: "" });
  const [permForm, setPermForm] = useState({
    nombre: "",
    accion: "",
    descripcion: "",
    puedeVer: true,
  });
  const [accionFiltro, setAccionFiltro] = useState("");
  const [selectedRol, setSelectedRol] = useState(null);
  const [permisoAsignarId, setPermisoAsignarId] = useState("");

  const selRolId = getEntityId(selectedRol);
  const permisosDelRol = rolPermisos.data.filter(
    (rp) => String(rp.rolId) === String(selRolId),
  );

  const permisosOptions = useMemo(
    () =>
      permisosCatalogo.data.map((p) => {
        const pId = getEntityId(p);
        return {
          value: String(pId),
          label: p.accion || p.nombre || `Permiso #${pId}`,
          sublabel: `#${pId}`,
        };
      }),
    [permisosCatalogo.data],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Acceso y auditoría"
        title="Roles, permisos y matriz de autorización"
        description="Gestión de perfiles de acceso (Rol), acciones atómicas en minúsculas (Permiso) y vinculación N:N (RolPermiso sin operación update)."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage
        message={extractErrorMessage(
          roles.error || permisos.error || rolPermisos.error,
        )}
      />
      {(roles.loading || permisos.loading) && (
        <LoadingSpinner label="Actualizando roles y permisos..." />
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <SectionCard
          title="Roles del sistema"
          actions={
            <>
              <button
                type="button"
                onClick={() => roles.setFilters({ activo: undefined })}
                className={`rounded border px-2 py-1 text-xs ${
                  roles.params.activo === undefined
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => roles.setFilters({ activo: true })}
                className={`rounded border px-2 py-1 text-xs ${
                  roles.params.activo === true
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                Activos
              </button>
            </>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.ROL)) && (
            <form
              onSubmit={(e) => {
              e.preventDefault();
              roles
                .create({
                  nombre: rolForm.nombre.trim(),
                  ...(rolForm.descripcion.trim()
                    ? { descripcion: rolForm.descripcion.trim() }
                    : {}),
                })
                .then(() => {
                  setRolForm({ nombre: "", descripcion: "" });
                  showSuccess("Rol creado");
                })
                .catch((err) =>
                  showError("Error al crear rol", extractErrorMessage(err)),
                );
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              placeholder="Nombre del rol *"
              value={rolForm.nombre}
              onChange={(e) =>
                setRolForm({ ...rolForm, nombre: e.target.value })
              }
              className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Descripción"
              value={rolForm.descripcion}
              onChange={(e) =>
                setRolForm({ ...rolForm, descripcion: e.target.value })
              }
              className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              disabled={roles.mutating}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Crear rol
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "nombre", label: "Rol" },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={roles.data}
            renderActions={(r) => {
              const rId = getEntityId(r);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRol(r);
                      roles.fetchDependencias(rId).catch(() => {});
                    }}
                    className="rounded border border-primary px-2 py-1 text-xs text-primary"
                  >
                    Permisos
                  </button>
                  {can(permiso(ACCIONES.EDITAR, RECURSOS.ROL)) && (
                    <>
                      {r.activo !== false ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: "¿Desactivar rol?",
                              text: `Se desactivará el rol "${r.nombre}".`,
                              confirmText: "Sí, desactivar",
                              icon: "warning",
                              danger: true,
                            });
                            if (!ok) return;
                            try {
                              await roles.desactivar(rId);
                              showSuccess("Rol desactivado");
                            } catch (err) {
                              showError(
                                "Error al desactivar rol",
                                extractErrorMessage(err),
                              );
                            }
                          }}
                          className="rounded border border-outline px-2 py-1 text-xs"
                        >
                          Desactivar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: "¿Activar rol?",
                              text: `Se activará el rol "${r.nombre}".`,
                              confirmText: "Sí, activar",
                            });
                            if (!ok) return;
                            try {
                              await roles.activar(rId);
                              showSuccess("Rol activado");
                            } catch (err) {
                              showError(
                                "Error al activar rol",
                                extractErrorMessage(err),
                              );
                            }
                          }}
                          className="rounded border border-outline px-2 py-1 text-xs"
                        >
                          Activar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmRestore(`el rol "${r.nombre}"`);
                          if (!ok) return;
                          try {
                            await roles.restaurar(rId);
                            showSuccess("Rol restaurado");
                          } catch (err) {
                            showError(
                              "Error al restaurar rol",
                              extractErrorMessage(err),
                            );
                          }
                        }}
                        className="rounded border border-outline px-2 py-1 text-xs"
                      >
                        Restaurar
                      </button>
                    </>
                  )}
                  {can(permiso(ACCIONES.BORRAR, RECURSOS.ROL)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDelete(`el rol "${r.nombre}"`);
                        if (!ok) return;
                        try {
                          await roles.remove(rId);
                          showSuccess("Rol eliminado");
                        } catch (err) {
                          showError(
                            "Error al eliminar rol",
                            extractErrorMessage(err),
                          );
                        }
                      }}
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
            size="small"
            pagination={roles.pagination}
            onPageChange={roles.setPage}
            onLimitChange={roles.setLimit}
            loading={roles.loading}
          />
        </SectionCard>

        <SectionCard title="Catálogo de permisos">
          {can(permiso(ACCIONES.CREAR, RECURSOS.PERMISO)) && (
            <form
              onSubmit={(e) => {
              e.preventDefault();
              permisos
                .create({
                  ...(permForm.nombre.trim()
                    ? { nombre: permForm.nombre.trim() }
                    : {}),
                  accion: permForm.accion.trim().toLowerCase(),
                  ...(permForm.descripcion.trim()
                    ? { descripcion: permForm.descripcion.trim() }
                    : {}),
                  puedeVer: permForm.puedeVer,
                })
                .then(() => {
                  setPermForm({
                    nombre: "",
                    accion: "",
                    descripcion: "",
                    puedeVer: true,
                  });
                  showSuccess("Permiso creado");
                })
                .catch((err) =>
                  showError("Error al crear permiso", extractErrorMessage(err)),
                );
            }}
            className="grid gap-2 md:grid-cols-2"
          >
            <input
              placeholder="Acción en minúsculas (ej. ver bien) *"
              value={permForm.accion}
              onChange={(e) =>
                setPermForm({ ...permForm, accion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Nombre descriptivo"
              value={permForm.nombre}
              onChange={(e) =>
                setPermForm({ ...permForm, nombre: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={permForm.puedeVer}
                onChange={(e) =>
                  setPermForm({ ...permForm, puedeVer: e.target.checked })
                }
              />
              <span>Habilita visualización (puedeVer)</span>
            </label>
            <button
              type="submit"
              disabled={permisos.mutating}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Crear permiso
            </button>
          </form>
          )}

          <div className="flex gap-2 pt-2">
            <input
              placeholder="Buscar por acción (/permiso/accion/:accion)"
              value={accionFiltro}
              onChange={(e) => setAccionFiltro(e.target.value)}
              className="h-8 flex-1 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (accionFiltro.trim()) {
                  permisos
                    .fetchPorAccion(accionFiltro.trim().toLowerCase())
                    .catch(() => {});
                } else {
                  permisos.setFilters({ accion: undefined });
                }
              }}
              className="rounded border border-outline px-2.5 py-1 text-xs"
            >
              Consultar
            </button>
          </div>

          <DataTable
            columns={[
              {
                key: "accion",
                label: "Acción",
                render: (r) => r.accion || r.codigo || "—",
              },
              {
                key: "puedeVer",
                label: "Puede ver",
                render: (r) => formatBooleanFlag(r.puedeVer),
              },
            ]}
            rows={permisos.data}
            renderActions={(r) => (
              <button
                type="button"
                onClick={() =>
                  permisos.fetchDependencias(getEntityId(r)).catch(() => {})
                }
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Dependencias
              </button>
            )}
          />
          <Pagination
            size="small"
            pagination={permisos.pagination}
            onPageChange={permisos.setPage}
            onLimitChange={permisos.setLimit}
            loading={permisos.loading}
          />
        </SectionCard>
      </div>

      {selectedRol && (
        <SectionCard
          title={`Matriz de permisos del rol: ${selectedRol.nombre} (#${selRolId})`}
          subtitle="Vínculo RolPermiso: alta y revocación directa"
          focusKey={selRolId || selectedRol.nombre}
          actions={
            <button
              type="button"
              onClick={() => setSelectedRol(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar matriz
            </button>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.ROL_PERMISO)) && (
            <form
              onSubmit={(e) => {
              e.preventDefault();
              if (!permisoAsignarId) return;
              rolPermisos
                .create({
                  rolId: Number(selRolId) || selRolId,
                  permisoId: Number(permisoAsignarId) || permisoAsignarId,
                })
                .then(() => {
                  setPermisoAsignarId("");
                  showSuccess("Permiso vinculado al rol");
                })
                .catch((err) =>
                  showError(
                    "Error al vincular permiso",
                    extractErrorMessage(err),
                  ),
                );
            }}
            className="flex gap-2"
          >
            <SearchableSelect
              value={permisoAsignarId}
              onChange={(val) => setPermisoAsignarId(val)}
              options={permisosOptions}
              placeholder="Seleccionar permiso *"
              emptyMessage="Sin permisos coincidentes"
              className="flex-1"
              required
            />
            <button
              type="submit"
              disabled={rolPermisos.mutating}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Vincular permiso
            </button>
          </form>
          )}

          <DataTable
            columns={[
              {
                key: "accion",
                label: "Acción",
                render: (r) => {
                  const found = permisosCatalogo.data.find(
                    (p) => String(getEntityId(p)) === String(r.permisoId),
                  );
                  return found?.accion || found?.nombre || "—";
                },
              },
            ]}
            rows={permisosDelRol}
            renderActions={(r) =>
              can(permiso(ACCIONES.BORRAR, RECURSOS.ROL_PERMISO)) ? (
                <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: "¿Revocar permiso?",
                    text: "Se quitará este permiso del rol seleccionado.",
                    confirmText: "Sí, revocar",
                    icon: "warning",
                    danger: true,
                  });
                  if (!ok) return;
                  try {
                    await rolPermisos.remove(getEntityId(r));
                    showSuccess("Permiso revocado");
                  } catch (err) {
                    showError(
                      "Error al revocar permiso",
                      extractErrorMessage(err),
                    );
                  }
                }}
                className="rounded border border-error px-2 py-1 text-xs text-error"
              >
                Revocar
              </button>
              ) : null
            }
          />

          <JsonPreview
            label="Dependencias del rol seleccionado"
            data={roles.dependencias}
          />
        </SectionCard>
      )}
    </div>
  );
}
