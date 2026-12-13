// Modal unificado del Modo Fácil para crear y editar edificios, oficinas, depósitos y espacios comunes.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import {
  depositoService,
  direccionService,
  edificioService,
  empresaService,
  oficinaService,
  ubicacionService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { showSuccess } from "@/utils/alerts";

const NO_PAGINATION_PARAMS = Object.freeze({ noPagination: true });

const MODAL_META = Object.freeze({
  EDIFICIO: {
    createTitle: "Nuevo edificio",
    editTitle: "Editar edificio",
    createSubtitle:
      "Registrá una sede institucional para organizar sus oficinas, depósitos y espacios comunes.",
    editSubtitle: "Actualizá los datos principales de la sede institucional.",
    createButton: "Crear edificio",
    editButton: "Guardar cambios",
    createdToast: "Edificio creado",
    updatedToast: "Edificio actualizado",
  },
  OFICINA: {
    createTitle: "Nueva oficina",
    editTitle: "Editar oficina",
    createSubtitle:
      "Registrá una oficina operativa vinculada a su dirección organizativa.",
    editSubtitle: "Actualizá los datos de la oficina seleccionada.",
    createButton: "Crear oficina",
    editButton: "Guardar cambios",
    createdToast: "Oficina creada",
    updatedToast: "Oficina actualizada",
  },
  DEPOSITO: {
    createTitle: "Nuevo depósito",
    editTitle: "Editar depósito",
    createSubtitle:
      "Registrá un espacio de resguardo para bienes e insumos dentro del edificio.",
    editSubtitle: "Actualizá los datos del depósito seleccionado.",
    createButton: "Crear depósito",
    editButton: "Guardar cambios",
    createdToast: "Depósito creado",
    updatedToast: "Depósito actualizado",
  },
  ESPACIO_COMUN: {
    createTitle: "Nuevo espacio común",
    editTitle: "Editar espacio común",
    createSubtitle:
      "Registrá un área general del edificio para poder ubicar bienes de uso común.",
    editSubtitle: "Actualizá los datos del espacio común seleccionado.",
    createButton: "Crear espacio común",
    editButton: "Guardar cambios",
    createdToast: "Espacio común creado",
    updatedToast: "Espacio común actualizado",
  },
});

function buildInitialForm(entityType, initialData) {
  if (entityType === "EDIFICIO") {
    const rawEmpId =
      initialData?.empresaId ??
      initialData?.empresa_id ??
      getEntityId(initialData?.empresa);
    return {
      empresaId: rawEmpId != null && rawEmpId !== "" ? String(rawEmpId) : "",
      nombre: initialData?.nombre ?? "",
      codigo: initialData?.codigo ?? "",
      direccion: initialData?.direccion ?? initialData?.domicilio ?? "",
      localidad: initialData?.localidad ?? "",
    };
  }

  if (entityType === "OFICINA") {
    const rawDirId =
      initialData?.direccionId ??
      initialData?.direccion_id ??
      getEntityId(initialData?.direccion);
    return {
      direccionId: rawDirId != null && rawDirId !== "" ? String(rawDirId) : "",
      nombre: initialData?.nombre ?? "",
      numero: initialData?.numero ?? "",
      piso: initialData?.piso ?? initialData?.ubicacion?.piso ?? "",
      internoTelefonico:
        initialData?.internoTelefonico ?? initialData?.interno_telefonico ?? "",
    };
  }

  if (entityType === "DEPOSITO") {
    return {
      nombre: initialData?.nombre ?? "",
      codigo: initialData?.codigo ?? "",
      descripcion: initialData?.descripcion ?? "",
    };
  }

  return {
    nombre: initialData?.nombre ?? "",
    piso: initialData?.piso ?? "",
    sector: initialData?.sector ?? "",
    descripcion: initialData?.descripcion ?? "",
  };
}

