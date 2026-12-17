// Modal del Modo Fácil para dar de alta un nuevo empleado con pertenencia organizativa inicial opcional.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import {
  adscripcionEmpleadoService,
  direccionService,
  empleadoService,
  oficinaService,
  responsabilidadOficinaService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  selectReferenteDireccion,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";
import { showSuccess, showWarning } from "@/utils/alerts";

const EMPLEADOS_ACTIVOS_PARAMS = Object.freeze({
  noPagination: true,
  activo: true,
});
const NO_PAGINATION_PARAMS = Object.freeze({ noPagination: true });

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DNI_ALLOWED_CHARS_REGEX = /^[\d.\-\s]+$/;
const DNI_DIGITS_REGEX = /^\d{7,11}$/;

const INITIAL_FORM = Object.freeze({
  nombre: "",
  apellido: "",
  dni: "",
  legajo: "",
  email: "",
  telefono: "",
  cargo: CARGO_EMPLEADO.EMPLEADO,
  superiorId: "",
  direccionId: "",
  oficinaId: "",
});

function getTodayLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function extractCreatedId(response) {
  const entity = unwrapEntity(response);
  const entityId = getEntityId(entity);
  if (entityId !== "" && entityId != null) return entityId;

  const directId = getEntityId(response);
  if (directId !== "" && directId != null) return directId;

  const candidateText =
    typeof response === "string"
      ? response
      : typeof response?.payload === "string"
        ? response.payload
        : typeof response?.data === "string"
          ? response.data
          : typeof response?.message === "string"
            ? response.message
            : "";

  const match = candidateText.match(/ID\s*:\s*(\d+)/i);
  return match ? Number(match[1]) : "";
}

