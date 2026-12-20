// Administración de roles y matriz N:N de permisos por rol (RolPermiso).
import { useMemo, useState } from "react";
import { usePermiso, useRol, useRolPermiso } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import {
  ACCIONES,
  PERMISO_A_RECURSO,
  RECURSOS,
  isHiddenRole,
  permiso,
} from "@/domain/permissions";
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
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "../../utils/alerts";

const ACCION_LABELS = {
  [ACCIONES.VER]: "Ver",
  [ACCIONES.CREAR]: "Crear",
  [ACCIONES.EDITAR]: "Editar",
  [ACCIONES.BORRAR]: "Borrar",
  "ver detalle": "Ver detalle",
  "ver estructura": "Ver estructura",
  "ver dependencias": "Ver dependencias",
  "ver perfil": "Ver perfil",
  "ver stock": "Ver stock",
  "ver archivo": "Ver archivo",
  activar: "Activar",
  desactivar: "Desactivar",
  restaurar: "Restaurar",
  "cambiar estado": "Cambiar estado",
  "alternar estado": "Alternar estado",
  "dar de baja": "Dar de baja",
  ajustar: "Ajustar",
  iniciar: "Iniciar",
  finalizar: "Finalizar",
  cancelar: "Cancelar",
  confirmar: "Confirmar",
  anular: "Anular",
  cerrar: "Cerrar",
  desinstalar: "Desinstalar",
  incorporar: "Incorporar",
  deshabilitar: "Deshabilitar",
  rehabilitar: "Rehabilitar",
  descargar: "Descargar",
  traspasar: "Traspasar",
  "traspasar director": "Traspasar director",
  "traspasar responsable": "Traspasar responsable",
  "gestionar relaciones": "Gestionar relaciones",
  "gestionar adscripcion": "Gestionar adscripción",
  "gestionar responsabilidad": "Gestionar responsabilidad",
  "gestionar asignacion": "Gestionar asignación",
  "crear subcategoria": "Crear subcategoría",
  "crear bien": "Crear bien",
  "crear subdireccion": "Crear subdirección",
  "crear oficina": "Crear oficina",
  "crear deposito": "Crear depósito",
  "crear adscripcion": "Crear adscripción",
  "crear asignacion": "Crear asignación",
  "crear estructura": "Crear estructura",
  "crear modelo": "Crear modelo",
};

const RECURSO_LABELS = {
  [RECURSOS.ADSCRIPCION_EMPLEADO]: "Adscripción de empleado",
  [RECURSOS.ASIGNACION]: "Asignación",
  [RECURSOS.AUDITORIA]: "Auditoría",
  [RECURSOS.AUTORIZACION_USO]: "Autorización de uso",
  [RECURSOS.BIEN]: "Bien",
  [RECURSOS.CATEGORIA_BIEN]: "Categoría de bien",
  [RECURSOS.COMPATIBILIDAD_MODELO_INSUMO]: "Compatibilidad modelo-insumo",
  [RECURSOS.COMPONENTE_BIEN]: "Componente de bien",
  [RECURSOS.DEPOSITO]: "Depósito",
  [RECURSOS.DIRECCION]: "Dirección",
  [RECURSOS.EDIFICIO]: "Edificio",
  [RECURSOS.EMPLEADO]: "Empleado",
  [RECURSOS.EMPRESA]: "Empresa",
  [RECURSOS.INSUMO]: "Insumo",
  [RECURSOS.LINEA_MOVIL_BIEN]: "Línea móvil de bien",
  [RECURSOS.LOG]: "Log",
  [RECURSOS.MARCA]: "Marca",
  [RECURSOS.MODELO]: "Modelo",
  [RECURSOS.MOVIMIENTO_BIEN]: "Movimiento de bien",
  [RECURSOS.MOVIMIENTO_INSUMO]: "Movimiento de insumo",
  [RECURSOS.OFICINA]: "Oficina",
  [RECURSOS.ORDEN_COMPRA]: "Orden de compra",
  [RECURSOS.PERMISO]: "Permiso",
  [RECURSOS.PROVEEDOR]: "Proveedor",
  [RECURSOS.REMITO]: "Remito",
  [RECURSOS.REMITO_DETALLE]: "Detalle de remito",
  [RECURSOS.REMITO_INSUMO]: "Remito de insumo",
  [RECURSOS.REMITO_INSUMO_DETALLE]: "Detalle de remito de insumo",
  [RECURSOS.REPARACION_BIEN]: "Reparación de bien",
  [RECURSOS.RESPONSABILIDAD_OFICINA]: "Responsabilidad de oficina",
  [RECURSOS.ROL]: "Rol",
  [RECURSOS.ROL_PERMISO]: "Rol-Permiso",
  [RECURSOS.STOCK_INSUMO]: "Stock de insumo",
  [RECURSOS.UBICACION]: "Ubicación",
  [RECURSOS.USUARIO]: "Usuario",
  [RECURSOS.USUARIO_ROL]: "Usuario-Rol",
};