function EasyInfraestructuraModalBody({
  entityType,
  mode = "create",
  initialData = null,
  edificio = null,
  onClose,
  onSaved,
}) {
  const queryClient = useQueryClient();
  const { can } = useAuth();

  const isEdit = mode === "edit";
  const meta = MODAL_META[entityType] || MODAL_META.EDIFICIO;
  const edificioId = edificio ? getEntityId(edificio) : null;
  const entityId = initialData ? getEntityId(initialData) : null;

  const canVerEmpresa = can(permiso(ACCIONES.VER, RECURSOS.EMPRESA));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));

  const [form, setForm] = useState(() =>
    buildInitialForm(entityType, isEdit ? initialData : null),
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const empresasQuery = useQuery({
    queryKey: queryKeys.list("empresa", NO_PAGINATION_PARAMS),
    queryFn: ({ signal }) =>
      empresaService.getAll(NO_PAGINATION_PARAMS, { signal }),
    enabled: entityType === "EDIFICIO" && canVerEmpresa,
    staleTime: 1000 * 60 * 5,
  });

  const direccionesQuery = useQuery({
    queryKey: queryKeys.list("direccion", NO_PAGINATION_PARAMS),
    queryFn: ({ signal }) =>
      direccionService.getAll(NO_PAGINATION_PARAMS, { signal }),
    enabled: entityType === "OFICINA" && canVerDireccion,
    staleTime: 1000 * 60 * 5,
  });

  const empresasActivas = useMemo(() => {
    const { items } = normalizeCollection(empresasQuery.data);
    const activas = items.filter(
      (emp) => emp.activo !== false && !emp.deletedAt && !emp.eliminado,
    );
    return activas.length > 0 ? activas : items;
  }, [empresasQuery.data]);

  const empresasOptions = useMemo(
    () =>
      empresasActivas.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: emp.nombre || emp.razonSocial || `Empresa #${eId}`,
        };
      }),
    [empresasActivas],
  );

  const direccionesOptions = useMemo(() => {
    const { items } = normalizeCollection(direccionesQuery.data);
    return items
      .filter((dir) => dir.activo !== false && !dir.deletedAt && !dir.eliminado)
      .map((dir) => {
        const dId = getEntityId(dir);
        return {
          value: String(dId),
          label: dir.nombre || `Dirección #${dId}`,
        };
      });
  }, [direccionesQuery.data]);

  // Preselecciona automáticamente la única empresa activa al crear un edificio.
  const effectiveEmpresaId =
    entityType === "EDIFICIO"
      ? form.empresaId ||
        (!isEdit && empresasActivas.length === 1
          ? String(getEntityId(empresasActivas[0]))
          : "")
      : "";

  const formId = `easy-infra-form-${entityType.toLowerCase()}`;

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setSubmitError("");
    const nombre = String(form.nombre ?? "").trim();
    if (!nombre) {
      setSubmitError("El nombre es obligatorio.");
      return;
    }

    if (entityType === "EDIFICIO") {
      const direccion = String(form.direccion ?? "").trim();
      if (!effectiveEmpresaId) {
        setSubmitError("Seleccioná la empresa a la que pertenece el edificio.");
        return;
      }
      if (!direccion) {
        setSubmitError("El domicilio es obligatorio.");
        return;
      }
    }

    if (entityType === "OFICINA" && !form.direccionId) {
      setSubmitError("Seleccioná la dirección organizativa de la oficina.");
      return;
    }

    setSaving(true);
    try {
      let saved = null;

      if (entityType === "EDIFICIO") {
        const codigo = String(form.codigo ?? "").trim();
        const direccion = String(form.direccion ?? "").trim();
        const localidad = String(form.localidad ?? "").trim();
        const empresaIdValue = Number(effectiveEmpresaId) || effectiveEmpresaId;

        if (isEdit) {
          saved = await edificioService.update(entityId, {
            empresaId: empresaIdValue,
            nombre,
            direccion,
            codigo: codigo || null,
            localidad: localidad || null,
          });
        } else {
          saved = await edificioService.create({
            empresaId: empresaIdValue,
            nombre,
            direccion,
            ...(codigo ? { codigo } : {}),
            ...(localidad ? { localidad } : {}),
            activo: true,
          });
        }

        await queryClient.invalidateQueries({
          queryKey: queryKeys.all("edificio"),
        });
      } else if (entityType === "OFICINA") {
        const direccionIdValue = Number(form.direccionId) || form.direccionId;
        const numero = String(form.numero ?? "").trim();
        const piso = String(form.piso ?? "").trim();
        const internoTelefonico = String(form.internoTelefonico ?? "").trim();

        if (isEdit) {
          saved = await oficinaService.update(entityId, {
            direccionId: direccionIdValue,
            nombre,
            numero: numero || null,
            piso: piso || null,
            internoTelefonico: internoTelefonico || null,
          });

          const linkedUbicacionId =
            initialData?.ubicacionId ??
            initialData?.ubicacion_id ??
            getEntityId(initialData?.ubicacion);
          const prevNombre = String(initialData?.nombre ?? "").trim();
          const prevPiso =
            String(
              initialData?.piso ?? initialData?.ubicacion?.piso ?? "",
            ).trim() || null;
          const nextPiso = piso || null;

          if (
            linkedUbicacionId &&
            (nombre !== prevNombre || nextPiso !== prevPiso)
          ) {
            try {
              await ubicacionService.update(linkedUbicacionId, {
                nombre,
                piso: nextPiso,
              });
            } catch {
              // Sincronización silenciosa para no bloquear el guardado principal.
            }
          }
        } else {
          saved = await oficinaService.create({
            edificioId: Number(edificioId) || edificioId,
            direccionId: direccionIdValue,
            nombre,
            ...(numero ? { numero } : {}),
            ...(piso ? { piso } : {}),
            ...(internoTelefonico ? { internoTelefonico } : {}),
            activo: true,
          });
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.all("oficina") }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("ubicacion"),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("edificio"),
          }),
        ]);
      } else if (entityType === "DEPOSITO") {
        const codigo = String(form.codigo ?? "").trim();
        const descripcion = String(form.descripcion ?? "").trim();

        if (isEdit) {
          saved = await depositoService.update(entityId, {
            nombre,
            codigo: codigo || null,
            descripcion: descripcion || null,
          });

          const linkedUbicacionId =
            initialData?.ubicacionId ??
            initialData?.ubicacion_id ??
            getEntityId(initialData?.ubicacion);
          const prevNombre = String(initialData?.nombre ?? "").trim();

          if (linkedUbicacionId && nombre !== prevNombre) {
            try {
              await ubicacionService.update(linkedUbicacionId, { nombre });
            } catch {
              // Sincronización silenciosa para no bloquear el guardado principal.
            }
          }
        } else {
          saved = await depositoService.create({
            edificioId: Number(edificioId) || edificioId,
            nombre,
            ...(codigo ? { codigo } : {}),
            ...(descripcion ? { descripcion } : {}),
            activo: true,
          });
        }

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("deposito"),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("ubicacion"),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("edificio"),
          }),
        ]);
      } else if (entityType === "ESPACIO_COMUN") {
        const piso = String(form.piso ?? "").trim();
        const sector = String(form.sector ?? "").trim();
        const descripcion = String(form.descripcion ?? "").trim();

        if (isEdit) {
          saved = await ubicacionService.update(entityId, {
            nombre,
            piso: piso || null,
            sector: sector || null,
            descripcion: descripcion || null,
          });
        } else {
          saved = await ubicacionService.create({
            edificioId: Number(edificioId) || edificioId,
            tipo: "EDIFICIO",
            nombre,
            ...(piso ? { piso } : {}),
            ...(sector ? { sector } : {}),
            ...(descripcion ? { descripcion } : {}),
            activo: true,
          });
        }

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("ubicacion"),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.all("edificio"),
          }),
        ]);
      }

      showSuccess(isEdit ? meta.updatedToast : meta.createdToast);
      onSaved?.(saved, { entityType, mode });
      onClose?.();
    } catch (err) {
      setSubmitError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const contextSubtitle =
    entityType !== "EDIFICIO" && edificio?.nombre
      ? `${isEdit ? meta.editSubtitle : meta.createSubtitle} Edificio: ${edificio.nombre}.`
      : isEdit
        ? meta.editSubtitle
        : meta.createSubtitle;

  return (
    <ModalBase
      open
      onClose={onClose}
      busy={saving}
      title={isEdit ? meta.editTitle : meta.createTitle}
      subtitle={contextSubtitle}
      maxWidthClass="max-w-xl"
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
            <span>
              {saving
                ? "Guardando..."
                : isEdit
                  ? meta.editButton
                  : meta.createButton}
            </span>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {submitError && <ErrorMessage message={submitError} />}

        {entityType === "ESPACIO_COMUN" && (
          <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-3 py-2 text-xs text-on-surface">
            <i
              className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              Solo para áreas generales del edificio que no son oficina ni
              depósito (ej. hall, pasillo, playón o recepción).
            </span>
          </p>
        )}

        {entityType === "EDIFICIO" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">Empresa *</span>
              <SearchableSelect
                value={effectiveEmpresaId}
                onChange={(val) => setForm((prev) => ({ ...prev, empresaId: val }))}
                options={empresasOptions}
                placeholder={
                  empresasQuery.isLoading
                    ? "Cargando empresas..."
                    : "Seleccionar empresa..."
                }
                emptyMessage="Sin empresas coincidentes"
                disabled={saving || empresasQuery.isLoading}
                required
              />
            </div>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Nombre *</span>
              <input
                type="text"
                value={form.nombre}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej: Sede Central"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Código</span>
              <input
                type="text"
                value={form.codigo}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, codigo: e.target.value }))
                }
                placeholder="Ej: ED-01"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Domicilio *</span>
              <input
                type="text"
                value={form.direccion}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, direccion: e.target.value }))
                }
                placeholder="Ej: Av. San Martín 1250"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Localidad</span>
              <input
                type="text"
                value={form.localidad}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, localidad: e.target.value }))
                }
                placeholder="Ej: Mendoza"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>
          </div>
        )}

        {entityType === "OFICINA" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">
                Nombre de la oficina *
              </span>
              <input
                type="text"
                value={form.nombre}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej: Mesa de Entradas"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <div className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">
                Dirección organizativa *
              </span>
              <SearchableSelect
                value={form.direccionId}
                onChange={(val) =>
                  setForm((prev) => ({ ...prev, direccionId: val }))
                }
                options={direccionesOptions}
                placeholder={
                  direccionesQuery.isLoading
                    ? "Cargando direcciones..."
                    : "Seleccionar dirección..."
                }
                emptyMessage="Sin direcciones coincidentes"
                disabled={saving || direccionesQuery.isLoading}
                required
              />
            </div>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Número</span>
              <input
                type="text"
                value={form.numero}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, numero: e.target.value }))
                }
                placeholder="Ej: 204"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Piso</span>
              <input
                type="text"
                value={form.piso}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, piso: e.target.value }))
                }
                placeholder="Ej: 2 / PB"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">
                Interno telefónico
              </span>
              <input
                type="text"
                value={form.internoTelefonico}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    internoTelefonico: e.target.value,
                  }))
                }
                placeholder="Ej: 4120"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>
          </div>
        )}

        {entityType === "DEPOSITO" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">
                Nombre del depósito *
              </span>
              <input
                type="text"
                value={form.nombre}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej: Depósito Central"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Código</span>
              <input
                type="text"
                value={form.codigo}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, codigo: e.target.value }))
                }
                placeholder="Ej: DEP-01"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">Descripción</span>
              <textarea
                rows={3}
                value={form.descripcion}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, descripcion: e.target.value }))
                }
                placeholder="Detalle opcional sobre el tipo de resguardo o acceso..."
                className="w-full rounded border border-outline bg-surface p-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>
          </div>
        )}

        {entityType === "ESPACIO_COMUN" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">
                Nombre del espacio común *
              </span>
              <input
                type="text"
                value={form.nombre}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej: Hall de entrada"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                required
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Piso</span>
              <input
                type="text"
                value={form.piso}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, piso: e.target.value }))
                }
                placeholder="Ej: PB / 1"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-on-surface">Sector / ala</span>
              <input
                type="text"
                value={form.sector}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sector: e.target.value }))
                }
                placeholder="Ej: Ala Norte"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-on-surface">Descripción</span>
              <textarea
                rows={3}
                value={form.descripcion}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, descripcion: e.target.value }))
                }
                placeholder="Referencia adicional del área general..."
                className="w-full rounded border border-outline bg-surface p-2.5 text-sm text-on-surface focus-ring"
                disabled={saving}
              />
            </label>
          </div>
        )}
      </form>
    </ModalBase>
  );
}

export default function EasyInfraestructuraModal(props) {
  if (!props.open || !props.entityType) return null;
  return <EasyInfraestructuraModalBody {...props} />;
}
