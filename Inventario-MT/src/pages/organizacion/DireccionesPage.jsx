// Gestión de direcciones: jerarquía recursiva (direccionPadreId) y creación contextual de hijos.
import { useMemo, useState } from "react";
import {
  useBien,
  useDireccion,
  useEdificio,
  useEmpleado,
  useEmpresa,
} from "@/hooks";
import { oficinaService } from "@/services";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esJerarquiaValida } from "@/domain";
import {
  extractErrorMessage,
  formatBienOption,
  formatDateValue,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import { ModalTraspasoDirector } from "@/features/comprobantes";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import RowActionMenu from "@/components/base/RowActionMenu";
import TableToolbar from "@/components/base/TableToolbar";
import ResumenRelacionalCard from "@/components/base/ResumenRelacionalCard";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  codigo: "",
  empresaId: "",
  direccionPadreId: "",
};

const EDITOR_TABS = [
  { key: "sub", label: "Subdirección", hint: "Crear una dependiente" },
  { key: "ofi", label: "Oficina", hint: "Crear en un edificio" },
  { key: "ads", label: "Empleado", hint: "Asociar a la dirección" },
  { key: "asig", label: "Bienes/Equipos", hint: "Asignar a la dirección" },
];

export function Component() {
  const { can } = useAuth();
  const direcciones = useDireccion({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const direccionesCatalogo = useDireccion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const empresas = useEmpresa({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const edificios = useEdificio({
    autoFetch: false,
    initialParams: { noPagination: true },
  });
  const empleados = useEmpleado({
    autoFetch: false,
    initialParams: { noPagination: true },
  });
  const bienes = useBien({
    autoFetch: false,
    initialParams: { noPagination: true },
  });

  const [catalogsLoaded, setCatalogsLoaded] = useState(false);
  const [catalogsLoading, setCatalogsLoading] = useState(false);

  const empresaMap = useMemo(() => {
    const map = new Map();
    for (const emp of empresas.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empresas.data]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const dir of direccionesCatalogo.data) {
      map.set(String(getEntityId(dir)), dir);
    }
    return map;
  }, [direccionesCatalogo.data]);

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const emp of empleados.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleados.data]);

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const bien of bienes.data) {
      map.set(String(getEntityId(bien)), bien);
    }
    return map;
  }, [bienes.data]);

  const estructuraData = useMemo(() => {
    const raw = direcciones.estructura;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;

    const enriched = { ...raw };

    if (raw.directorVigente && typeof raw.directorVigente === "object") {
      const dirEmp = raw.directorVigente.empleado;
      if (dirEmp) {
        const nombre =
          [dirEmp.apellido, dirEmp.nombre].filter(Boolean).join(", ") ||
          dirEmp.nombreCompleto ||
          `Empleado #${getEntityId(dirEmp)}`;
        const desde = raw.directorVigente.fechaDesde
          ? ` (desde ${formatDateValue(raw.directorVigente.fechaDesde)})`
          : "";
        enriched.directorVigente = `${nombre}${desde}`;
      }
    }

    if (Array.isArray(raw.subdirecciones)) {
      enriched.subdirecciones = raw.subdirecciones.map((sub) => {
        if (!sub || typeof sub !== "object") return sub;
        const baseName = sub.nombre || `Subdirección #${getEntityId(sub)}`;
        const subDirEmp = sub.directorVigente?.empleado;
        if (subDirEmp) {
          const dirNombre = [subDirEmp.apellido, subDirEmp.nombre]
            .filter(Boolean)
            .join(", ");
          if (dirNombre) {
            return `${baseName} — Director/a: ${dirNombre}`;
          }
        }
        return baseName;
      });
    }

    if (Array.isArray(raw.oficinas)) {
      enriched.oficinas = raw.oficinas.map((ofi) => {
        if (!ofi || typeof ofi !== "object") return ofi;
        const baseName = ofi.nombre || `Oficina #${getEntityId(ofi)}`;
        const resp = ofi.responsableEfectivo;
        if (resp?.empleado) {
          const respNombre = [resp.empleado.apellido, resp.empleado.nombre]
            .filter(Boolean)
            .join(", ");
          if (resp.origen === "OFICINA") {
            const cargo = resp.cargoResponsabilidad || "Encargado/a";
            return `${baseName} — ${cargo}: ${respNombre}`;
          }
          if (resp.origen === "DIRECCION") {
            return `${baseName} — Director/a (heredado): ${respNombre}`;
          }
        }
        if (resp?.origen === "SIN_RESPONSABLE") {
          return `${baseName} — Sin responsable`;
        }
        return baseName;
      });
    }

    if (Array.isArray(raw.adscripcionesEmpleado)) {
      enriched.adscripcionesEmpleado = raw.adscripcionesEmpleado
        .filter((ads) => !ads || typeof ads !== "object" || !(ads.fechaHasta ?? ads.fecha_hasta))
        .map((ads) => {
          if (!ads || typeof ads !== "object") return ads;
          const empId = ads.empleadoId ?? ads.empleado_id;
          const emp =
            ads.empleado ||
            (empId != null ? empleadoMap.get(String(empId)) : undefined);
          if (emp) {
            const nombre =
              [emp.apellido, emp.nombre].filter(Boolean).join(", ") ||
              emp.nombreCompleto ||
              emp.nombre ||
              emp.apellido;
            if (nombre) {
              const detalles = [
                emp.cargo || "",
                emp.legajo ? `Leg. ${emp.legajo}` : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return detalles ? `${nombre} (${detalles})` : nombre;
            }
          }
          return ads;
        });
    }

    if (Array.isArray(raw.asignaciones)) {
      enriched.asignaciones = raw.asignaciones
        .filter((asig) => !asig || typeof asig !== "object" || !(asig.fechaHasta ?? asig.fecha_hasta))
        .map((asig) => {
          if (!asig || typeof asig !== "object") return asig;
          const bien = asig.bien || bienMap.get(String(asig.bienId));
          if (bien) {
            const formatted = formatBienOption(bien);
            if (formatted?.label) return formatted.label;
          }
          return asig;
        });
    }

    return enriched;
  }, [direcciones.estructura, empleadoMap, bienMap]);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const [traspasoDirectorTarget, setTraspasoDirectorTarget] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editorTab, setEditorTab] = useState("sub");
  const [subNombre, setSubNombre] = useState("");
  const [ofiForm, setOfiForm] = useState({
    nombre: "",
    edificioId: "",
    numero: "",
    piso: "",
    internoTelefonico: "",
  });
  const [adsForm, setAdsForm] = useState({ empleadoId: "", fechaDesde: "" });
  const [asigForm, setAsigForm] = useState({ bienId: "", fechaDesde: "" });

  const edificioOptions = useMemo(
    () =>
      edificios.data.map((ed) => {
        const id = getEntityId(ed);
        return {
          value: String(id),
          label: ed.nombre || `Edificio #${id}`,
          sublabel: ed.direccion || ed.codigo || "",
        };
      }),
    [edificios.data],
  );

  const empleadoOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const id = getEntityId(emp);
        const nombreCompleto =
          [emp.apellido, emp.nombre].filter(Boolean).join(", ") ||
          emp.nombreCompleto ||
          `Empleado #${id}`;
        const sublabel = [
          emp.legajo ? `Legajo: ${emp.legajo}` : "",
          emp.dni ? `DNI: ${emp.dni}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          value: String(id),
          label: nombreCompleto,
          sublabel,
        };
      }),
    [empleados.data],
  );

  const bienOptions = useMemo(
    () =>
      bienes.data
        .filter(
          (b) =>
            b &&
            b.activo !== false &&
            !b.deletedAt &&
            !b.eliminado &&
            String(b.estado || "").toUpperCase() === "DISPONIBLE",
        )
        .map(formatBienOption),
    [bienes.data],
  );

  const empresasOptions = useMemo(
    () =>
      empresas.data.map((emp) => {
        const empId = getEntityId(emp);
        return {
          value: String(empId),
          label: emp.nombre || emp.razonSocial || `#${empId}`,
        };
      }),
    [empresas.data],
  );

  const direccionesPadreOptions = useMemo(
    () =>
      direccionesCatalogo.data.map((dir) => {
        const dId = getEntityId(dir);
        return {
          value: String(dId),
          label: dir.nombre || `Dirección #${dId}`,
          sublabel: `#${dId}`,
        };
      }),
    [direccionesCatalogo.data],
  );

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      codigo: row.codigo ?? "",
      empresaId: String(row.empresaId ?? ""),
      direccionPadreId: String(row.direccionPadreId ?? ""),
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

  function handleSeleccionar(row) {
    const id = getEntityId(row);
    setSelectedRow(row);
    setShowEditor(false);
    direcciones.fetchEstructura(id).catch(() => {});
    direcciones.fetchDependencias(id).catch(() => {});

    if (!catalogsLoaded && !catalogsLoading) {
      setCatalogsLoading(true);
      Promise.allSettled([
        edificios.fetchAll({ noPagination: true }, { silent: true }),
        empleados.fetchAll({ noPagination: true }, { silent: true }),
        bienes.fetchAll({ noPagination: true }, { silent: true }),
      ]).finally(() => {
        setCatalogsLoaded(true);
        setCatalogsLoading(false);
      });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const empresaIdEfectiva =
      form.empresaId ||
      (empresas.data.length === 1 ? String(getEntityId(empresas.data[0])) : "");

    if (!form.nombre.trim()) {
      setFormError("El nombre de la dirección es obligatorio.");
      return;
    }

    if (!empresaIdEfectiva) {
      setFormError("Debe seleccionar una empresa para la dirección.");
      return;
    }

    if (!esJerarquiaValida(editId, form.direccionPadreId)) {
      setFormError(
        "Una dirección no puede referenciarse a sí misma como dirección padre.",
      );
      return;
    }

    const ok = await confirmAction({
      title: editId
        ? "¿Guardar cambios de la dirección?"
        : "¿Crear nueva dirección?",
      confirmText: editId ? "Sí, guardar" : "Sí, crear",
    });
    if (!ok) return;

    const payload = {
      nombre: form.nombre.trim(),
      ...(form.codigo.trim() ? { codigo: form.codigo.trim() } : {}),
      empresaId: Number(empresaIdEfectiva) || empresaIdEfectiva,
      direccionPadreId: form.direccionPadreId
        ? Number(form.direccionPadreId) || form.direccionPadreId
        : null,
    };

    try {
      if (editId) {
        await direcciones.update(editId, payload);
        showSuccess("Dirección actualizada");
      } else {
        await direcciones.create(payload);
        showSuccess("Dirección creada");
      }
      handleLimpiar();
    } catch {
      // Error conservado por el hook.
    }
  }

  const selectedId = getEntityId(selectedRow);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Direcciones y jerarquía organizativa"
        description="Unidades organizativas con jerarquía recursiva (direccionPadreId) y alta directa de subdirecciones, oficinas, adscripciones y asignaciones."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            {can(permiso(ACCIONES.CREAR, RECURSOS.DIRECCION)) && (
              <button
                type="button"
                onClick={handleNueva}
                className="rounded border border-transparent bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Nueva dirección
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                direcciones.setFilters({ activo: undefined }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                direcciones.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() =>
                direcciones.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                direcciones.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activas
            </button>
          </>
        }
      />

      <ErrorMessage
        message={formError || extractErrorMessage(direcciones.error)}
      />
      {direcciones.mutating && (
        <LoadingSpinner label="Actualizando direcciones..." />
      )}

      {(showForm || Boolean(editId)) &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION))
          : can(permiso(ACCIONES.CREAR, RECURSOS.DIRECCION))) && (
          <SectionCard
            title={editId ? `Editar dirección #${editId}` : "Nueva dirección"}
            subtitle="Valida ausencia de autorreferencia jerárquica"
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
                <span>Código</span>
                <input
                  value={form.codigo}
                  onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                />
              </label>
              <div className="space-y-1 text-xs">
                <span>Empresa *</span>
                <SearchableSelect
                  value={
                    form.empresaId ||
                    (empresas.data.length === 1
                      ? String(getEntityId(empresas.data[0]))
                      : "")
                  }
                  onChange={(val) => setForm({ ...form, empresaId: val })}
                  options={empresasOptions}
                  placeholder="Seleccionar..."
                  emptyMessage="Sin empresas coincidentes"
                  required
                />
              </div>
              <div className="space-y-1 text-xs">
                <span>Dirección padre (opcional)</span>
                <SearchableSelect
                  value={form.direccionPadreId}
                  onChange={(val) =>
                    setForm({ ...form, direccionPadreId: val })
                  }
                  options={direccionesPadreOptions}
                  placeholder="Sin padre (raíz)"
                  emptyMessage="Sin direcciones coincidentes"
                />
              </div>
              <div className="flex gap-2 md:col-span-4">
                <button
                  type="submit"
                  disabled={direcciones.mutating}
                  className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {direcciones.mutating && <ButtonSpinner />}
                  <span>
                    {direcciones.mutating
                      ? "Guardando..."
                      : editId
                        ? "Guardar dirección"
                        : "Crear dirección"}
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

      <SectionCard title="Listado de direcciones">
        <TableToolbar
          crud={direcciones}
          searchFields={["nombre"]}
          searchPlaceholder="Buscar por nombre..."
          sortOptions={[
            { value: "nombre", label: "Nombre" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="nombre"
        />
        <DataTable
          columns={[
            { key: "nombre", label: "Nombre" },
            ...((empresas.data?.length ?? 0) > 1
              ? [
                  {
                    key: "empresa",
                    label: "Empresa",
                    render: (r) => {
                      const emp =
                        r.empresa || empresaMap.get(String(r.empresaId ?? ""));
                      return (
                        emp?.nombre ||
                        emp?.razonSocial ||
                        (r.empresaId ? `Empresa #${r.empresaId}` : "—")
                      );
                    },
                  },
                ]
              : []),
            {
              key: "direccionPadre",
              label: "Dirección padre",
              render: (r) => {
                if (!r.direccionPadreId && !r.direccionPadre) return "Raíz";
                const padre =
                  r.direccionPadre ||
                  direccionMap.get(String(r.direccionPadreId ?? ""));
                return (
                  padre?.nombre ||
                  (r.direccionPadreId
                    ? `Dirección #${r.direccionPadreId}`
                    : "Raíz")
                );
              },
            },
            {
              key: "directorVigente",
              label: "Director/a vigente",
              render: (r) => {
                const dirEmp = r.directorVigente?.empleado;
                if (!dirEmp) {
                  return (
                    <span className="text-on-surface-variant">Sin asignar</span>
                  );
                }
                return (
                  [dirEmp.apellido, dirEmp.nombre].filter(Boolean).join(", ") ||
                  `Empleado #${getEntityId(dirEmp)}`
                );
              },
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={direcciones.data}
          loading={direcciones.loading}
          actionsWidthClass="w-52"
          renderActions={(row) => {
            const id = getEntityId(row);
            const estaActivo = row.activo !== false;
            const estaEliminado = Boolean(row.deletedAt || row.eliminado);
            const menuItems = [
              can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION)) && {
                label: "Editar",
                onClick: () => handleEditar(row),
              },
              can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION)) &&
                !estaActivo &&
                !estaEliminado && {
                  label: "Activar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Activar dirección?",
                      confirmText: "Sí, activar",
                    });
                    if (!ok) return;
                    try {
                      await direcciones.activar(id);
                      showSuccess("Dirección activada");
                    } catch (err) {
                      showError("Error al activar", extractErrorMessage(err));
                    }
                  },
                },
              can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION)) &&
                estaActivo &&
                !estaEliminado && {
                  label: "Desactivar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Desactivar dirección?",
                      confirmText: "Sí, desactivar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await direcciones.desactivar(id);
                      showSuccess("Dirección desactivada");
                    } catch (err) {
                      showError(
                        "Error al desactivar",
                        extractErrorMessage(err),
                      );
                    }
                  },
                },
              estaEliminado
                ? can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION)) && {
                    label: "Restaurar",
                    onClick: async () => {
                      const ok = await confirmRestore("esta dirección");
                      if (!ok) return;
                      try {
                        await direcciones.restaurar(id);
                        showSuccess("Dirección restaurada");
                      } catch (err) {
                        showError(
                          "Error al restaurar",
                          extractErrorMessage(err),
                        );
                      }
                    },
                  }
                : can(permiso(ACCIONES.BORRAR, RECURSOS.DIRECCION)) && {
                    label: "Eliminar",
                    danger: true,
                    onClick: async () => {
                      const ok = await confirmDelete("esta dirección");
                      if (!ok) return;
                      try {
                        await direcciones.remove(id);
                        showSuccess("Dirección eliminada");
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
                <button
                  type="button"
                  onClick={() => handleSeleccionar(row)}
                  className="whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Gestionar
                </button>
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={direcciones.pagination}
          onPageChange={direcciones.setPage}
          onLimitChange={direcciones.setLimit}
          loading={direcciones.loading}
        />
      </SectionCard>

      {selectedRow && (
        <SectionCard
          title={`Panel relacional: ${selectedRow.nombre} (#${selectedId})`}
          subtitle="Gestion de dependencias de la Dirección"
          focusKey={selectedId || selectedRow.nombre}
          actions={
            <div className="flex flex-wrap gap-2">
              {can(permiso(ACCIONES.EDITAR, RECURSOS.DIRECCION)) &&
                selectedRow.activo !== false && (
                  <button
                    type="button"
                    onClick={() => setTraspasoDirectorTarget(selectedRow)}
                    className="inline-flex items-center gap-1.5 rounded border border-primary bg-surface px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-container"
                  >
                    <i className="bi bi-arrow-left-right" aria-hidden="true" />
                    <span>Traspasar Dirección</span>
                  </button>
                )}
              {can([
                permiso(ACCIONES.CREAR, RECURSOS.DIRECCION),
                permiso(ACCIONES.CREAR, RECURSOS.OFICINA),
                permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO),
                permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION),
              ]) && (
                <button
                  type="button"
                  onClick={() => setShowEditor((v) => !v)}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  {showEditor ? "Ocultar edición" : "Administrar"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedRow(null);
                  setShowEditor(false);
                }}
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Cerrar panel
              </button>
            </div>
          }
        >
          {(() => {
            const directorActual =
              direcciones.estructura?.directorVigente ??
              selectedRow.directorVigente ??
              null;
            const dirEmp = directorActual?.empleado ?? null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <i
                    className="bi bi-person-badge text-sm text-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[11px] font-medium text-on-surface-variant">
                      Director/a vigente
                    </p>
                    {dirEmp ? (
                      <p className="font-semibold text-on-surface">
                        {[dirEmp.apellido, dirEmp.nombre]
                          .filter(Boolean)
                          .join(", ") || `Empleado #${getEntityId(dirEmp)}`}
                        {dirEmp.legajo ? ` · Leg. ${dirEmp.legajo}` : ""}
                        {directorActual?.fechaDesde
                          ? ` · Desde ${formatDateValue(directorActual.fechaDesde)}`
                          : ""}
                      </p>
                    ) : (
                      <p className="text-on-surface-variant">
                        Sin Director/a vigente designado
                      </p>
                    )}
                  </div>
                </div>
                {dirEmp ? (
                  <span className="rounded border border-success/30 bg-success-container px-2 py-0.5 text-[11px] font-semibold text-on-success-container">
                    Titular vigente
                  </span>
                ) : (
                  <span className="rounded border border-outline bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                    Vacante
                  </span>
                )}
              </div>
            );
          })()}
          {showEditor &&
            can([
              permiso(ACCIONES.CREAR, RECURSOS.DIRECCION),
              permiso(ACCIONES.CREAR, RECURSOS.OFICINA),
              permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO),
              permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION),
            ]) && (
              <div className="space-y-3">
                {catalogsLoading && (
                  <LoadingSpinner label="Cargando catálogos (edificios, empleados y bienes)..." />
                )}
                <div
                  role="tablist"
                  className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
                >
                  {EDITOR_TABS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={editorTab === t.key}
                      onClick={() => setEditorTab(t.key)}
                      className={
                        "rounded border p-2 text-left text-xs transition " +
                        (editorTab === t.key
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-outline-variant hover:border-primary")
                      }
                    >
                      <span className="block font-semibold">{t.label}</span>
                      <span className="block text-on-surface-variant">
                        {t.hint}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className={editorTab === "sub" ? "" : "hidden"}>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!subNombre.trim()) return;
                        const ok = await confirmAction({
                          title: "¿Crear subdirección hija?",
                          confirmText: "Sí, crear",
                        });
                        if (!ok) return;
                        try {
                          await direcciones.crearSubdireccion(selectedId, {
                            nombre: subNombre.trim(),
                          });
                          setSubNombre("");
                          await Promise.all([
                            direcciones.fetchEstructura(selectedId),
                            direcciones.refreshList({ force: true }),
                            direccionesCatalogo.refreshList({ force: true }),
                          ]);
                          showSuccess("Subdirección creada");
                        } catch (err) {
                          showError(
                            "Error al crear subdirección",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="space-y-2 rounded border border-outline-variant p-3"
                    >
                      <p className="text-xs font-semibold">
                        Crear una subdirección hija (dependiente de esta
                        dirección)
                      </p>
                      <div className="flex gap-2">
                        <input
                          placeholder="Nombre de la nueva subdirección"
                          value={subNombre}
                          onChange={(e) => setSubNombre(e.target.value)}
                          className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                          required
                        />
                        <button
                          type="submit"
                          className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
                        >
                          Crear
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className={editorTab === "ofi" ? "" : "hidden"}>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!ofiForm.nombre.trim() || !ofiForm.edificioId) {
                          showError(
                            "Campos obligatorios",
                            "Completá nombre y edificio para crear la oficina.",
                          );
                          return;
                        }
                        try {
                          await oficinaService.create({
                            direccionId: Number(selectedId) || selectedId,
                            edificioId:
                              Number(ofiForm.edificioId) || ofiForm.edificioId,
                            nombre: ofiForm.nombre.trim(),
                            ...(ofiForm.numero.trim()
                              ? { numero: ofiForm.numero.trim() }
                              : {}),
                            ...(ofiForm.piso.trim()
                              ? { piso: ofiForm.piso.trim() }
                              : {}),
                            ...(ofiForm.internoTelefonico.trim()
                              ? {
                                  internoTelefonico:
                                    ofiForm.internoTelefonico.trim(),
                                }
                              : {}),
                          });
                          await Promise.all([
                            queryClient.invalidateQueries({
                              queryKey: queryKeys.all("oficina"),
                            }),
                            queryClient.invalidateQueries({
                              queryKey: queryKeys.all("ubicacion"),
                            }),
                            queryClient.invalidateQueries({
                              queryKey: queryKeys.all("direccion"),
                            }),
                          ]);
                          setOfiForm({
                            nombre: "",
                            edificioId: "",
                            numero: "",
                            piso: "",
                            internoTelefonico: "",
                          });
                          await Promise.all([
                            direcciones.fetchEstructura(selectedId),
                            direcciones.fetchDependencias(selectedId),
                          ]);
                          showSuccess("Oficina creada");
                        } catch (err) {
                          showError(
                            "Error al crear oficina",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="space-y-2 rounded border border-outline-variant p-3"
                    >
                      <p className="text-xs font-semibold">
                        Crear una oficina que dependa de la dirección
                      </p>
                      <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-2.5 py-1.5 text-[11px] text-on-surface">
                        <i
                          className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>
                          La oficina quedará registrada en el edificio
                          seleccionado y disponible para asignar bienes.
                        </span>
                      </p>
                      <div className="grid gap-2">
                        <label className="space-y-1 text-xs">
                          <span>Nombre *</span>
                          <input
                            placeholder="Nombre de oficina"
                            value={ofiForm.nombre}
                            onChange={(e) =>
                              setOfiForm({ ...ofiForm, nombre: e.target.value })
                            }
                            className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs"
                            required
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span>Edificio *</span>
                          <SearchableSelect
                            value={ofiForm.edificioId}
                            onChange={(val) =>
                              setOfiForm((prev) => ({
                                ...prev,
                                edificioId: val,
                              }))
                            }
                            options={edificioOptions}
                            placeholder={
                              catalogsLoading
                                ? "Cargando edificios..."
                                : "Buscar edificio..."
                            }
                            disabled={catalogsLoading}
                            required
                          />
                        </label>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {[
                            ["numero", "Número", "Ej: 12"],
                            ["piso", "Piso", "Ej: 2"],
                            [
                              "internoTelefonico",
                              "Interno telefónico",
                              "Ej: 4521",
                            ],
                          ].map(([key, label, ph]) => (
                            <label key={key} className="space-y-1 text-xs">
                              <span>{label}</span>
                              <input
                                placeholder={ph}
                                value={ofiForm[key]}
                                onChange={(e) =>
                                  setOfiForm((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs"
                              />
                            </label>
                          ))}
                        </div>
                        <div>
                          <button
                            type="submit"
                            className="rounded bg-primary px-2.5 py-1.5 text-xs text-on-primary"
                          >
                            Crear
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>

                  <div className={editorTab === "ads" ? "" : "hidden"}>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!adsForm.empleadoId) {
                          showError(
                            "Campo obligatorio",
                            "Seleccioná un empleado para asociar/agregar.",
                          );
                          return;
                        }
                        try {
                          await direcciones.crearAdscripcion(selectedId, {
                            empleadoId:
                              Number(adsForm.empleadoId) || adsForm.empleadoId,
                            ...(adsForm.fechaDesde
                              ? { fechaDesde: adsForm.fechaDesde }
                              : {}),
                          });
                          setAdsForm({ empleadoId: "", fechaDesde: "" });
                          await Promise.allSettled([
                            direcciones.fetchEstructura(selectedId),
                            direcciones.fetchDependencias(selectedId),
                          ]);
                          showSuccess("Empleado adscripto");
                        } catch (err) {
                          showError(
                            "Error al querer asociar el empleado",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="space-y-2 rounded border border-outline-variant p-3"
                    >
                      <p className="text-xs font-semibold">
                        Asociar un empleado a la dirección
                      </p>
                      <div className="grid gap-2">
                        <label className="space-y-1 text-xs">
                          <span>Empleado *</span>
                          <SearchableSelect
                            value={adsForm.empleadoId}
                            onChange={(val) =>
                              setAdsForm((prev) => ({
                                ...prev,
                                empleadoId: val,
                              }))
                            }
                            options={empleadoOptions}
                            placeholder={
                              catalogsLoading
                                ? "Cargando empleados..."
                                : "Buscar por apellido, nombre, legajo o DNI..."
                            }
                            disabled={catalogsLoading}
                            required
                          />
                        </label>
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="space-y-1 text-xs">
                            <span>Fecha desde</span>
                            <input
                              type="date"
                              value={adsForm.fechaDesde}
                              onChange={(e) =>
                                setAdsForm({
                                  ...adsForm,
                                  fechaDesde: e.target.value,
                                })
                              }
                              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                            />
                          </label>
                          <button
                            type="submit"
                            className="h-9 rounded bg-primary px-3 text-xs text-on-primary"
                          >
                            Agregar
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>

                  <div className={editorTab === "asig" ? "" : "hidden"}>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!asigForm.bienId) {
                          showError(
                            "Campo obligatorio",
                            "Seleccioná un bien para asignar.",
                          );
                          return;
                        }
                        try {
                          await direcciones.crearAsignacion(selectedId, {
                            bienId: Number(asigForm.bienId) || asigForm.bienId,
                            ...(asigForm.fechaDesde
                              ? { fechaDesde: asigForm.fechaDesde }
                              : {}),
                          });
                          setAsigForm({ bienId: "", fechaDesde: "" });
                          await Promise.allSettled([
                            direcciones.fetchEstructura(selectedId),
                            direcciones.fetchDependencias(selectedId),
                            bienes.fetchAll(
                              { noPagination: true },
                              { silent: true },
                            ),
                          ]);
                          showSuccess("Bien asignado");
                        } catch (err) {
                          showError(
                            "Error al asignar bien",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="space-y-2 rounded border border-outline-variant p-3"
                    >
                      <p className="text-xs font-semibold">
                        Asignar un bien a la dirección
                      </p>
                      <div className="grid gap-2">
                        <label className="space-y-1 text-xs">
                          <span>Bien *</span>
                          <SearchableSelect
                            value={asigForm.bienId}
                            onChange={(val) =>
                              setAsigForm((prev) => ({ ...prev, bienId: val }))
                            }
                            options={bienOptions}
                            placeholder={
                              catalogsLoading
                                ? "Cargando bienes..."
                                : "Escribí para buscar por MT equipo, patrimonio o descripción..."
                            }
                            disabled={catalogsLoading}
                            required
                          />
                        </label>
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="space-y-1 text-xs">
                            <span>Fecha desde</span>
                            <input
                              type="date"
                              value={asigForm.fechaDesde}
                              onChange={(e) =>
                                setAsigForm({
                                  ...asigForm,
                                  fechaDesde: e.target.value,
                                })
                              }
                              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                            />
                          </label>
                          <button
                            type="submit"
                            className="h-9 rounded bg-primary px-3 text-xs text-on-primary"
                          >
                            Asignar
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <ResumenRelacionalCard
              title="Estructura de dirección"
              data={estructuraData}
            />
            <ResumenRelacionalCard
              title="Dependencias de dirección"
              data={direcciones.dependencias}
            />
          </div>
        </SectionCard>
      )}

      <ModalTraspasoDirector
        open={Boolean(traspasoDirectorTarget)}
        onClose={() => setTraspasoDirectorTarget(null)}
        direccion={traspasoDirectorTarget}
        onSuccess={(resultado) => {
          const targetId = getEntityId(traspasoDirectorTarget || selectedRow);
          if (resultado?.directorNuevo && selectedRow) {
            setSelectedRow((prev) =>
              prev && String(getEntityId(prev)) === String(targetId)
                ? {
                    ...prev,
                    directorVigente: {
                      empleado: resultado.directorNuevo,
                      adscripcionId:
                        getEntityId(resultado.adscripcionNueva) || null,
                      fechaDesde:
                        resultado.adscripcionNueva?.fechaDesde ?? null,
                    },
                  }
                : prev,
            );
          }
          if (targetId) {
            direcciones.fetchEstructura(targetId).catch(() => {});
            direcciones.fetchDependencias(targetId).catch(() => {});
          }
          direcciones.refreshList({ force: true }).catch(() => {});
          direccionesCatalogo.refreshList({ force: true }).catch(() => {});
          if (catalogsLoaded) {
            empleados
              .fetchAll({ noPagination: true }, { silent: true })
              .catch(() => {});
          }
        }}
      />
    </div>
  );
}