const RESOURCE_CODES = Object.values(RECURSOS);

function capitalizeLabel(value) {
  if (!value) return "—";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function parsePermisoParts(accionStr = "") {
  const normalized = String(accionStr).trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) {
    return { verb: "", verbLabel: "—", resource: "", resourceLabel: "—" };
  }

  const parts = normalized.split(" ");
  let resource = PERMISO_A_RECURSO[normalized] || "";

  if (!resource) {
    resource =
      parts.find((token) => RESOURCE_CODES.includes(token)) ||
      parts.slice(1).join(" ") ||
      "";
  }

  let verbPhrase = normalized;
  if (resource) {
    const resourceIndex = parts.lastIndexOf(resource);
    if (resourceIndex !== -1) {
      verbPhrase = parts
        .filter((_, idx) => idx !== resourceIndex)
        .join(" ")
        .trim();
    }
  }

  const primaryVerb = parts[0] || "";
  const verb = verbPhrase || primaryVerb;
  const verbLabel =
    ACCION_LABELS[verb] ||
    ACCION_LABELS[primaryVerb] ||
    capitalizeLabel(verb);

  return {
    verb,
    verbLabel,
    resource,
    resourceLabel: RECURSO_LABELS[resource] || capitalizeLabel(resource),
  };
}