function EasyEmpleadoModalBody({ onClose, onCreated }) {
  const queryClient = useQueryClient();
  const { can } = useAuth();

  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canCrearAdscripcion = can(
    permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO),
  );
  const canVerAdscripcion = can(
    permiso(ACCIONES.VER, RECURSOS.ADSCRIPCION_EMPLEADO),
  );
  const canCrearResponsabilidad = can(
    permiso(ACCIONES.CREAR, RECURSOS.RESPONSABILIDAD_OFICINA),
  );
  const showOrgSection = canCrearAdscripcion && canVerDireccion;

  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const superioresQuery = useQuery({
    queryKey: queryKeys.list("empleado", EMPLEADOS_ACTIVOS_PARAMS),
    queryFn: ({ signal }) =>
      empleadoService.getAll(EMPLEADOS_ACTIVOS_PARAMS, { signal }),
    enabled: canVerEmpleado,
    staleTime: 1000 * 60 * 5,
  });

  const direccionesQuery = useQuery({
    queryKey: queryKeys.list("direccion", NO_PAGINATION_PARAMS),
    queryFn: ({ signal }) =>
      direccionService.getAll(NO_PAGINATION_PARAMS, { signal }),
    enabled: showOrgSection,
    staleTime: 1000 * 60 * 5,
  });

  const oficinasParams = useMemo(
    () => ({
      direccionId: form.direccionId,
      activo: true,
      noPagination: true,
    }),
    [form.direccionId],
  );

  const oficinasQuery = useQuery({
    queryKey: queryKeys.list("oficina", oficinasParams),
    queryFn: ({ signal }) => oficinaService.getAll(oficinasParams, { signal }),
    enabled: Boolean(showOrgSection && form.direccionId && canVerOficina),
    staleTime: 1000 * 60 * 2,
  });

  const superioresActivos = useMemo(() => {
    const { items } = normalizeCollection(superioresQuery.data);
    return items.filter(
      (emp) => emp.activo !== false && !emp.deletedAt && !emp.eliminado,
    );
  }, [superioresQuery.data]);

  const empleadoActivoMap = useMemo(() => {
    const map = new Map();
    for (const emp of superioresActivos) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [superioresActivos]);

  const superioresOptions = useMemo(() => {
    return superioresActivos
      .filter((emp) => puedeSupervisarCargo(emp.cargo, form.cargo))
      .map((emp) => {
        const eId = getEntityId(emp);
        const fullName = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
        const cargoCanonico = normalizarCargoEmpleado(emp.cargo);
        const sublabel = [
          cargoCanonico || emp.cargo || "",
          emp.legajo ? `Legajo ${emp.legajo}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          value: String(eId),
          label: fullName || emp.email || "Empleado sin nombre",
          ...(sublabel ? { sublabel } : {}),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [superioresActivos, form.cargo]);

  const direccionesList = useMemo(() => {
    const { items } = normalizeCollection(direccionesQuery.data);
    return items.filter(
      (dir) => dir.activo !== false && !dir.deletedAt && !dir.eliminado,
    );
  }, [direccionesQuery.data]);

  const direccionesOptions = useMemo(() => {
    return direccionesList
      .map((dir) => {
        const dId = getEntityId(dir);
        return {
          value: String(dId),
          label: dir.nombre || "Dirección sin nombre",
          ...(dir.codigo ? { sublabel: `Cód. ${dir.codigo}` } : {}),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [direccionesList]);

  const oficinasList = useMemo(() => {
    if (!form.direccionId) return [];
    const { items } = normalizeCollection(oficinasQuery.data);
    return items.filter((ofi) => {
      if (ofi.activo === false || ofi.deletedAt || ofi.eliminado) {
        return false;
      }
      const ofiDirId =
        ofi.direccionId ?? ofi.direccion_id ?? getEntityId(ofi.direccion);
      return (
        ofiDirId == null ||
        ofiDirId === "" ||
        String(ofiDirId) === String(form.direccionId)
      );
    });
  }, [oficinasQuery.data, form.direccionId]);

  const oficinasOptions = useMemo(() => {
    return oficinasList
      .map((ofi) => {
        const oId = getEntityId(ofi);
        const edificioNombre =
          ofi.edificio?.nombre || ofi.ubicacion?.edificio?.nombre || "";
        const sublabel = [
          edificioNombre,
          ofi.piso ? `Piso ${ofi.piso}` : "",
          ofi.numero ? `N.º ${ofi.numero}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          value: String(oId),
          label: ofi.nombre || "Oficina sin nombre",
          ...(sublabel ? { sublabel } : {}),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [oficinasList]);

  const selectedDireccionObj = useMemo(
    () =>
      form.direccionId
        ? direccionesList.find(
            (d) => String(getEntityId(d)) === String(form.direccionId),
          ) ?? null
        : null,
    [direccionesList, form.direccionId],
  );

  const selectedOficinaObj = useMemo(
    () =>
      form.oficinaId
        ? oficinasList.find(
            (o) => String(getEntityId(o)) === String(form.oficinaId),
          ) ?? null
        : null,
    [oficinasList, form.oficinaId],
  );

  const adscripcionesDirParams = useMemo(
    () => ({ direccionId: form.direccionId }),
    [form.direccionId],
  );

  const hasBackendDirectorVigente = Boolean(
    selectedDireccionObj?.directorVigente?.empleado,
  );

  const adscripcionesDirQuery = useQuery({
    queryKey: queryKeys.list("adscripcionempleado-vigentes", adscripcionesDirParams),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(adscripcionesDirParams, { signal }),
    enabled: Boolean(
      showOrgSection &&
        canVerAdscripcion &&
        form.direccionId &&
        !hasBackendDirectorVigente,
    ),
    staleTime: 1000 * 60 * 2,
  });

  // Vista previa informativa del superior efectivo automático (sin prellenar superiorId estático).
  const autoSuperiorPreview = useMemo(() => {
    if (!form.direccionId) return null;

    if (form.cargo === CARGO_EMPLEADO.DIRECTOR) {
      const parentId = selectedDireccionObj?.direccionPadreId;
      if (!parentId) return null;
      const parentDir = direccionesList.find(
        (d) => String(getEntityId(d)) === String(parentId),
      );
      const parentDirEmp = parentDir?.directorVigente?.empleado ?? null;
      if (parentDirEmp) {
        return {
          empleado: parentDirEmp,
          origenLabel: "Director/a de la Dirección padre",
        };
      }
      return null;
    }

    if (
      form.cargo === CARGO_EMPLEADO.EMPLEADO &&
      selectedOficinaObj?.responsableEfectivo?.empleado
    ) {
      const resp = selectedOficinaObj.responsableEfectivo;
      return {
        empleado: resp.empleado,
        origenLabel:
          resp.origen === "OFICINA"
            ? "Encargado/a de la oficina"
            : "Director/a de la dirección",
      };
    }

    const dirEmp = selectedDireccionObj?.directorVigente?.empleado ?? null;
    if (dirEmp && puedeSupervisarCargo(dirEmp.cargo, form.cargo)) {
      return {
        empleado: dirEmp,
        origenLabel: "Director/a de la dirección",
      };
    }

    const { items } = normalizeCollection(adscripcionesDirQuery.data);
    const directorAds = selectReferenteDireccion(
      items,
      form.direccionId,
      empleadoActivoMap,
    );
    if (!directorAds) return null;
    const dirEmpId =
      directorAds.empleadoId ??
      directorAds.empleado_id ??
      getEntityId(directorAds.empleado);
    const empObj =
      directorAds.empleado ||
      (dirEmpId != null ? empleadoActivoMap.get(String(dirEmpId)) : null);
    if (!empObj || !puedeSupervisarCargo(empObj.cargo, form.cargo)) return null;
    return {
      empleado: empObj,
      origenLabel: "Director/a de la dirección",
    };
  }, [
    adscripcionesDirQuery.data,
    direccionesList,
    empleadoActivoMap,
    form.cargo,
    form.direccionId,
    selectedDireccionObj,
    selectedOficinaObj,
  ]);

  const formId = "easy-nuevo-empleado-form";

  function handleCargoChange(nextCargo) {
    setForm((prev) => {
      const supEmp = prev.superiorId
        ? empleadoActivoMap.get(String(prev.superiorId))
        : null;
      const sigueValido =
        !prev.superiorId ||
        (supEmp && puedeSupervisarCargo(supEmp.cargo, nextCargo));
      return {
        ...prev,
        cargo: nextCargo,
        superiorId: sigueValido ? prev.superiorId : "",
      };
    });
  }

  function handleDireccionChange(val) {
    setForm((prev) => ({
      ...prev,
      direccionId: val,
      oficinaId: "",
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setSubmitError("");

    const nombre = form.nombre.trim();
    const apellido = form.apellido.trim();
    const rawDni = form.dni.trim();
    const legajo = form.legajo.trim();
    const email = form.email.trim();
    const telefono = form.telefono.trim();
    const cargo = form.cargo.trim();

    if (nombre.length < 2) {
      setSubmitError("El nombre es obligatorio y debe tener al menos 2 caracteres.");
      return;
    }

    if (apellido.length < 2) {
      setSubmitError(
        "El apellido es obligatorio y debe tener al menos 2 caracteres.",
      );
      return;
    }

    if (!rawDni) {
      setSubmitError("El DNI es obligatorio.");
      return;
    }

    const normalizedDni = rawDni.replace(/[.\-\s]/g, "");
    if (
      !DNI_ALLOWED_CHARS_REGEX.test(rawDni) ||
      !DNI_DIGITS_REGEX.test(normalizedDni)
    ) {
      setSubmitError(
        "El DNI ingresado no es válido. Debe contener entre 7 y 11 dígitos.",
      );
      return;
    }

    if (email && !EMAIL_REGEX.test(email)) {
      setSubmitError("El correo electrónico ingresado no tiene un formato válido.");
      return;
    }

    const payload = {
      nombre,
      apellido,
      dni: normalizedDni,
      ...(legajo ? { legajo } : {}),
      ...(email ? { email } : {}),
      ...(telefono ? { telefono } : {}),
      ...(cargo ? { cargo } : {}),
      superiorId: form.superiorId
        ? Number(form.superiorId) || form.superiorId
        : null,
    };

    setSaving(true);
    try {
      const response = await empleadoService.create(payload);
      const createdId = extractCreatedId(response);
      const createdEmpleado = unwrapEntity(response) || {
        ...(createdId !== "" ? { id: createdId } : {}),
        ...payload,
      };

      const fechaHoy = getTodayLocalIso();
      let adscripcionErrorMsg = "";
      if (showOrgSection && form.direccionId) {
        if (createdId != null && createdId !== "") {
          try {
            await adscripcionEmpleadoService.create({
              empleadoId: Number(createdId) || createdId,
              direccionId: Number(form.direccionId) || form.direccionId,
              oficinaId: form.oficinaId
                ? Number(form.oficinaId) || form.oficinaId
                : null,
              fechaDesde: fechaHoy,
            });
          } catch (adsErr) {
            adscripcionErrorMsg = extractErrorMessage(adsErr);
          }

          if (
            !adscripcionErrorMsg &&
            cargo === CARGO_EMPLEADO.ENCARGADO &&
            form.oficinaId &&
            canCrearResponsabilidad
          ) {
            try {
              await responsabilidadOficinaService.create({
                empleadoId: Number(createdId) || createdId,
                oficinaId: Number(form.oficinaId) || form.oficinaId,
                cargoResponsabilidad: CARGO_EMPLEADO.ENCARGADO,
                fechaDesde: fechaHoy,
              });
            } catch (respErr) {
              adscripcionErrorMsg = `Se vinculó el área, pero no se pudo registrar como Encargado/a responsable de la oficina: ${extractErrorMessage(respErr)}`;
            }
          }
        } else {
          adscripcionErrorMsg =
            "No se pudo obtener el ID del empleado recién creado para vincular su dirección.";
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.all("empleado") }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.all("adscripcionempleado"),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.all("responsabilidadoficina"),
        }),
      ]);

      if (adscripcionErrorMsg) {
        showWarning(
          "Empleado creado con advertencia",
          `El empleado quedó registrado, pero no se pudo vincular su pertenencia organizativa inicial: ${adscripcionErrorMsg}`,
        );
      } else {
        showSuccess("Empleado creado");
      }

      onCreated?.(createdEmpleado);
      onClose?.();
    } catch (err) {
      setSubmitError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      busy={saving}
      title="Nuevo empleado"
      subtitle="Registrá a una persona en la nómina para poder asignarle bienes o responsabilidades."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            disabled={saving}
            onClick={() => onClose?.()}
            className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
          >
            {saving && <ButtonSpinner />}
            <span>{saving ? "Guardando..." : "Crear empleado"}</span>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        {submitError && <ErrorMessage message={submitError} />}

        {/* Sección 1: Datos del empleado */}
        <section className="space-y-3">
          <h3 className="border-b border-outline-variant pb-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            1. Datos del empleado
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Nombre *</span>
              <input
                type="text"
                value={form.nombre}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej: María"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                minLength={2}
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Apellido *</span>
              <input
                type="text"
                value={form.apellido}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, apellido: e.target.value }))
                }
                placeholder="Ej: González"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                minLength={2}
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">DNI *</span>
              <input
                type="text"
                inputMode="numeric"
                value={form.dni}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, dni: e.target.value }))
                }
                placeholder="Ej: 32456789"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Legajo</span>
              <input
                type="text"
                value={form.legajo}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, legajo: e.target.value }))
                }
                placeholder="Ej: 10452"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="Ej: nombre@organismo.gob.ar"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Teléfono</span>
              <input
                type="tel"
                value={form.telefono}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, telefono: e.target.value }))
                }
                placeholder="Ej: 261 456-7890"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">
                Cargo jerárquico *
              </span>
              <select
                value={form.cargo}
                onChange={(e) => handleCargoChange(e.target.value)}
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
                required
              >
                {CARGOS_EMPLEADO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-on-surface-variant">
                Jerarquía: Director/a → Encargado/a → Empleado/a. Aparece en actas y remitos patrimoniales.
              </span>
            </label>

            {canVerEmpleado && (
              <div className="space-y-1 text-xs sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-on-surface">
                    Superior directo (opcional · sobrescritura manual)
                  </span>
                  {form.superiorId && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, superiorId: "" }))
                      }
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Usar automático
                    </button>
                  )}
                </div>
                <SearchableSelect
                  value={form.superiorId}
                  onChange={(val) =>
                    setForm((prev) => ({ ...prev, superiorId: val }))
                  }
                  options={superioresOptions}
                  placeholder={
                    superioresQuery.isLoading
                      ? "Cargando personal activo..."
                      : "Automático según estructura (recomendado)"
                  }
                  emptyMessage="Sin superiores de jerarquía compatible"
                  disabled={saving || superioresQuery.isLoading}
                />
                {!form.superiorId && autoSuperiorPreview ? (
                  <span className="block text-[11px] text-primary">
                    Superior efectivo automático:{" "}
                    <strong>
                      {[
                        autoSuperiorPreview.empleado.apellido,
                        autoSuperiorPreview.empleado.nombre,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </strong>{" "}
                    ({autoSuperiorPreview.origenLabel}).
                  </span>
                ) : !form.superiorId ? (
                  <span className="block text-[11px] text-on-surface-variant">
                    Se resolverá automáticamente según la Dirección u Oficina
                    donde quede adscripto el empleado.
                  </span>
                ) : null}
              </div>
            )}
          </div>
        </section>

        {/* Sección 2: Pertenencia organizativa inicial (opcional) */}
        {showOrgSection && (
          <section className="space-y-3 rounded border border-outline-variant bg-surface-container-low p-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
              2. Pertenencia organizativa inicial (opcional)
            </h3>

            <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-3 py-2 text-xs text-on-surface">
              <i
                className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Opcional: vinculá al empleado con su Dirección (y Oficina de
                referencia). Así el sistema sabrá automáticamente dónde ubicar
                los bienes que se le asignen y qué área mostrar en los
                comprobantes PDF.
              </span>
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 text-xs">
                <span className="font-medium text-on-surface">Dirección</span>
                <SearchableSelect
                  value={form.direccionId}
                  onChange={handleDireccionChange}
                  options={direccionesOptions}
                  placeholder={
                    direccionesQuery.isLoading
                      ? "Cargando direcciones..."
                      : "Seleccionar dirección..."
                  }
                  emptyMessage="Sin direcciones coincidentes"
                  disabled={saving || direccionesQuery.isLoading}
                />
              </div>

              {canVerOficina && (
                <div className="space-y-1 text-xs">
                  <span className="font-medium text-on-surface">
                    Oficina de referencia (opcional)
                  </span>
                  <SearchableSelect
                    value={form.oficinaId}
                    onChange={(val) =>
                      setForm((prev) => ({ ...prev, oficinaId: val }))
                    }
                    options={oficinasOptions}
                    placeholder={
                      !form.direccionId
                        ? "Elegí primero una dirección..."
                        : oficinasQuery.isLoading
                          ? "Cargando oficinas..."
                          : "Seleccionar oficina..."
                    }
                    emptyMessage="Sin oficinas activas en esta dirección"
                    disabled={
                      saving || !form.direccionId || oficinasQuery.isLoading
                    }
                  />
                </div>
              )}
            </div>
          </section>
        )}
      </form>
    </ModalBase>
  );
}

export default function EasyEmpleadoModal(props) {
  if (!props.open) return null;
  return <EasyEmpleadoModalBody {...props} />;
}
