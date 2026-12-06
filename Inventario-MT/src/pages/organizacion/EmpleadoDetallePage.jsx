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
  useUbicacion,
  useUsuario,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esJerarquiaValida, sonFechasCoherentes } from "@/domain";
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
      direcciones.data.map((d) => {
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
      oficinas.data.map((o) => {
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
  const ubicaciones = useUbicacion({
    autoFetch: activeTab === "tenencia",
    initialParams: { noPagination: true },
  });
  const ubicacionesOptions = useMemo(
    () =>
      ubicaciones.data.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.nombre || `Ubicación #${uId}`,
          sublabel: [u.tipo, u.oficina?.nombre, u.edificio?.nombre]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ubicaciones.data],
  );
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
      empleadosCatalogo.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: `#${eId}`,
        };
      }),
    [empleadosCatalogo.data],
  );

  const [adsForm, setAdsForm] = useState({
    direccionId: "",
    oficinaId: "",
    funcion: "",
    fechaDesde: "",
    fechaHasta: "",
  });

  const oficinasAdscripcionOptions = useMemo(() => {
    if (!adsForm.direccionId) return [];
    return oficinas.data
      .filter((o) => String(o.direccionId) === String(adsForm.direccionId))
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
    cargoResponsabilidad: "",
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

  const [asigFormOpen, setAsigFormOpen] = useState(false);
  const [asigForm, setAsigForm] = useState({
    bienId: "",
    fechaDesde: "",
    observaciones: "",
  });
  const [finalizandoAsig, setFinalizandoAsig] = useState(null);
  const [finalizarForm, setFinalizarForm] = useState({
    ubicacionNuevaId: "",
    observaciones: "",
  });
  const [autFormOpen, setAutFormOpen] = useState(false);
  const [autForm, setAutForm] = useState({ bienId: "", observaciones: "" });

  const bienesOptions = useMemo(
    () =>
      bienes.data.map((b) => {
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

  async function handleCrearAsignacion(event) {
    event.preventDefault();
    setFormError("");
    try {
      await asignaciones.create({
        bienId: Number(asigForm.bienId) || asigForm.bienId,
        empleadoId: Number(id) || id,
        ...(asigForm.fechaDesde ? { fechaDesde: asigForm.fechaDesde } : {}),
        ...(asigForm.observaciones.trim()
          ? { observaciones: asigForm.observaciones.trim() }
          : {}),
      });
      showSuccess("Bien asignado correctamente");
      setAsigForm({ bienId: "", fechaDesde: "", observaciones: "" });
      setAsigFormOpen(false);
      await asignaciones.fetchPorEmpleado(id);
    } catch (err) {
      showError("Error al asignar el bien", extractErrorMessage(err));
    }
  }

  async function handleConfirmarFinalizarAsignacion(event) {
    event.preventDefault();
    if (!finalizandoAsig) return;
    const asigId = getEntityId(finalizandoAsig);
    try {
      await asignaciones.finalizar(asigId, {
        ...(finalizarForm.ubicacionNuevaId
          ? {
              ubicacionNuevaId:
                Number(finalizarForm.ubicacionNuevaId) ||
                finalizarForm.ubicacionNuevaId,
            }
          : {}),
        ...(finalizarForm.observaciones.trim()
          ? { observaciones: finalizarForm.observaciones.trim() }
          : {}),
      });
      showSuccess("Asignación finalizada");
      setFinalizandoAsig(null);
      setFinalizarForm({ ubicacionNuevaId: "", observaciones: "" });
      await asignaciones.fetchPorEmpleado(id);
    } catch (err) {
      showError("Error al finalizar la asignación", extractErrorMessage(err));
    }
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
        ...(adsForm.funcion.trim() ? { funcion: adsForm.funcion.trim() } : {}),
        ...(adsForm.fechaDesde ? { fechaDesde: adsForm.fechaDesde } : {}),
        ...(adsForm.fechaHasta ? { fechaHasta: adsForm.fechaHasta } : {}),
      });
      setAdsForm({
        direccionId: "",
        oficinaId: "",
        funcion: "",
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
        cargoResponsabilidad: "",
        fechaDesde: "",
        fechaHasta: "",
      });
      await responsabilidades.fetchPorEmpleado(id);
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
      cargo: reg.cargo ?? "",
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
                <span>Cargo</span>
                <input
                  value={editForm.cargo}
                  onChange={(e) =>
                    setEditForm({ ...editForm, cargo: e.target.value })
                  }
                  className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                />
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
                <span>Superior jerárquico</span>
                <SearchableSelect
                  value={editForm.superiorId}
                  onChange={(val) =>
                    setEditForm({ ...editForm, superiorId: val })
                  }
                  options={superioresOptions}
                  placeholder="Sin superior asignado"
                  emptyMessage="Sin empleados coincidentes"
                />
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
                ...(reg.superiorId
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
                    Función / rol operativo
                  </span>
                  <input
                    placeholder="Ej.: Jefe de área"
                    value={adsForm.funcion}
                    onChange={(e) =>
                      setAdsForm({ ...adsForm, funcion: e.target.value })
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
              <input
                placeholder="Cargo de responsabilidad *"
                value={respForm.cargoResponsabilidad}
                onChange={(e) =>
                  setRespForm({
                    ...respForm,
                    cargoResponsabilidad: e.target.value,
                  })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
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
            subtitle="Bienes cuya custodia recae directamente sobre este empleado"
            actions={
              can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) ? (
                <button
                  type="button"
                  onClick={() => setAsigFormOpen((v) => !v)}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  {asigFormOpen ? "Cerrar formulario" : "+ Asignar bien"}
                </button>
              ) : null
            }
          >
            {asigFormOpen && (
              <form
                onSubmit={handleCrearAsignacion}
                className="mb-4 grid gap-x-4 gap-y-3 rounded border border-outline-variant bg-surface-container-low p-4 md:grid-cols-2 lg:grid-cols-4"
              >
                <label className="space-y-1 lg:col-span-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Bien *
                  </span>
                  <SearchableSelect
                    value={asigForm.bienId}
                    onChange={(val) =>
                      setAsigForm({ ...asigForm, bienId: val })
                    }
                    options={bienesOptions}
                    placeholder="Buscar por patrimonio o descripción"
                    emptyMessage="Sin bienes coincidentes"
                    required
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Fecha desde
                  </span>
                  <input
                    type="date"
                    lang="es-AR"
                    value={asigForm.fechaDesde}
                    onChange={(e) =>
                      setAsigForm({ ...asigForm, fechaDesde: e.target.value })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={asignaciones.mutating}
                    className="h-9 w-full rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
                  >
                    Asignar bien
                  </button>
                </div>
                <label className="space-y-1 md:col-span-2 lg:col-span-4">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Observaciones
                  </span>
                  <input
                    value={asigForm.observaciones}
                    onChange={(e) =>
                      setAsigForm({
                        ...asigForm,
                        observaciones: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                  />
                </label>
              </form>
            )}
            {finalizandoAsig && (
              <form
                onSubmit={handleConfirmarFinalizarAsignacion}
                className="space-y-2 rounded border border-outline bg-surface-container-low p-3"
              >
                <p className="text-xs font-semibold text-on-surface">
                  Finalizar asignación y registrar devolución
                </p>
                <div className="grid gap-2 md:grid-cols-3">
                  <SearchableSelect
                    value={finalizarForm.ubicacionNuevaId}
                    onChange={(val) =>
                      setFinalizarForm({
                        ...finalizarForm,
                        ubicacionNuevaId: val,
                      })
                    }
                    options={ubicacionesOptions}
                    placeholder="Ubicación de devolución (opcional)"
                    emptyMessage="Sin ubicaciones coincidentes"
                  />
                  <input
                    placeholder="Observaciones de devolución (opcional)"
                    value={finalizarForm.observaciones}
                    onChange={(e) =>
                      setFinalizarForm({
                        ...finalizarForm,
                        observaciones: e.target.value,
                      })
                    }
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="inline-flex h-9 flex-1 items-center justify-center rounded bg-primary px-3 text-xs font-semibold text-on-primary"
                    >
                      Confirmar devolución
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFinalizandoAsig(null);
                        setFinalizarForm({
                          ubicacionNuevaId: "",
                          observaciones: "",
                        });
                      }}
                      className="inline-flex h-9 items-center justify-center rounded border border-outline bg-surface px-3 text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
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
              rows={asignaciones.data}
              loading={asignaciones.loading}
              renderActions={(r) =>
                !r.fechaHasta &&
                can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFinalizandoAsig(r);
                      setFinalizarForm({
                        ubicacionNuevaId: "",
                        observaciones: "",
                      });
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs hover:bg-surface-container"
                  >
                    Finalizar
                  </button>
                ) : null
              }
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
    </div>
  );
}