export function Component() {
  const { can } = useAuth();
  const roles = useRol({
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

  // Formulario de alta de rol
  const [showRolForm, setShowRolForm] = useState(false);
  const [rolForm, setRolForm] = useState({ nombre: "", descripcion: "" });

  // Matriz de permisos del rol seleccionado
  const [selectedRol, setSelectedRol] = useState(null);
  const [matrizTab, setMatrizTab] = useState("asignados"); // "asignados" | "disponibles" | "todos"
  const [matrizRecurso, setMatrizRecurso] = useState("");
  const [matrizSearch, setMatrizSearch] = useState("");
  const [matrizPageState, setMatrizPageState] = useState({ key: "", page: 1 });
  const [matrizLimit, setMatrizLimit] = useState(10);

  // Edición inline de descripción de permiso
  const [editingPermisoId, setEditingPermisoId] = useState(null);
  const [editingDescripcion, setEditingDescripcion] = useState("");

  const selRolId = getEntityId(selectedRol);
  const matrizFilterKey = `${selRolId}|${matrizTab}|${matrizRecurso}|${matrizSearch}|${matrizLimit}`;
  const matrizPage =
    matrizPageState.key === matrizFilterKey ? matrizPageState.page : 1;

  function setMatrizPage(nextPage) {
    const resolved =
      typeof nextPage === "function" ? nextPage(matrizPage) : nextPage;
    setMatrizPageState({ key: matrizFilterKey, page: resolved });
  }

  const visibleRolesRows = useMemo(
    () => roles.data.filter((rol) => !isHiddenRole(rol?.nombre)),
    [roles.data],
  );

  // Vínculos RolPermiso del rol seleccionado (mapa permisoId -> registro RolPermiso)
  const rolPermisoByPermisoId = useMemo(() => {
    const map = new Map();
    if (!selRolId) return map;
    for (const rp of rolPermisos.data) {
      if (String(rp.rolId) === String(selRolId)) {
        map.set(String(rp.permisoId), rp);
      }
    }
    return map;
  }, [rolPermisos.data, selRolId]);

  // Catálogo enriquecido con estado de asignación para el rol actual
  const allPermisosEnriched = useMemo(() => {
    return permisosCatalogo.data
      .map((p) => {
        const pId = String(getEntityId(p));
        const accion = p.accion || p.nombre || `Permiso #${pId}`;
        const parts = parsePermisoParts(accion);
        const rolPermisoRow = rolPermisoByPermisoId.get(pId) || null;
        return {
          ...p,
          _permisoId: pId,
          _accion: accion,
          _verbo: parts.verb,
          _verboLabel: parts.verbLabel,
          _recurso: parts.resource,
          _recursoLabel: parts.resourceLabel,
          _asignado: Boolean(rolPermisoRow),
          _rolPermisoRow: rolPermisoRow,
        };
      })
      .sort((a, b) => {
        const byRec = a._recursoLabel.localeCompare(b._recursoLabel, "es");
        if (byRec !== 0) return byRec;
        return a._accion.localeCompare(b._accion, "es");
      });
  }, [permisosCatalogo.data, rolPermisoByPermisoId]);

  // Opciones dinámicas de recursos presentes en el catálogo
  const recursoFilterOptions = useMemo(() => {
    const seen = new Map();
    for (const item of allPermisosEnriched) {
      if (item._recurso && !seen.has(item._recurso)) {
        seen.set(item._recurso, {
          value: item._recurso,
          label: item._recursoLabel,
          sublabel: item._recurso,
        });
      }
    }
    return [...seen.values()].sort((a, b) =>
      a.label.localeCompare(b.label, "es"),
    );
  }, [allPermisosEnriched]);

  const totalAsignados = useMemo(
    () => allPermisosEnriched.filter((p) => p._asignado).length,
    [allPermisosEnriched],
  );
  const totalDisponibles = allPermisosEnriched.length - totalAsignados;

  // Filas filtradas por pestaña, recurso y búsqueda de texto
  const matrizFilteredRows = useMemo(() => {
    const q = matrizSearch.trim().toLowerCase();
    return allPermisosEnriched.filter((row) => {
      if (matrizTab === "asignados" && !row._asignado) return false;
      if (matrizTab === "disponibles" && row._asignado) return false;
      if (matrizRecurso && row._recurso !== matrizRecurso) return false;
      if (q) {
        return (
          row._accion.toLowerCase().includes(q) ||
          row._recursoLabel.toLowerCase().includes(q) ||
          row._verboLabel.toLowerCase().includes(q) ||
          String(row.descripcion || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allPermisosEnriched, matrizTab, matrizRecurso, matrizSearch]);

  const matrizTotal = matrizFilteredRows.length;
  const matrizPages = Math.max(1, Math.ceil(matrizTotal / matrizLimit));
  const safeMatrizPage = Math.min(matrizPage, matrizPages);

  const matrizPaginatedRows = useMemo(() => {
    const start = (safeMatrizPage - 1) * matrizLimit;
    return matrizFilteredRows.slice(start, start + matrizLimit);
  }, [matrizFilteredRows, safeMatrizPage, matrizLimit]);

  const matrizPagination = useMemo(
    () => ({
      total: matrizTotal,
      pages: matrizPages,
      current: safeMatrizPage,
      limit: matrizLimit,
    }),
    [matrizTotal, matrizPages, safeMatrizPage, matrizLimit],
  );

  async function handleVincularPermiso(permisoIdToLink) {
    if (!selRolId || !permisoIdToLink) return;
    try {
      await rolPermisos.create({
        rolId: Number(selRolId) || selRolId,
        permisoId: Number(permisoIdToLink) || permisoIdToLink,
      });
      showSuccess("Permiso asignado al rol");
    } catch (err) {
      showError("Error al asignar permiso", extractErrorMessage(err));
    }
  }

  async function handleRevocarPermiso(row) {
    if (!row?._rolPermisoRow) return;
    const ok = await confirmAction({
      title: "¿Revocar permiso?",
      text: `Se quitará "${row._accion}" del rol "${selectedRol?.nombre}".`,
      confirmText: "Sí, revocar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await rolPermisos.remove(getEntityId(row._rolPermisoRow));
      showSuccess("Permiso revocado");
    } catch (err) {
      showError("Error al revocar permiso", extractErrorMessage(err));
    }
  }

  const canCreateRolPermiso = can(permiso(ACCIONES.CREAR, RECURSOS.ROL_PERMISO));
  const canDeleteRolPermiso = can(permiso(ACCIONES.BORRAR, RECURSOS.ROL_PERMISO));
  const canEditPermiso = can(permiso(ACCIONES.EDITAR, RECURSOS.PERMISO));

  async function handleSaveDescripcion(permisoId) {
    try {
      await permisosCatalogo.update(permisoId, {
        descripcion: editingDescripcion.trim(),
      });
      setEditingPermisoId(null);
      setEditingDescripcion("");
      showSuccess("Descripción actualizada");
    } catch (err) {
      showError("Error al actualizar descripción", extractErrorMessage(err));
    }
  }

  const matrizColumns = [
    {
      key: "recurso",
      label: "Recurso",
      render: (r) => <span className="font-medium">{r._recursoLabel}</span>,
    },
    {
      key: "verbo",
      label: "Acción",
      render: (r) => (
        <span className="inline-flex rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 text-[11px] font-medium">
          {r._verboLabel}
        </span>
      ),
    },
    {
      key: "accion",
      label: "Permiso",
      render: (r) => (
        <code className="rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-xs">
          {r._accion}
        </code>
      ),
    },
    {
      key: "descripcion",
      label: "Descripción",
      widthClass: "w-[40%]",
      render: (r) => {
        const isEditing = editingPermisoId === r._permisoId;
        if (isEditing) {
          return (
            <textarea
              rows={6}
              value={editingDescripcion}
              onChange={(e) => setEditingDescripcion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSaveDescripcion(r._permisoId);
                } else if (e.key === "Escape") {
                  setEditingPermisoId(null);
                  setEditingDescripcion("");
                }
              }}
              placeholder="Descripción del permiso..."
              autoFocus
              className="min-h-32 w-full resize-y rounded border border-primary bg-surface p-2 text-sm leading-relaxed"
            />
          );
        }

        return (
          <span className="text-xs text-on-surface-variant">
            {r.descripcion || "—"}
          </span>
        );
      },
    },
    ...(matrizTab === "todos"
      ? [
          {
            key: "estado",
            label: "Estado",
            render: (r) =>
              r._asignado ? (
                <span className="inline-flex rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-primary">
                  Asignado
                </span>
              ) : (
                <span className="inline-flex rounded-full border border-outline-variant px-2 py-0.5 text-[11px] text-on-surface-variant">
                  Disponible
                </span>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Acceso y auditoría"
        title="Roles y permisos"
        description="Administrá los roles del sistema y gestioná qué permisos tiene asignado cada uno."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.ROL)) && (
            <button
              type="button"
              onClick={() => {
                if (showRolForm) {
                  setRolForm({ nombre: "", descripcion: "" });
                  setShowRolForm(false);
                } else {
                  setShowRolForm(true);
                }
              }}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showRolForm ? "Cerrar formulario" : "+ Nuevo rol"}
            </button>
          )
        }
      />

      <ErrorMessage
        message={extractErrorMessage(
          roles.error || permisosCatalogo.error || rolPermisos.error,
        )}
      />
      {(roles.loading || permisosCatalogo.loading) && (
        <LoadingSpinner label="Actualizando roles y permisos..." />
      )}

      {showRolForm && can(permiso(ACCIONES.CREAR, RECURSOS.ROL)) && (
        <SectionCard
          title="Nuevo rol"
          subtitle="Definí el nombre y una descripción opcional para el rol."
          focusKey="create-rol"
        >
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
                  setShowRolForm(false);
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
              className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {roles.mutating && <ButtonSpinner />}
              <span>{roles.mutating ? "Creando..." : "Crear rol"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRolForm({ nombre: "", descripcion: "" });
                setShowRolForm(false);
              }}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </form>
        </SectionCard>
      )}

      {/* ROLES DEL SISTEMA */}
      <SectionCard
        title="Roles del sistema"
        subtitle="Seleccioná un rol en la tabla para administrar sus permisos"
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
        <DataTable
          actionsWidthClass="w-56"
          columns={[
            { key: "nombre", label: "Rol" },
            {
              key: "descripcion",
              label: "Descripción",
              render: (r) => r.descripcion || "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={visibleRolesRows}
          loading={roles.loading}
          renderActions={(r) => {
            const rId = getEntityId(r);
            const isSelected = String(rId) === String(selRolId);
            const canEditRol = can(permiso(ACCIONES.EDITAR, RECURSOS.ROL));
            const canDeleteRol = can(permiso(ACCIONES.BORRAR, RECURSOS.ROL));
            const menuItems = [
              canEditRol &&
                (r.activo !== false
                  ? {
                      label: "Desactivar",
                      onClick: async () => {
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
                      },
                    }
                  : {
                      label: "Activar",
                      onClick: async () => {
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
                      },
                    }),
              canEditRol && {
                label: "Restaurar",
                onClick: async () => {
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
                },
              },
              canDeleteRol && {
                label: "Eliminar",
                danger: true,
                onClick: async () => {
                  const ok = await confirmDelete(`el rol "${r.nombre}"`);
                  if (!ok) return;
                  try {
                    await roles.remove(rId);
                    if (isSelected) setSelectedRol(null);
                    showSuccess("Rol eliminado");
                  } catch (err) {
                    showError(
                      "Error al eliminar rol",
                      extractErrorMessage(err),
                    );
                  }
                },
              },
            ];
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRol(r);
                  }}
                  className={`whitespace-nowrap rounded border px-2 py-1 text-xs ${
                    isSelected
                      ? "border-primary bg-primary font-semibold text-on-primary"
                      : "border-primary text-primary hover:bg-primary-container"
                  }`}
                >
                  {isSelected ? "Viendo permisos" : "Permisos"}
                </button>
                <RowActionMenu items={menuItems} />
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

      {/* MATRIZ DE PERMISOS DEL ROL SELECCIONADO */}
      {selectedRol && (
        <SectionCard
          title={`Matriz de permisos del rol: ${selectedRol.nombre}`}
          subtitle={`${totalAsignados} asignado(s) · ${totalDisponibles} disponible(s)`}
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
          {/* PESTAÑAS + FILTRO POR RECURSO + BUSCADOR */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMatrizTab("asignados")}
                className={`rounded border px-3 py-1.5 text-xs ${
                  matrizTab === "asignados"
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                Asignados ({totalAsignados})
              </button>
              <button
                type="button"
                onClick={() => setMatrizTab("disponibles")}
                className={`rounded border px-3 py-1.5 text-xs ${
                  matrizTab === "disponibles"
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                Disponibles ({totalDisponibles})
              </button>
              <button
                type="button"
                onClick={() => setMatrizTab("todos")}
                className={`rounded border px-3 py-1.5 text-xs ${
                  matrizTab === "todos"
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface"
                }`}
              >
                Todos ({allPermisosEnriched.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SearchableSelect
                value={matrizRecurso}
                onChange={(val) => setMatrizRecurso(val)}
                options={recursoFilterOptions}
                placeholder="Filtrar por recurso..."
                emptyMessage="Sin recursos coincidentes"
                className="w-56"
              />
              <input
                placeholder="Buscar permiso o acción..."
                value={matrizSearch}
                onChange={(e) => setMatrizSearch(e.target.value)}
                className="h-9 w-52 rounded border border-outline bg-surface px-2 text-xs"
              />
              {(matrizRecurso || matrizSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setMatrizRecurso("");
                    setMatrizSearch("");
                  }}
                  className="rounded border border-outline px-2.5 py-1.5 text-xs text-on-surface-variant"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          <DataTable
            columns={matrizColumns}
            rows={matrizPaginatedRows}
            loading={permisosCatalogo.loading || rolPermisos.loading}
            renderActions={(r) => {
              const isEditing = editingPermisoId === r._permisoId;
              if (isEditing) {
                return (
                  <>
                    <button
                      type="button"
                      disabled={permisosCatalogo.mutating}
                      onClick={() => handleSaveDescripcion(r._permisoId)}
                      className="rounded bg-primary px-2 py-1 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPermisoId(null);
                        setEditingDescripcion("");
                      }}
                      className="rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:bg-surface-container"
                    >
                      Cancelar
                    </button>
                  </>
                );
              }
              return (
                <>
                  {canEditPermiso && (
                    <button
                      type="button"
                      title="Editar descripción"
                      onClick={() => {
                        setEditingPermisoId(r._permisoId);
                        setEditingDescripcion(r.descripcion || "");
                      }}
                      className="rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:border-primary hover:text-primary"
                    >
                      Editar
                    </button>
                  )}
                  {r._asignado
                    ? canDeleteRolPermiso && (
                        <button
                          type="button"
                          disabled={rolPermisos.mutating}
                          onClick={() => handleRevocarPermiso(r)}
                          className="rounded border border-error px-2 py-1 text-xs text-error hover:bg-error-container disabled:opacity-50"
                        >
                          Revocar
                        </button>
                      )
                    : canCreateRolPermiso && (
                        <button
                          type="button"
                          disabled={rolPermisos.mutating}
                          onClick={() => handleVincularPermiso(r._permisoId)}
                          className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container disabled:opacity-50"
                        >
                          Asignar
                        </button>
                      )}
                </>
              );
            }}
          />

          <Pagination
            pagination={matrizPagination}
            onPageChange={setMatrizPage}
            onLimitChange={setMatrizLimit}
            loading={rolPermisos.loading}
          />
        </SectionCard>
      )}
    </div>
  );
}
