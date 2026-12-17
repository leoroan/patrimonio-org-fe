// Nómina de empleados: jerarquía superiorId, estado activo y acceso al legajo relacional.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEmpleado } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import {
  ACCIONES,
  CARGOS_EMPLEADO_OPTIONS,
  CARGO_EMPLEADO,
  RECURSOS,
  normalizarCargoEmpleado,
  permiso,
  puedeSupervisarCargo,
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
import TableToolbar from "@/components/base/TableToolbar";
import {
  confirmAction,
  showError,
  showSuccess,
} from "@/utils/alerts";

const SUPERIOR_ORIGEN_LABELS = Object.freeze({
  MANUAL: "Manual",
  ENCARGADO_OFICINA: "Automático (Encargado)",
  DIRECTOR_DIRECCION: "Automático (Director)",
  DIRECTOR_PADRE: "Automático (Dir. padre)",
});

const INITIAL_FORM = {
  nombre: "",
  apellido: "",
  legajo: "",
  documento: "",
  email: "",
  cargo: CARGO_EMPLEADO.EMPLEADO,
  superiorId: "",
};

export function Component() {
  const { can } = useAuth();
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: {
      activo: true,
      page: 1,
      limit: 10,
      order: "apellido",
      direction: "ASC",
    },
  });
  const empleadosCatalogo = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [filtroSuperiorId, setFiltroSuperiorId] = useState("");

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const emp of empleadosCatalogo.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleadosCatalogo.data]);

  const superioresFiltroOptions = useMemo(
    () =>
      empleadosCatalogo.data.map((emp) => {
        const eId = getEntityId(emp);
        const cargoLabel = normalizarCargoEmpleado(emp.cargo) || emp.cargo || "";
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: [cargoLabel, `#${eId}`].filter(Boolean).join(" · "),
        };
      }),
    [empleadosCatalogo.data],
  );

  const superioresFormOptions = useMemo(
    () =>
      empleadosCatalogo.data
        .filter(
          (emp) =>
            emp.activo !== false &&
            !emp.deletedAt &&
            !emp.eliminado &&
            puedeSupervisarCargo(emp.cargo, form.cargo),
        )
        .map((emp) => {
          const eId = getEntityId(emp);
          const cargoLabel = normalizarCargoEmpleado(emp.cargo) || emp.cargo || "";
          return {
            value: String(eId),
            label: `${emp.apellido}, ${emp.nombre}`,
            sublabel: [cargoLabel, `#${eId}`].filter(Boolean).join(" · "),
          };
        }),
    [empleadosCatalogo.data, form.cargo],
  );

  function handleLimpiar() {
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevo() {
    if (showForm) {
      handleLimpiar();
      return;
    }
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.nombre.trim() || !form.apellido.trim()) {
      setFormError("Nombre y apellido son obligatorios.");
      return;
    }

    if (!form.documento.trim()) {
      setFormError("El DNI del empleado es obligatorio.");
      return;
    }

    const ok = await confirmAction({
      title: "¿Crear nuevo empleado?",
      confirmText: "Sí, crear",
    });
    if (!ok) return;

    const payload = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      dni: form.documento.trim(),
      ...(form.legajo.trim() ? { legajo: form.legajo.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.cargo ? { cargo: form.cargo } : {}),
      superiorId: form.superiorId
        ? Number(form.superiorId) || form.superiorId
        : null,
    };

    try {
      await empleados.create(payload);
      showSuccess("Empleado creado");
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar empleado", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Empleados"
        description="Gestión del personal, línea de supervisión jerárquica (superiorId) y acceso al legajo de adscripciones, responsabilidades y bienes."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            {can(permiso(ACCIONES.CREAR, RECURSOS.EMPLEADO)) && (
              <button
                type="button"
                onClick={handleNuevo}
                className="rounded border border-transparent bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                + Nuevo empleado
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                empleados.setFilters({ activo: undefined }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                empleados.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() =>
                empleados.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                empleados.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
          </>
        }
      />

      <ErrorMessage
        message={formError || extractErrorMessage(empleados.error)}
      />
      {empleados.mutating && <LoadingSpinner label="Procesando empleados..." />}

      {showForm && can(permiso(ACCIONES.CREAR, RECURSOS.EMPLEADO)) && (
        <SectionCard
          title="Nuevo empleado"
          subtitle="Registrá un nuevo empleado en la nómina"
          focusKey="nuevo-empleado"
        >
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-3">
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
              <span>Apellido *</span>
              <input
                value={form.apellido}
                onChange={(e) => setForm({ ...form, apellido: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                required
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Legajo</span>
              <input
                value={form.legajo}
                onChange={(e) => setForm({ ...form, legajo: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Documento</span>
              <input
                value={form.documento}
                onChange={(e) =>
                  setForm({ ...form, documento: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                required
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Correo electrónico</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Cargo jerárquico *</span>
              <select
                value={form.cargo}
                onChange={(e) => {
                  const nextCargo = e.target.value;
                  const supEmp = form.superiorId
                    ? empleadoMap.get(String(form.superiorId))
                    : null;
                  const sigueValido =
                    !form.superiorId ||
                    (supEmp && puedeSupervisarCargo(supEmp.cargo, nextCargo));
                  setForm({
                    ...form,
                    cargo: nextCargo,
                    superiorId: sigueValido ? form.superiorId : "",
                  });
                }}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                required
              >
                {CARGOS_EMPLEADO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1 text-xs">
              <span>Superior jerárquico</span>
              <SearchableSelect
                value={form.superiorId}
                onChange={(val) =>
                  setForm({ ...form, superiorId: val })
                }
                options={superioresFormOptions}
                placeholder="Automático según estructura (recomendado)"
                emptyMessage="Sin superiores de jerarquía compatible"
              />
              <span className="block text-[11px] text-on-surface-variant">
                Si lo dejás vacío, se resuelve automáticamente según su oficina o dirección.
              </span>
            </div>
            <div className="flex gap-2 md:col-span-3">
              <button
                type="submit"
                disabled={empleados.mutating}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {empleados.mutating && <ButtonSpinner />}
                <span>
                  {empleados.mutating
                    ? "Registrando..."
                    : "Registrar empleado"}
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

      <SectionCard title="Listado de empleados">
        <TableToolbar
          crud={empleados}
          searchFields={["apellido", "nombre", "legajo", "dni"]}
          searchPlaceholder="Buscar por apellido, nombre, legajo o DNI..."
          sortOptions={[
            { value: "apellido", label: "Apellido" },
            { value: "nombre", label: "Nombre" },
            { value: "legajo", label: "Legajo" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="apellido"
          extraFilters={{
            superiorId: filtroSuperiorId
              ? Number(filtroSuperiorId) || filtroSuperiorId
              : undefined,
          }}
          hasExtraFilters={Boolean(filtroSuperiorId)}
          onResetExtraFilters={() => setFiltroSuperiorId("")}
        >
          <SearchableSelect
            value={filtroSuperiorId}
            onChange={(val) => {
              setFiltroSuperiorId(val);
              empleados
                .setFilters({
                  superiorId: val ? Number(val) || val : undefined,
                })
                .catch(() => {});
            }}
            options={superioresFiltroOptions}
            placeholder="Filtrar por superior..."
            emptyMessage="Sin superiores coincidentes"
            className="w-56"
          />
        </TableToolbar>
        <DataTable
          columns={[
            {
              key: "nombreCompleto",
              label: "Apellido y nombre",
              render: (r) =>
                [r.apellido, r.nombre].filter(Boolean).join(", ") || "—",
            },
            {
              key: "cargo",
              label: "Cargo",
              render: (r) => normalizarCargoEmpleado(r.cargo) || r.cargo || "—",
            },
            { key: "legajo", label: "Legajo", render: (r) => r.legajo || "—" },
            {
              key: "superior",
              label: "Superior",
              render: (r) => {
                const supEfectivo = r.superiorEfectivo;
                if (supEfectivo?.empleado) {
                  const effEmp = supEfectivo.empleado;
                  const effId = getEntityId(effEmp);
                  const effLabel =
                    [effEmp.apellido, effEmp.nombre]
                      .filter(Boolean)
                      .join(", ") || `Empleado #${effId}`;
                  const origenLabel =
                    SUPERIOR_ORIGEN_LABELS[supEfectivo.origen] ||
                    (supEfectivo.esManual ? "Manual" : "Automático");
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {effId ? (
                        <Link
                          to={`/organizacion/empleados/${effId}`}
                          className="text-primary underline"
                        >
                          {effLabel}
                        </Link>
                      ) : (
                        <span>{effLabel}</span>
                      )}
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          supEfectivo.esManual
                            ? "border-outline bg-surface-container text-on-surface-variant"
                            : "border-primary/30 bg-primary-container text-on-primary-container"
                        }`}
                      >
                        {origenLabel}
                      </span>
                    </div>
                  );
                }

                const supId = r.superiorId ?? getEntityId(r.superior);
                if (!supId && !r.superior) return "—";
                const sup = r.superior || empleadoMap.get(String(supId));
                const label = sup
                  ? [sup.apellido, sup.nombre].filter(Boolean).join(", ") ||
                    `Empleado #${supId}`
                  : `Empleado #${supId}`;
                return supId ? (
                  <Link
                    to={`/organizacion/empleados/${supId}`}
                    className="text-primary underline"
                  >
                    {label}
                  </Link>
                ) : (
                  label
                );
              },
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={empleados.data}
          loading={empleados.loading}
          renderActions={(row) => {
            const eId = getEntityId(row);
            return (
              <Link
                to={`/organizacion/empleados/${eId}`}
                className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
              >
                Ver detalle
              </Link>
            );
          }}
        />
        <Pagination
          pagination={empleados.pagination}
          onPageChange={empleados.setPage}
          onLimitChange={empleados.setLimit}
          loading={empleados.loading}
        />
      </SectionCard>
    </div>
  );
}
