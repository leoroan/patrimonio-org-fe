// Gestión de direcciones: jerarquía recursiva (direccionPadreId) y creación contextual de hijos.
import { useMemo, useState } from "react";
import {
  useBien,
  useDireccion,
  useEdificio,
  useEmpleado,
  useEmpresa,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esJerarquiaValida } from "@/domain";
import {
  extractErrorMessage,
  formatBienOption,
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

const IGNORED_SUMMARY_KEYS = new Set([
  "id",
  "empresaId",
  "direccionPadreId",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "created_at",
  "updated_at",
  "deleted_at",
  "eliminado",
]);

const SUMMARY_LABELS = {
  subdirecciones: "Subdirecciones",
  direccionesHijas: "Subdirecciones",
  hijos: "Subdirecciones",
  oficinas: "Oficinas",
  adscripciones: "Adscripciones",
  empleados: "Empleados",
  asignaciones: "Asignaciones",
  bienes: "Bienes",
  totalSubdirecciones: "Subdirecciones",
  totalOficinas: "Oficinas",
  totalEmpleados: "Empleados",
  totalAdscripciones: "Adscripciones",
  totalAsignaciones: "Asignaciones",
  totalBienes: "Bienes",
  puedeEliminar: "Puede eliminarse",
  tieneDependencias: "Tiene dependencias",
  activo: "Activo",
};

function formatSummaryKey(key) {
  if (SUMMARY_LABELS[key]) return SUMMARY_LABELS[key];
  const spaced = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function formatItemLabel(item, index) {
  if (item === null || item === undefined) return `Elemento #${index + 1}`;
  if (typeof item !== "object") return String(item);
  const fullName = [item.apellido, item.nombre].filter(Boolean).join(", ");
  if (item.apellido && item.nombre) return fullName;
  return (
    item.nombre ||
    item.descripcion ||
    item.razonSocial ||
    item.codigo ||
    item.mtEquipo ||
    item.numeroPatrimonio ||
    (item.id !== undefined ? `Registro #${item.id}` : `Elemento #${index + 1}`)
  );
}

function ResumenRelacionalCard({ title, data }) {
  const isEmpty =
    !data ||
    (Array.isArray(data) && data.length === 0) ||
    (typeof data === "object" &&
      !Array.isArray(data) &&
      Object.keys(data).length === 0);

  if (isEmpty) {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded border border-outline-variant bg-surface">
        <div className="border-b border-outline-variant bg-surface-container-low px-4 py-2.5">
          <p className="text-xs font-semibold text-on-surface">{title}</p>
        </div>
        <p className="p-4 text-xs text-on-surface-variant">
          Sin datos disponibles para mostrar.
        </p>
      </div>
    );
  }

  const normalized = Array.isArray(data) ? { elementos: data } : data;
  const entries = Object.entries(normalized).filter(
    ([key, val]) =>
      !IGNORED_SUMMARY_KEYS.has(key) &&
      val !== null &&
      val !== undefined &&
      val !== "",
  );

  const rows = [];

  for (const [key, val] of entries) {
    const label = formatSummaryKey(key);
    if (typeof val === "number") {
      rows.push({ key, label, value: String(val) });
    } else if (typeof val === "boolean") {
      rows.push({ key, label, value: val ? "Sí" : "No" });
    } else if (typeof val === "string") {
      rows.push({ key, label, value: val });
    } else if (Array.isArray(val)) {
      const preview = val.slice(0, 5).map((item, idx) => formatItemLabel(item, idx));
      rows.push({
        key,
        label,
        value: String(val.length),
        subItems: preview,
        extraCount: Math.max(0, val.length - 5),
      });
    } else if (typeof val === "object") {
      const nestedNumbers = Object.entries(val).filter(
        ([, v]) => typeof v === "number",
      );
      if (nestedNumbers.length > 0) {
        for (const [nKey, nVal] of nestedNumbers) {
          rows.push({
            key: `${key}-${nKey}`,
            label: formatSummaryKey(nKey),
            value: String(nVal),
          });
        }
      } else {
        rows.push({
          key,
          label,
          value: formatItemLabel(val, 0),
        });
      }
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded border border-outline-variant bg-surface">
      <div className="border-b border-outline-variant bg-surface-container-low px-4 py-2.5">
        <p className="text-xs font-semibold text-on-surface">{title}</p>
      </div>
      <dl className="divide-y divide-outline-variant">
        {rows.map((row) => (
          <div key={row.key} className="px-4 py-2.5">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-xs text-on-surface-variant">{row.label}</dt>
              <dd className="text-xs font-semibold tabular-nums text-on-surface">
                {row.value}
              </dd>
            </div>
            {row.subItems && row.subItems.length > 0 && (
              <ul className="mt-2 space-y-1 border-l-2 border-outline-variant pl-2.5">
                {row.subItems.map((itemLabel, idx) => (
                  <li
                    key={`${row.key}-item-${idx}`}
                    className="text-xs text-on-surface"
                  >
                    {itemLabel}
                  </li>
                ))}
                {row.extraCount > 0 && (
                  <li className="text-[11px] font-medium text-on-surface-variant">
                    +{row.extraCount} más
                  </li>
                )}
              </ul>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}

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
  const ubicaciones = useUbicacion({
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

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const [subNombre, setSubNombre] = useState("");
  const [ofiForm, setOfiForm] = useState({
    nombre: "",
    edificioId: "",
    ubicacionId: "",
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

  const ubicacionOptions = useMemo(() => {
    if (!ofiForm.edificioId) return [];
    return ubicaciones.data
      .filter(
        (u) =>
          String(u.edificioId ?? u.edificio?.id ?? "") ===
          String(ofiForm.edificioId),
      )
      .map((u) => {
        const id = getEntityId(u);
        const label =
          u.nombre ||
          [u.piso, u.sector].filter(Boolean).join(" - ") ||
          `Ubicación #${id}`;
        const sublabel = [
          u.piso ? `Piso ${u.piso}` : "",
          u.sector ? `Sector ${u.sector}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          value: String(id),
          label,
          sublabel: sublabel !== label ? sublabel : "",
        };
      });
  }, [ubicaciones.data, ofiForm.edificioId]);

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
    () => bienes.data.map(formatBienOption),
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
    direcciones.fetchEstructura(id).catch(() => {});
    direcciones.fetchDependencias(id).catch(() => {});

    if (!catalogsLoaded && !catalogsLoading) {
      setCatalogsLoading(true);
      Promise.allSettled([
        edificios.fetchAll({ noPagination: true }, { silent: true }),
        ubicaciones.fetchAll({ noPagination: true }, { silent: true }),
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
      setFormError("Una dirección no puede referenciarse a sí misma como dirección padre.");
      return;
    }

    const ok = await confirmAction({
      title: editId ? "¿Guardar cambios de la dirección?" : "¿Crear nueva dirección?",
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

      <ErrorMessage message={formError || extractErrorMessage(direcciones.error)} />
      {direcciones.mutating && <LoadingSpinner label="Actualizando direcciones..." />}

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
          subtitle="Subrutas anidadas de Dirección"
          focusKey={selectedId || selectedRow.nombre}
          actions={
            <button
              type="button"
              onClick={() => setSelectedRow(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar panel
            </button>
          }
        >
          {can([
            permiso(ACCIONES.CREAR, RECURSOS.DIRECCION),
            permiso(ACCIONES.CREAR, RECURSOS.OFICINA),
            permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO),
            permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION),
          ]) && (
            <div className="space-y-3">
              {catalogsLoading && (
                <LoadingSpinner label="Cargando catálogos (edificios, ubicaciones, empleados y bienes)..." />
              )}
              <div className="grid gap-4 md:grid-cols-2">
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
                  <p className="text-xs font-semibold">Crear subdirección hija</p>
                  <div className="flex gap-2">
                    <input
                      placeholder="Nombre de subdirección"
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

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      !ofiForm.nombre.trim() ||
                      !ofiForm.edificioId ||
                      !ofiForm.ubicacionId
                    ) {
                      showError(
                        "Campos obligatorios",
                        "Completá nombre, edificio y ubicación física para crear la oficina.",
                      );
                      return;
                    }
                    try {
                      await direcciones.crearOficina(selectedId, {
                        nombre: ofiForm.nombre.trim(),
                        edificioId:
                          Number(ofiForm.edificioId) || ofiForm.edificioId,
                        ubicacionId:
                          Number(ofiForm.ubicacionId) || ofiForm.ubicacionId,
                      });
                      setOfiForm({
                        nombre: "",
                        edificioId: "",
                        ubicacionId: "",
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
                    Crear oficina dependiente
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
                            ubicacionId: "",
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
                    <label className="space-y-1 text-xs">
                      <span>Ubicación física *</span>
                      <SearchableSelect
                        value={ofiForm.ubicacionId}
                        onChange={(val) =>
                          setOfiForm((prev) => ({ ...prev, ubicacionId: val }))
                        }
                        options={ubicacionOptions}
                        placeholder={
                          !ofiForm.edificioId
                            ? "Seleccioná un edificio primero"
                            : "Buscar ubicación..."
                        }
                        disabled={!ofiForm.edificioId || catalogsLoading}
                        required
                      />
                    </label>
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

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!adsForm.empleadoId) {
                      showError(
                        "Campo obligatorio",
                        "Seleccioná un empleado para adscribir.",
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
                      await direcciones.fetchDependencias(selectedId);
                      showSuccess("Empleado adscripto");
                    } catch (err) {
                      showError(
                        "Error al adscribir empleado",
                        extractErrorMessage(err),
                      );
                    }
                  }}
                  className="space-y-2 rounded border border-outline-variant p-3"
                >
                  <p className="text-xs font-semibold">
                    Adscribir empleado a dirección
                  </p>
                  <div className="grid gap-2">
                    <label className="space-y-1 text-xs">
                      <span>Empleado *</span>
                      <SearchableSelect
                        value={adsForm.empleadoId}
                        onChange={(val) =>
                          setAdsForm((prev) => ({ ...prev, empleadoId: val }))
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
                        Adscribir
                      </button>
                    </div>
                  </div>
                </form>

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
                      await direcciones.fetchDependencias(selectedId);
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
                    Asignar bien a dirección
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
                            : "Buscar por MT equipo, patrimonio o descripción..."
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
          )}

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <ResumenRelacionalCard
              title="Estructura de dirección"
              data={direcciones.estructura}
            />
            <ResumenRelacionalCard
              title="Dependencias de dirección"
              data={direcciones.dependencias}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
