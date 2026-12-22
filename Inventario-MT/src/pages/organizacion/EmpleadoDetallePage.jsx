// Legajo relacional de empleado: adscripciones, responsabilidades de oficina, bienes y usuario 0..1.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  useAdscripcionEmpleado,
  useAsignacion,
  useAutorizacionUso,
  useBien,
  useDireccion,
  useEmpleado,
  useOficina,
  useResponsabilidadOficina,
  useUsuario,
} from "@/hooks";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  CARGOS_EMPLEADO_OPTIONS,
  CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS,
  CARGO_EMPLEADO,
  esJerarquiaValida,
  normalizarCargoEmpleado,
  puedeSupervisarCargo,
  sonFechasCoherentes,
} from "@/domain";
import {
  extractErrorMessage,
  formatDateValue,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import DataTable from "@/components/base/DataTable";
import DataView from "@/components/base/DataView";
import SearchableSelect from "@/components/base/SearchableSelect";
import DetailSkeleton from "@/components/base/DetailSkeleton";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

function esRegistroActivo(item) {
  return (
    item?.activo !== false &&
    !item?.deletedAt &&
    !item?.eliminado &&
    !item?.eliminadoEn
  );
}

const SUPERIOR_ORIGEN_LABELS = Object.freeze({
  MANUAL: "Manual",
  ENCARGADO_OFICINA: "Automático (Encargado)",
  DIRECTOR_DIRECCION: "Automático (Director)",
  DIRECTOR_PADRE: "Automático (Dir. padre)",
});

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const empleado = useEmpleado();
  const adscripciones = useAdscripcionEmpleado();
  const responsabilidades = useResponsabilidadOficina();
  const asignaciones = useAsignacion();
  const autorizaciones = useAutorizacionUso();
  const direcciones = useDireccion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const oficinas = useOficina({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const usuarios = useUsuario({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const d of direcciones.data) map.set(String(getEntityId(d)), d);
    return map;
  }, [direcciones.data]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    for (const o of oficinas.data) map.set(String(getEntityId(o)), o);
    return map;
  }, [oficinas.data]);

  const direccionesOptions = useMemo(
    () =>
      direcciones.data.filter(esRegistroActivo).map((d) => {
        const dId = getEntityId(d);
        return {
          value: String(dId),
          label: d.nombre || `Dirección #${dId}`,
          sublabel: `#${dId}`,
        };
      }),
    [direcciones.data],
  );

  const oficinasOptions = useMemo(
    () =>
      oficinas.data.filter(esRegistroActivo).map((o) => {
        const oId = getEntityId(o);
        return {
          value: String(oId),
          label: o.nombre || `Oficina #${oId}`,
          sublabel: `#${oId}`,
        };
      }),
    [oficinas.data],
  );

  const [activeTab, setActiveTab] = useState("adscripciones");
  const [formError, setFormError] = useState("");
  const [showEditForm, setShowEditForm] = useState(false);

  // Carga bajo demanda: catálogos solo cuando la sección que los usa está activa.
  const empleadosCatalogo = useEmpleado({
    autoFetch: showEditForm,
    initialParams: { noPagination: true },
  });
  const bienes = useBien({
    autoFetch: activeTab === "tenencia",
    initialParams: { noPagination: true },
  });
  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienes.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienes.data]);

  function renderBienLink(bienId, bienObj) {
    if (!bienId) return "—";
    const b = bienObj || bienMap.get(String(bienId));
    const label = b
      ? [b.numeroPatrimonio || `#${bienId}`, b.descripcion || b.nombre]
          .filter(Boolean)
          .join(" — ")
      : `Bien #${bienId}`;
    return (
      <Link
        to={`/inventario/bienes/${bienId}`}
        className="text-primary underline"
      >
        {label}
      </Link>
    );
  }

  // Nombre del superior: el registro solo trae superiorId, se resuelve con fetchOne.
  const superior = useEmpleado({ autoFetch: false });
  const superiorFetchOne = superior.fetchOne;
  const superiorIdRef = empleado.item?.superiorId ?? null;
  useEffect(() => {
    if (superiorIdRef != null) superiorFetchOne(superiorIdRef).catch(() => {});
  }, [superiorIdRef, superiorFetchOne]);
  const superiorReg =
    superiorIdRef != null &&
    String(getEntityId(superior.item ?? {})) === String(superiorIdRef)
      ? superior.item
      : null;

  const [editForm, setEditForm] = useState({
    nombre: "",
    apellido: "",
    dni: "",
    legajo: "",
    cargo: "",
    telefono: "",
    email: "",
    superiorId: "",
  });

  const superioresOptions = useMemo(
    () =>
      empleadosCatalogo.data
        .filter((emp) => {
          const eId = getEntityId(emp);
          if (String(eId) === String(id)) return false;
          if (emp.activo === false || emp.deletedAt || emp.eliminado) {
            return false;
          }
          return puedeSupervisarCargo(emp.cargo, editForm.cargo);
        })
        .map((emp) => {
          const eId = getEntityId(emp);
          const cargoLabel = normalizarCargoEmpleado(emp.cargo) || emp.cargo || "";
          return {
            value: String(eId),
            label: `${emp.apellido}, ${emp.nombre}`,
            sublabel: [cargoLabel, `#${eId}`].filter(Boolean).join(" · "),
          };
        }),
    [empleadosCatalogo.data, editForm.cargo, id],
  );

  const [adsForm, setAdsForm] = useState({
    direccionId: "",
    oficinaId: "",
    observaciones: "",
    fechaDesde: "",
    fechaHasta: "",
  });

  const oficinasAdscripcionOptions = useMemo(() => {
    if (!adsForm.direccionId) return [];
    return oficinas.data
      .filter(
        (o) =>
          esRegistroActivo(o) &&
          String(o.direccionId) === String(adsForm.direccionId),
      )
      .map((o) => {
        const oId = getEntityId(o);
        return {
          value: String(oId),
          label: o.nombre || `Oficina #${oId}`,
          sublabel: `#${oId}`,
        };
      });
  }, [oficinas.data, adsForm.direccionId]);
  const [respForm, setRespForm] = useState({
    oficinaId: "",
    cargoResponsabilidad: CARGO_EMPLEADO.ENCARGADO,
    fechaDesde: "",
    fechaHasta: "",
  });

  const { fetchOne, fetchEstructura, fetchDependencias } = empleado;
  const { fetchPorEmpleado: fetchAdsEmpleado } = adscripciones;
  const { fetchPorEmpleado: fetchRespEmpleado } = responsabilidades;
  const { fetchPorEmpleado: fetchAsigEmpleado } = asignaciones;
  const { fetchAll: fetchAutorizaciones } = autorizaciones;

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    fetchEstructura(id).catch(() => {});
    fetchDependencias(id).catch(() => {});
    fetchAdsEmpleado(id).catch(() => {});
    fetchRespEmpleado(id).catch(() => {});
    fetchAsigEmpleado(id).catch(() => {});
    fetchAutorizaciones({ empleadoId: id }).catch(() => {});
  }, [
    id,
    fetchOne,
    fetchEstructura,
    fetchDependencias,
    fetchAdsEmpleado,
    fetchRespEmpleado,
    fetchAsigEmpleado,
    fetchAutorizaciones,
  ]);

  const autorizacionesEmpleado = autorizaciones.data.filter(
    (a) => !a.empleadoId || String(a.empleadoId) === String(id),
  );
  const cuentaVinculada = usuarios.data.find(
    (u) => String(u.empleadoId) === String(id),
  );

  const [adsFormOpen, setAdsFormOpen] = useState(false);
  const tieneAdscripcionVigente = adscripciones.data.some((a) => !a.fechaHasta);
  const mostrarAdsForm =
    adsFormOpen || (!adscripciones.loading && !tieneAdscripcionVigente);

  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [devolucionTarget, setDevolucionTarget] = useState(null);
  const [pdfModalTarget, setPdfModalTarget] = useState(null);
  const [autFormOpen, setAutFormOpen] = useState(false);
  const [autForm, setAutForm] = useState({ bienId: "", observaciones: "" });

  const bienesOptions = useMemo(
    () =>
      bienes.data
        .filter((b) => b.estado !== "BAJA")
        .map((b) => {
          const bId = getEntityId(b);
          return {
            value: String(bId),
            label:
              [b.numeroPatrimonio, b.descripcion || b.nombre]
                .filter(Boolean)
                .join(" — ") || `Bien #${bId}`,
            sublabel: `#${bId}`,
          };
        }),
    [bienes.data],
  );

  async function refreshTenenciaEmpleado() {
    await Promise.allSettled([
      asignaciones.fetchPorEmpleado(id),
      fetchOne(id, { force: true }),
      fetchDependencias(id, { force: true }),
    ]);
  }

  async function handleCrearAutorizacion(event) {
    event.preventDefault();
    setFormError("");
    try {
      await autorizaciones.create({
        bienId: Number(autForm.bienId) || autForm.bienId,
        empleadoId: Number(id) || id,
        ...(autForm.observaciones.trim()
          ? { observaciones: autForm.observaciones.trim() }
          : {}),
      });
      showSuccess("Autorización otorgada correctamente");
      setAutForm({ bienId: "", observaciones: "" });
      setAutFormOpen(false);
      await fetchAutorizaciones({ empleadoId: id });
    } catch (err) {
      showError("Error al otorgar la autorización", extractErrorMessage(err));
    }
  }

  async function handleDesactivarAutorizacion(autId) {
    try {
      await autorizaciones.desactivar(autId);
      showSuccess("Autorización desactivada");
      await fetchAutorizaciones({ empleadoId: id });
    } catch (err) {
      showError(
        "Error al desactivar la autorización",
        extractErrorMessage(err),
      );
    }
  }

  async function handleCrearAdscripcion(event) {
    event.preventDefault();
    setFormError("");
    if (!sonFechasCoherentes(adsForm.fechaDesde, adsForm.fechaHasta)) {
      setFormError(
        "La fecha de fin no puede ser anterior a la fecha de inicio.",
      );
      return;
    }
    try {
      await adscripciones.create({
        empleadoId: Number(id) || id,
        direccionId: Number(adsForm.direccionId) || adsForm.direccionId,
        ...(adsForm.oficinaId
          ? { oficinaId: Number(adsForm.oficinaId) || adsForm.oficinaId }
          : {}),
        ...(adsForm.observaciones.trim()
          ? { observaciones: adsForm.observaciones.trim() }
          : {}),
        ...(adsForm.fechaDesde ? { fechaDesde: adsForm.fechaDesde } : {}),
        ...(adsForm.fechaHasta ? { fechaHasta: adsForm.fechaHasta } : {}),
      });
      setAdsForm({
        direccionId: "",
        oficinaId: "",
        observaciones: "",
        fechaDesde: "",
        fechaHasta: "",
      });
      setAdsFormOpen(false);
      await adscripciones.fetchPorEmpleado(id);
    } catch {
      // Error gestionado por el hook.
    }
  }

  async function handleCrearResponsabilidad(event) {
    event.preventDefault();
    setFormError("");
    if (!sonFechasCoherentes(respForm.fechaDesde, respForm.fechaHasta)) {
      setFormError(
        "La fecha de fin no puede ser anterior a la fecha de inicio.",
      );
      return;
    }
    try {
      await responsabilidades.create({
        empleadoId: Number(id) || id,
        oficinaId: Number(respForm.oficinaId) || respForm.oficinaId,
        cargoResponsabilidad: respForm.cargoResponsabilidad.trim(),
        ...(respForm.fechaDesde ? { fechaDesde: respForm.fechaDesde } : {}),
        ...(respForm.fechaHasta ? { fechaHasta: respForm.fechaHasta } : {}),
      });
      setRespForm({
        oficinaId: "",
        cargoResponsabilidad: CARGO_EMPLEADO.ENCARGADO,
        fechaDesde: "",
        fechaHasta: "",
      });
      await Promise.allSettled([
        responsabilidades.fetchPorEmpleado(id),
        empleado.fetchOne(id, { force: true }),
      ]);
    } catch {
      // Error gestionado por el hook.
    }
  }

  const tabs = [
    {
      key: "adscripciones",
      label: "Asignaciones de puesto o área",
      count: adscripciones.data.length,
    },
    {
      key: "responsabilidades",
      label: "Oficinas de las cuales es responsable",
      count: responsabilidades.data.length,
    },
    {
      key: "tenencia",
      label: "Tenencia y autorizaciones de uso",
      count: asignaciones.data.length + autorizacionesEmpleado.length,
    },
    { key: "usuario", label: "Cuenta de usuario y estructura" },
  ];

  const reg = empleado.item;

  function handleAbrirEdicion() {
    if (!reg) return;
    if (showEditForm) {
      setShowEditForm(false);
      setFormError("");
      return;
    }
    setEditForm({
      nombre: reg.nombre ?? "",
      apellido: reg.apellido ?? "",
      dni: reg.dni ?? reg.documento ?? "",
      legajo: reg.legajo ?? "",
      cargo: normalizarCargoEmpleado(reg.cargo) || CARGO_EMPLEADO.EMPLEADO,
      telefono: reg.telefono ?? "",
      email: reg.email ?? "",
      superiorId: String(reg.superiorId ?? ""),
    });
    setFormError("");
    setShowEditForm(true);
  }

  async function handleGuardarEdicion(event) {
    event.preventDefault();
    setFormError("");

    if (!editForm.nombre.trim() || !editForm.apellido.trim()) {
      setFormError("Nombre y apellido son obligatorios.");
      return;
    }

    if (!editForm.dni.trim()) {
      setFormError("El DNI del empleado es obligatorio.");
      return;
    }

    const empId = getEntityId(reg) || id;
    if (!esJerarquiaValida(empId, editForm.superiorId)) {
      setFormError(
        "Un empleado no puede asignarse a sí mismo como superior directo.",
      );
      return;
    }

    const ok = await confirmAction({
      title: "¿Guardar cambios del empleado?",
      confirmText: "Sí, guardar",
    });
    if (!ok) return;

    const payload = {
      nombre: editForm.nombre.trim(),
      apellido: editForm.apellido.trim(),
      dni: editForm.dni.trim(),
      ...(editForm.legajo.trim() ? { legajo: editForm.legajo.trim() } : {}),
      ...(editForm.cargo.trim() ? { cargo: editForm.cargo.trim() } : {}),
      ...(editForm.telefono.trim()
        ? { telefono: editForm.telefono.trim() }
        : {}),
      ...(editForm.email.trim() ? { email: editForm.email.trim() } : {}),
      superiorId: editForm.superiorId
        ? Number(editForm.superiorId) || editForm.superiorId
        : null,
    };

    try {
      await empleado.update(empId, payload);
      await empleado.fetchOne(empId);
      setShowEditForm(false);
      showSuccess("Empleado actualizado");
    } catch (err) {
      showError("Error al actualizar empleado", extractErrorMessage(err));
    }
  }

  async function handleActivar() {
    const empId = getEntityId(reg) || id;
    const ok = await confirmAction({
      title: "¿Activar empleado?",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await empleado.activar(empId);
      await empleado.fetchOne(empId);
      showSuccess("Empleado activado");
    } catch (err) {
      showError("Error al activar", extractErrorMessage(err));
    }
  }

  async function handleDesactivar() {
    const empId = getEntityId(reg) || id;
    const ok = await confirmAction({
      title: "¿Desactivar empleado?",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await empleado.desactivar(empId);
      await empleado.fetchOne(empId);
      showSuccess("Empleado desactivado");
    } catch (err) {
      showError("Error al desactivar", extractErrorMessage(err));
    }
  }

  async function handleRestaurar() {
    const empId = getEntityId(reg) || id;
    const ok = await confirmRestore("este empleado");
    if (!ok) return;
    try {
      await empleado.restaurar(empId);
      await empleado.fetchOne(empId);
      showSuccess("Empleado restaurado");
    } catch (err) {
      showError("Error al restaurar", extractErrorMessage(err));
    }
  }

  async function handleEliminar() {
    const empId = getEntityId(reg) || id;
    const ok = await confirmDelete("este empleado");
    if (!ok) return;
    try {
      await empleado.remove(empId);
      showSuccess("Empleado eliminado");
      navigate("/organizacion/empleados");
    } catch (err) {
      showError("Error al eliminar", extractErrorMessage(err));
    }
  }

  const combinedError =
    formError ||
    extractErrorMessage(
      empleado.error ||
        adscripciones.error ||
        responsabilidades.error ||
        asignaciones.error ||
        autorizaciones.error,
    );

  if (!reg && !empleado.error) {
    return <DetailSkeleton cards={2} />;
  }

  const estaActivo = reg?.activo !== false;
  const estaEliminado = Boolean(reg?.deletedAt || reg?.eliminado);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización · Legajo de personal"
        title={
          reg
            ? `Empleado: ${[reg.apellido, reg.nombre].filter(Boolean).join(", ")}`
            : `Empleado #${id}`
        }
        description="Separa cuatro conceptos: dónde está adscrito (a qué área, departamento u oficina pertenece funcionalmente este empleado dentro de la organización), qué jefatura ejerce (si corresponde), qué bienes tiene asignados y qué permisos de uso posee."
        backTo="/organizacion/empleados"
        backLabel="Volver a empleados"
        actions={
          reg && (
            <>
              {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && (
                <button
                  type="button"
                  onClick={handleAbrirEdicion}
                  className="rounded border border-primary px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container"
                >
                  {showEditForm ? "Cerrar edición" : "Editar"}
                </button>
              )}
              {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) &&
                !estaActivo &&
                !estaEliminado && (
                  <button
                    type="button"
                    onClick={handleActivar}
                    className="rounded border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Activar
                  </button>
                )}
              {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) &&
                estaActivo &&
                !estaEliminado && (
                  <button
                    type="button"
                    onClick={handleDesactivar}
                    className="rounded border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Desactivar
                  </button>
                )}
              {estaEliminado
                ? can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && (
                    <button
                      type="button"
                      onClick={handleRestaurar}
                      className="rounded border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                    >
                      Restaurar
                    </button>
                  )
                : can(permiso(ACCIONES.BORRAR, RECURSOS.EMPLEADO)) && (
                    <button
                      type="button"
                      onClick={handleEliminar}
                      className="rounded border border-error bg-surface px-3 py-1.5 text-xs font-semibold text-error hover:bg-error-container"
                    >
                      Eliminar
                    </button>
                  )}
            </>
          )
        }
      />

      <ErrorMessage message={combinedError} />
      {empleado.loading && <LoadingSpinner label="Actualizando legajo..." />}

      {showEditForm &&
        reg &&
        can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && (
          <SectionCard
            title={`Editar empleado #${getEntityId(reg)}`}
            subtitle="Valida no autorreferencia en superiorId"
            focusKey={`edit-empleado-${getEntityId(reg)}`}
          >
            <form
              onSubmit={handleGuardarEdicion}
              className="grid gap-3 md:grid-cols-3"
            >
              <label className="space-y-1 text-xs">
                <span>Nombre *</span>
                <input
                  value={editForm.nombre}
                  onChange={(e) =>
                    setEditForm({ ...editForm, nombre: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  required
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>Apellido *</span>
                <input
                  value={editForm.apellido}
                  onChange={(e) =>
                    setEditForm({ ...editForm, apellido: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  required
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>DNI *</span>
                <input
                  value={editForm.dni}
                  onChange={(e) =>
                    setEditForm({ ...editForm, dni: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  required
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>Legajo</span>
                <input
                  value={editForm.legajo}
                  onChange={(e) =>
                    setEditForm({ ...editForm, legajo: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>Cargo jerárquico *</span>
                <select
                  value={editForm.cargo}
                  onChange={(e) => {
                    const nextCargo = e.target.value;
                    const supEmp = editForm.superiorId
                      ? empleadosCatalogo.data.find(
                          (emp) =>
                            String(getEntityId(emp)) ===
                            String(editForm.superiorId),
                        )
                      : null;
                    const sigueValido =
                      !editForm.superiorId ||
                      (supEmp && puedeSupervisarCargo(supEmp.cargo, nextCargo));
                    setEditForm({
                      ...editForm,
                      cargo: nextCargo,
                      superiorId: sigueValido ? editForm.superiorId : "",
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
              <label className="space-y-1 text-xs">
                <span>Teléfono</span>
                <input
                  type="tel"
                  value={editForm.telefono}
                  onChange={(e) =>
                    setEditForm({ ...editForm, telefono: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>Correo electrónico</span>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                />
              </label>
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span>Superior jerárquico</span>
                  {editForm.superiorId && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm({ ...editForm, superiorId: "" })
                      }
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Volver a automático
                    </button>
                  )}
                </div>
                <SearchableSelect
                  value={editForm.superiorId}
                  onChange={(val) =>
                    setEditForm({ ...editForm, superiorId: val })
                  }
                  options={superioresOptions}
                  placeholder="Automático según estructura (recomendado)"
                  emptyMessage="Sin empleados coincidentes"
                />
                <span className="block text-[11px] text-on-surface-variant">
                  Dejalo vacío para resolver automáticamente según su oficina o dirección.
                </span>
              </div>
              <div className="flex gap-2 md:col-span-3">
                <button
                  type="submit"
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  Guardar cambios
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEditForm(false);
                    setFormError("");
                  }}
                  className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </SectionCard>
        )}

      {reg && (
        <SectionCard title="Ficha del empleado">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-primary/10 text-lg font-semibold text-primary">
                  {`${(reg.nombre || "")[0] || ""}${(reg.apellido || "")[0] || ""}`.toUpperCase() ||
                    "?"}
                </span>
                <div>
                  <p className="text-lg font-semibold leading-tight">
                    {[reg.apellido, reg.nombre].filter(Boolean).join(", ") ||
                      "—"}
                  </p>
                  {reg.email && (
                    <p className="text-xs text-on-surface-variant">
                      {reg.email}
                    </p>
                  )}
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-semibold ${
                  estaEliminado
                    ? "border-error/40 bg-error-container text-error"
                    : estaActivo
                      ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-outline bg-surface-container text-on-surface-variant"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-sm ${
                    estaEliminado
                      ? "bg-error"
                      : estaActivo
                        ? "bg-emerald-500"
                        : "bg-on-surface-variant"
                  }`}
                />
                <span>Estado: {formatEstadoActivo(reg)}</span>
              </div>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Legajo", reg.legajo || "—"],
                ["DNI", reg.dni || reg.documento || "—"],
                ["Cargo", reg.cargo || "—"],
                ["Teléfono", reg.telefono || "—"],
                ...(reg.superiorEfectivo?.empleado
                  ? [
                      [
                        "Superior efectivo",
                        (() => {
                          const eff = reg.superiorEfectivo;
                          const effEmp = eff.empleado;
                          const effId = getEntityId(effEmp);
                          const effLabel =
                            [effEmp.apellido, effEmp.nombre]
                              .filter(Boolean)
                              .join(", ") || `Empleado #${effId}`;
                          const origenLabel =
                            SUPERIOR_ORIGEN_LABELS[eff.origen] ||
                            (eff.esManual ? "Manual" : "Automático");
                          return (
                            <span className="inline-flex flex-wrap items-center gap-1.5">
                              {effId ? (
                                <Link
                                  to={`/organizacion/empleados/${effId}`}
                                  className="text-primary underline"
                                >
                                  {effLabel}
                                </Link>
                              ) : (
                                effLabel
                              )}
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                  eff.esManual
                                    ? "border-outline bg-surface-container text-on-surface-variant"
                                    : "border-primary/30 bg-primary-container text-on-primary-container"
                                }`}
                              >
                                {origenLabel}
                              </span>
                            </span>
                          );
                        })(),
                      ],
                    ]
                  : reg.superiorId
                    ? [
                        [
                          "Superior",
                          superiorReg ? (
                            <Link
                              to={`/organizacion/empleados/${reg.superiorId}`}
                              className="text-primary underline"
                            >
                              {[superiorReg.apellido, superiorReg.nombre]
                                .filter(Boolean)
                                .join(", ")}
                            </Link>
                          ) : (
                            `Empleado #${reg.superiorId}`
                          ),
                        ],
                      ]
                    : []),
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded border border-outline-variant px-3 py-2"
                >
                  <p className="text-on-surface-variant">{label}</p>
                  <p className="text-sm font-medium">{value}</p>
                </div>
              ))}
            </div>

            {reg.updatedAt && (
              <p className="flex items-center gap-1.5 border-t border-outline-variant pt-3 text-xs text-on-surface-variant">
                <span
                  aria-hidden="true"
                  className="bi bi-clock-history shrink-0"
                />
                Última actualización del perfil:{" "}
                <span className="font-medium text-on-surface">
                  {formatDateValue(reg.updatedAt)}
                </span>
              </p>
            )}
          </div>
        </SectionCard>
      )}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "adscripciones" && (
        <SectionCard
          title="Asignaciones de puesto o área"
          subtitle="Cada empleado mantiene como máximo una adscripción/asignacion vigente."
          actions={
            tieneAdscripcionVigente &&
            can(permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO)) ? (
              <button
                type="button"
                onClick={() => setAdsFormOpen((v) => !v)}
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                {adsFormOpen ? "Cerrar formulario" : "+ Nueva adscripción"}
              </button>
            ) : null
          }
        >
          {mostrarAdsForm &&
            can(permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO)) && (
              <form
                onSubmit={handleCrearAdscripcion}
                className="mb-4 grid gap-x-4 gap-y-3 rounded border border-outline-variant bg-surface-container-low p-4 md:grid-cols-2 lg:grid-cols-4"
              >
                <label className="space-y-1 lg:col-span-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Dirección *
                  </span>
                  <SearchableSelect
                    value={adsForm.direccionId}
                    onChange={(val) =>
                      setAdsForm({
                        ...adsForm,
                        direccionId: val,
                        oficinaId: "",
                      })
                    }
                    options={direccionesOptions}
                    placeholder="Seleccionar dirección"
                    emptyMessage="Sin direcciones coincidentes"
                    required
                  />
                </label>
                <label className="space-y-1 lg:col-span-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Oficina
                  </span>
                  <SearchableSelect
                    value={adsForm.oficinaId}
                    onChange={(val) =>
                      setAdsForm({ ...adsForm, oficinaId: val })
                    }
                    options={oficinasAdscripcionOptions}
                    disabled={!adsForm.direccionId}
                    placeholder={
                      adsForm.direccionId
                        ? "Seleccionar oficina (opcional)"
                        : "Elegí una dirección primero"
                    }
                    emptyMessage="Sin oficinas en esta dirección"
                  />
                </label>
                <label className="space-y-1 lg:col-span-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Observaciones
                  </span>
                  <input
                    placeholder="Opcional: nota o referencia del traslado/adscripción"
                    value={adsForm.observaciones}
                    onChange={(e) =>
                      setAdsForm({ ...adsForm, observaciones: e.target.value })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Fecha desde
                  </span>
                  <input
                    type="date"
                    lang="es-AR"
                    value={adsForm.fechaDesde}
                    onChange={(e) =>
                      setAdsForm({ ...adsForm, fechaDesde: e.target.value })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  />
                </label>
                <div className="flex items-end md:col-span-2 lg:col-span-1">
                  <button
                    type="submit"
                    className="h-9 w-full rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    Registrar adscripción
                  </button>
                </div>
              </form>
            )}

          <DataTable
            columns={[
              {
                key: "direccion",
                label: "Dirección",
                render: (r) => {
                  const dir =
                    r.direccion ||
                    direccionMap.get(String(r.direccionId ?? ""));
                  return (
                    dir?.nombre ||
                    (r.direccionId ? `Dirección #${r.direccionId}` : "—")
                  );
                },
              },
              {
                key: "oficina",
                label: "Oficina",
                render: (r) => {
                  const ofi =
                    r.oficina || oficinaMap.get(String(r.oficinaId ?? ""));
                  return (
                    ofi?.nombre ||
                    (r.oficinaId ? `Oficina #${r.oficinaId}` : "—")
                  );
                },
              },
              {
                key: "fechaDesde",
                label: "Desde",
                render: (r) => formatDateValue(r.fechaDesde),
              },
              {
                key: "fechaHasta",
                label: "Hasta",
                render: (r) =>
                  r.fechaHasta ? formatDateValue(r.fechaHasta) : "Vigente",
              },
            ]}
            rows={adscripciones.data}
            loading={adscripciones.loading}
            renderActions={(r) =>
              !r.fechaHasta ? (
                <button
                  type="button"
                  onClick={() =>
                    adscripciones.finalizar(getEntityId(r), {}).catch(() => {})
                  }
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Finalizar vigencia
                </button>
              ) : null
            }
          />
        </SectionCard>
      )}

      {activeTab === "responsabilidades" && (
        <SectionCard
          title="Responsabilidades formales sobre oficinas"
          subtitle="Designación formal como responsable de una oficina"
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.RESPONSABILIDAD_OFICINA)) && (
            <form
              onSubmit={handleCrearResponsabilidad}
              className="grid gap-2 md:grid-cols-4"
            >
              <SearchableSelect
                value={respForm.oficinaId}
                onChange={(val) => setRespForm({ ...respForm, oficinaId: val })}
                options={oficinasOptions}
                placeholder="Oficina *"
                emptyMessage="Sin oficinas coincidentes"
                required
              />
              <select
                value={respForm.cargoResponsabilidad}
                onChange={(e) =>
                  setRespForm({
                    ...respForm,
                    cargoResponsabilidad: e.target.value,
                  })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              >
                {CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={respForm.fechaDesde}
                onChange={(e) =>
                  setRespForm({ ...respForm, fechaDesde: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Designar responsable
              </button>
            </form>
          )}

          <DataTable
            columns={[
              {
                key: "oficina",
                label: "Oficina",
                render: (r) => {
                  const ofi =
                    r.oficina || oficinaMap.get(String(r.oficinaId ?? ""));
                  return (
                    ofi?.nombre ||
                    (r.oficinaId ? `Oficina #${r.oficinaId}` : "—")
                  );
                },
              },
              {
                key: "cargo",
                label: "Cargo",
                render: (r) => r.cargoResponsabilidad || r.cargo || "—",
              },
              {
                key: "fechaDesde",
                label: "Desde",
                render: (r) => formatDateValue(r.fechaDesde),
              },
              {
                key: "fechaHasta",
                label: "Hasta",
                render: (r) =>
                  r.fechaHasta ? formatDateValue(r.fechaHasta) : "Vigente",
              },
            ]}
            rows={responsabilidades.data}
            loading={responsabilidades.loading}
            renderActions={(r) =>
              !r.fechaHasta ? (
                <button
                  type="button"
                  onClick={() =>
                    responsabilidades
                      .finalizar(getEntityId(r), {})
                      .catch(() => {})
                  }
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Finalizar
                </button>
              ) : null
            }
          />
        </SectionCard>
      )}

      {activeTab === "tenencia" && (
        <div className="space-y-4">
          <SectionCard
            title="Asignaciones directas al empleado (tenencia)"
            subtitle="Bienes cuya custodia recae directamente sobre este empleado, con emisión inmediata de comprobante PDF"
            actions={
              can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) ? (
                <button
                  type="button"
                  onClick={() => setEntregaModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                  <span>Entregar bienes</span>
                </button>
              ) : null
            }
          >
            <DataTable
              columns={[
                {
                  key: "bien",
                  label: "Bien",
                  render: (r) => renderBienLink(r.bienId, r.bien),
                },
                {
                  key: "fechaDesde",
                  label: "Desde",
                  render: (r) => formatDateValue(r.fechaDesde),
                },
                {
                  key: "fechaHasta",
                  label: "Hasta",
                  render: (r) =>
                    r.fechaHasta ? formatDateValue(r.fechaHasta) : "Vigente",
                },
                {
                  key: "observaciones",
                  label: "Observaciones",
                  render: (r) => r.observaciones || "—",
                },
              ]}
              rows={asignaciones.data}
              loading={asignaciones.loading}
              actionsWidthClass="w-72"
              renderActions={(r) => {
                const bienRow = r.bien || bienMap.get(String(r.bienId ?? ""));
                const asigEnriched = empleado.item
                  ? { ...r, empleado: r.empleado || empleado.item }
                  : r;
                return (
                  <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setPdfModalTarget({
                          asignacion: asigEnriched,
                          bien: bienRow,
                          tipoOperacion: "ASIGNACION",
                          tituloModal: "Comprobante de entrega al empleado",
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                    >
                      <i className="bi bi-file-earmark-pdf" aria-hidden="true" />
                      <span>PDF Entrega</span>
                    </button>
                    {r.fechaHasta ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPdfModalTarget({
                            asignacion: asigEnriched,
                            bien: bienRow,
                            tipoOperacion: "DEVOLUCION",
                            tituloModal: "Comprobante de devolución del empleado",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:bg-surface-container"
                      >
                        <i
                          className="bi bi-file-earmark-pdf"
                          aria-hidden="true"
                        />
                        <span>PDF Devolución</span>
                      </button>
                    ) : (
                      can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)) && (
                        <button
                          type="button"
                          onClick={() => setDevolucionTarget(asigEnriched)}
                          className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
                        >
                          <i
                            className="bi bi-arrow-return-left"
                            aria-hidden="true"
                          />
                          <span>Devolver</span>
                        </button>
                      )
                    )}
                  </div>
                );
              }}
            />
          </SectionCard>

          <SectionCard
            title="Autorizaciones de uso operativo"
            subtitle="Permisos para utilizar bienes asignados a una oficina o dirección"
            actions={
              can(permiso(ACCIONES.CREAR, RECURSOS.AUTORIZACION_USO)) ? (
                <button
                  type="button"
                  onClick={() => setAutFormOpen((v) => !v)}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  {autFormOpen ? "Cerrar formulario" : "+ Otorgar autorización"}
                </button>
              ) : null
            }
          >
            {autFormOpen && (
              <form
                onSubmit={handleCrearAutorizacion}
                className="mb-4 grid gap-x-4 gap-y-3 rounded border border-outline-variant bg-surface-container-low p-4 md:grid-cols-2 lg:grid-cols-4"
              >
                <label className="space-y-1 lg:col-span-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Bien a utilizar *
                  </span>
                  <SearchableSelect
                    value={autForm.bienId}
                    onChange={(val) => setAutForm({ ...autForm, bienId: val })}
                    options={bienesOptions}
                    placeholder="Buscar por patrimonio o descripción"
                    emptyMessage="Sin bienes coincidentes"
                    required
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Observaciones
                  </span>
                  <input
                    value={autForm.observaciones}
                    onChange={(e) =>
                      setAutForm({ ...autForm, observaciones: e.target.value })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={autorizaciones.mutating}
                    className="h-9 w-full rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
                  >
                    Otorgar autorización
                  </button>
                </div>
              </form>
            )}
            <DataTable
              columns={[
                {
                  key: "bien",
                  label: "Bien",
                  render: (r) => renderBienLink(r.bienId, r.bien),
                },
                { key: "estado", label: "Estado", render: formatEstadoActivo },
              ]}
              rows={autorizacionesEmpleado}
              loading={autorizaciones.loading}
              renderActions={(r) =>
                r.activa !== false &&
                can(permiso(ACCIONES.EDITAR, RECURSOS.AUTORIZACION_USO)) ? (
                  <button
                    type="button"
                    onClick={() => handleDesactivarAutorizacion(getEntityId(r))}
                    className="rounded border border-error px-2 py-1 text-xs text-error"
                  >
                    Desactivar
                  </button>
                ) : null
              }
            />
          </SectionCard>
        </div>
      )}

      {activeTab === "usuario" && (
        <div className="space-y-4">
          <SectionCard
            title="Vínculo del empleado con cuenta de usuario"
            actions={
              <Link
                to="/acceso/usuarios"
                className="text-xs text-primary underline"
              >
                Administrar cuentas de usuario
              </Link>
            }
          >
            {cuentaVinculada ? (
              <p className="text-xs">
                Usuario asociado:{" "}
                <strong>
                  {cuentaVinculada.username || cuentaVinculada.email}
                </strong>{" "}
                (ID #{getEntityId(cuentaVinculada)} ·{" "}
                {formatEstadoActivo(cuentaVinculada)})
              </p>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Este empleado no posee cuenta de usuario vinculada actualmente.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Estructura jerárquica y dependencias">
            <div className="grid gap-3 md:grid-cols-2">
              <DataView
                title="Estructura jerárquica"
                data={empleado.estructura}
              />
              <DataView title="Dependencias" data={empleado.dependencias} />
            </div>
          </SectionCard>
        </div>
      )}

      <ModalEntregaPatrimonial
        open={entregaModalOpen}
        onClose={() => setEntregaModalOpen(false)}
        empleadoPreseleccionado={empleado.item}
        onSuccess={() => {
          refreshTenenciaEmpleado();
        }}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionTarget)}
        onClose={() => setDevolucionTarget(null)}
        asignacion={devolucionTarget}
        bien={
          devolucionTarget
            ? devolucionTarget.bien ||
              bienMap.get(String(devolucionTarget.bienId ?? ""))
            : null
        }
        onSuccess={() => {
          refreshTenenciaEmpleado();
        }}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalTarget)}
        onClose={() => setPdfModalTarget(null)}
        asignacion={pdfModalTarget?.asignacion}
        bien={pdfModalTarget?.bien}
        tipoOperacion={pdfModalTarget?.tipoOperacion}
        tituloModal={pdfModalTarget?.tituloModal}
        catalogos={{
          bienes: bienMap,
          oficinas: oficinaMap,
          direcciones: direccionMap,
          empleados: empleado.item ? [empleado.item] : [],
        }}
      />
    </div>
  );
}
