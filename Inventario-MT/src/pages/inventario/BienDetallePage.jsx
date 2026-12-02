// Ficha 360° de bien patrimonial: estado, asignaciones XOR, autorizaciones, componentes, reparaciones, línea móvil e historial.
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import {
  useAsignacion,
  useAutorizacionUso,
  useBien,
  useComponenteBien,
  useDireccion,
  useEmpleado,
  useLineaMovilBien,
  useMovimientoBien,
  useOficina,
  useReparacionBien,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import {
  esJerarquiaValida,
  sonFechasCoherentes,
  tieneContactoLineaMovil,
  tieneUnicoDestinatario,
  TIPOS_DESTINATARIO_ASIGNACION,
  TRANSICIONES_ESTADO_BIEN,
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
import JsonPreview from "@/components/base/JsonPreview";
import { confirmAction, showSuccess, showError } from "../../utils/alerts";

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
  const bien = useBien();
  const asignaciones = useAsignacion();
  const autorizaciones = useAutorizacionUso();
  const componentesPadre = useComponenteBien();
  const componentesHijo = useComponenteBien();
  const reparaciones = useReparacionBien();
  const lineasMoviles = useLineaMovilBien();
  const movimientos = useMovimientoBien();

  const empleados = useEmpleado({ autoFetch: true });
  const oficinas = useOficina({ autoFetch: true });
  const direcciones = useDireccion({ autoFetch: true });

  const [activeTab, setActiveTab] = useState("ficha");
  const [formError, setFormError] = useState("");

  const [nuevoEstado, setNuevoEstado] = useState("");
  const [motivoBaja, setMotivoBaja] = useState("");

  const [tipoDestinatario, setTipoDestinatario] = useState("EMPLEADO");
  const [destinatarioId, setDestinatarioId] = useState("");
  const [asigFechas, setAsigFechas] = useState({
    fechaDesde: "",
    fechaHasta: "",
    observaciones: "",
  });

  const [autForm, setAutForm] = useState({
    empleadoId: "",
    asignacionId: "",
    observaciones: "",
  });

  const [compForm, setCompForm] = useState({
    bienComponenteId: "",
    descripcion: "",
  });

  const [repForm, setRepForm] = useState({
    motivo: "",
    proveedor: "",
    tecnicoId: "",
  });

  const [lineaForm, setLineaForm] = useState({
    numeroLinea: "",
    numeroChip: "",
    operadora: "",
  });

  const { fetchOne, fetchEstructura, fetchDependencias } = bien;
  const { fetchPorBien: fetchAsigBien } = asignaciones;
  const { fetchAll: fetchAutAll } = autorizaciones;
  const { fetchPorBienPadre } = componentesPadre;
  const { fetchPorBienComponente } = componentesHijo;
  const { fetchPorBien: fetchRepBien } = reparaciones;
  const { fetchAll: fetchLineasAll } = lineasMoviles;
  const { fetchPorBien: fetchMovBien } = movimientos;

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    fetchEstructura(id).catch(() => {});
    fetchDependencias(id).catch(() => {});
    fetchAsigBien(id).catch(() => {});
    fetchAutAll({ bienId: id }).catch(() => {});
    fetchPorBienPadre(id).catch(() => {});
    fetchPorBienComponente(id).catch(() => {});
    fetchRepBien(id).catch(() => {});
    fetchLineasAll({ bienId: id }).catch(() => {});
    fetchMovBien(id).catch(() => {});
  }, [
    id,
    fetchOne,
    fetchEstructura,
    fetchDependencias,
    fetchAsigBien,
    fetchAutAll,
    fetchPorBienPadre,
    fetchPorBienComponente,
    fetchRepBien,
    fetchLineasAll,
    fetchMovBien,
  ]);

  const reg = bien.item;
  const estadoActual = reg?.estado ?? "DISPONIBLE";
  const transicionesPermitidas = TRANSICIONES_ESTADO_BIEN[estadoActual] ?? [];

  const autorizacionesBien = autorizaciones.data.filter(
    (a) => !a.bienId || String(a.bienId) === String(id),
  );
  const lineasBien = lineasMoviles.data.filter(
    (l) => !l.bienId || String(l.bienId) === String(id),
  );

  async function handleCambiarEstado(event) {
    event.preventDefault();
    setFormError("");
    if (!nuevoEstado) return;
    const ok = await confirmAction({
      title: "¿Cambiar estado del bien?",
      text: `El bien pasará al estado ${nuevoEstado}.`,
      confirmText: "Sí, cambiar",
    });
    if (!ok) return;
    try {
      await bien.cambiarEstado(id, { estado: nuevoEstado });
      showSuccess("Estado actualizado correctamente");
      setNuevoEstado("");
      await movimientos.fetchPorBien(id);
    } catch (err) {
      showError("Error al cambiar estado", extractErrorMessage(err));
    }
  }

  async function handleDarDeBaja(event) {
    event.preventDefault();
    setFormError("");
    const ok = await confirmAction({
      title: "¿Dar de baja el bien?",
      text: "Esta acción dará de baja patrimonial al bien.",
      confirmText: "Sí, dar de baja",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await bien.darDeBaja(id, {
        ...(motivoBaja.trim() ? { motivo: motivoBaja.trim() } : {}),
      });
      showSuccess("Bien dado de baja correctamente");
      setMotivoBaja("");
      await movimientos.fetchPorBien(id);
    } catch (err) {
      showError("Error al dar de baja", extractErrorMessage(err));
    }
  }

  async function handleCrearAsignacion(event) {
    event.preventDefault();
    setFormError("");

    const destPayload = {
      empleadoId: tipoDestinatario === "EMPLEADO" ? destinatarioId : null,
      oficinaId: tipoDestinatario === "OFICINA" ? destinatarioId : null,
      direccionId: tipoDestinatario === "DIRECCION" ? destinatarioId : null,
    };

    if (!tieneUnicoDestinatario(destPayload)) {
      setFormError(
        "Debe seleccionar exactamente un único destinatario (empleado, oficina o dirección).",
      );
      return;
    }
    if (!sonFechasCoherentes(asigFechas.fechaDesde, asigFechas.fechaHasta)) {
      setFormError("Las fechas de vigencia de la asignación no son coherentes.");
      return;
    }

    try {
      await asignaciones.create({
        bienId: Number(id) || id,
        ...(destPayload.empleadoId
          ? { empleadoId: Number(destPayload.empleadoId) || destPayload.empleadoId }
          : {}),
        ...(destPayload.oficinaId
          ? { oficinaId: Number(destPayload.oficinaId) || destPayload.oficinaId }
          : {}),
        ...(destPayload.direccionId
          ? {
              direccionId:
                Number(destPayload.direccionId) || destPayload.direccionId,
            }
          : {}),
        ...(asigFechas.fechaDesde ? { fechaDesde: asigFechas.fechaDesde } : {}),
        ...(asigFechas.fechaHasta ? { fechaHasta: asigFechas.fechaHasta } : {}),
        ...(asigFechas.observaciones.trim()
          ? { observaciones: asigFechas.observaciones.trim() }
          : {}),
      });
      showSuccess("Asignación registrada correctamente");
      setDestinatarioId("");
      setAsigFechas({ fechaDesde: "", fechaHasta: "", observaciones: "" });
      await asignaciones.fetchPorBien(id);
    } catch (err) {
      showError("Error al crear asignación", extractErrorMessage(err));
    }
  }

  async function handleCrearComponente(event) {
    event.preventDefault();
    setFormError("");
    if (!esJerarquiaValida(id, compForm.bienComponenteId)) {
      setFormError("Un bien no puede instalarse como componente de sí mismo.");
      return;
    }
    try {
      await componentesPadre.create({
        bienPadreId: Number(id) || id,
        bienComponenteId:
          Number(compForm.bienComponenteId) || compForm.bienComponenteId,
        ...(compForm.descripcion.trim()
          ? { descripcion: compForm.descripcion.trim() }
          : {}),
      });
      showSuccess("Componente instalado correctamente");
      setCompForm({ bienComponenteId: "", descripcion: "" });
      await componentesPadre.fetchPorBienPadre(id);
    } catch (err) {
      showError("Error al instalar componente", extractErrorMessage(err));
    }
  }

  async function handleCrearLineaMovil(event) {
    event.preventDefault();
    setFormError("");
    if (!tieneContactoLineaMovil(lineaForm)) {
      setFormError("Debe informar al menos el número de línea o el número de chip.");
      return;
    }
    try {
      await lineasMoviles.create({
        bienId: Number(id) || id,
        ...(lineaForm.numeroLinea.trim()
          ? { numeroLinea: lineaForm.numeroLinea.trim() }
          : {}),
        ...(lineaForm.numeroChip.trim()
          ? { numeroChip: lineaForm.numeroChip.trim() }
          : {}),
        ...(lineaForm.operadora.trim()
          ? { operadora: lineaForm.operadora.trim() }
          : {}),
      });
      showSuccess("Línea móvil registrada correctamente");
      setLineaForm({ numeroLinea: "", numeroChip: "", operadora: "" });
      await lineasMoviles.fetchAll({ bienId: id });
    } catch (err) {
      showError("Error al registrar línea móvil", extractErrorMessage(err));
    }
  }

  const tabs = [
    { key: "ficha", label: "Estado y ficha" },
    {
      key: "asignaciones",
      label: "Asignaciones (tenencia)",
      count: asignaciones.data.length,
    },
    {
      key: "autorizaciones",
      label: "Autorizaciones de uso",
      count: autorizacionesBien.length,
    },
    {
      key: "componentes",
      label: "Componentes",
      count: componentesPadre.data.length,
    },
    {
      key: "reparaciones",
      label: "Reparaciones",
      count: reparaciones.data.length,
    },
    {
      key: "lineas",
      label: "Líneas móviles",
      count: lineasBien.length,
    },
    {
      key: "movimientos",
      label: "Historial de movimientos",
      count: movimientos.data.length,
    },
  ];

  const activeError =
    formError ||
    extractErrorMessage(
      bien.error ||
        asignaciones.error ||
        autorizaciones.error ||
        componentesPadre.error ||
        componentesHijo.error ||
        reparaciones.error ||
        lineasMoviles.error ||
        movimientos.error,
    );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario · Ficha patrimonial 360°"
        title={
          reg
            ? `Bien ${reg.numeroPatrimonio || `#${id}`} — ${reg.descripcion || ""}`
            : `Bien #${id}`
        }
        description="Ciclo de vida patrimonial completo: transiciones de estado, custodia exclusiva, permisos de uso, composición técnica, mantenimiento, telefonía e historial inmutable."
        backTo="/inventario/bienes"
        backLabel="Volver al padrón de bienes"
      />

      <ErrorMessage message={activeError} />
      {bien.loading && <LoadingSpinner label="Cargando ficha del bien..." />}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "ficha" && (
        <div className="space-y-4">
          <SectionCard
            title={`Estado actual: ${estadoActual}`}
            subtitle={
              estadoActual === "BAJA"
                ? "El estado BAJA es terminal y no admite nuevas transiciones."
                : `Transiciones permitidas: ${transicionesPermitidas.join(", ")}`
            }
          >
            {reg && (
              <dl className="grid gap-3 text-xs md:grid-cols-4">
                <div>
                  <dt className="text-on-surface-variant">N.º Patrimonio</dt>
                  <dd className="font-medium">{reg.numeroPatrimonio || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Marca / Modelo</dt>
                  <dd className="font-medium">
                    {[reg.marca, reg.modelo].filter(Boolean).join(" / ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Serie</dt>
                  <dd className="font-medium">{reg.numeroSerie || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Ubicación ID</dt>
                  <dd className="font-medium">{reg.ubicacionId ?? "—"}</dd>
                </div>
              </dl>
            )}

            {transicionesPermitidas.length > 0 && (can("editar") || can("borrar")) && (
              <div className="grid gap-3 border-t border-outline-variant pt-3 md:grid-cols-2">
                {can("editar") && (
                  <form onSubmit={handleCambiarEstado} className="flex gap-2">
                  <select
                    value={nuevoEstado}
                    onChange={(e) => setNuevoEstado(e.target.value)}
                    className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                    required
                  >
                    <option value="">Cambiar a estado...</option>
                    {transicionesPermitidas.map((est) => (
                      <option key={est} value={est}>
                        {est}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                  >
                    Aplicar estado
                  </button>
                </form>
                )}

                {can("borrar") && (
                  <form onSubmit={handleDarDeBaja} className="flex gap-2">
                  <input
                    placeholder="Motivo de baja definitiva"
                    value={motivoBaja}
                    onChange={(e) => setMotivoBaja(e.target.value)}
                    className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded border border-error px-3 py-1.5 text-xs font-semibold text-error"
                  >
                    Dar de baja
                  </button>
                </form>
                )}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Atributos específicos, estructura y dependencias">
            <div className="space-y-2">
              <JsonPreview
                label="Atributos específicos del bien"
                data={reg?.atributosEspecificos}
                defaultOpen
              />
              <JsonPreview label="Estructura (/estructura)" data={bien.estructura} />
              <JsonPreview
                label="Dependencias (/dependencias)"
                data={bien.dependencias}
              />
            </div>
          </SectionCard>
        </div>
      )}

      {activeTab === "asignaciones" && (
        <SectionCard
          title="Asignaciones de tenencia"
          subtitle="Exclusividad mutua estricta (XOR): cada asignación se dirige a un Empleado, una Oficina o una Dirección."
        >
          {can("crear") && (
            <form
              onSubmit={handleCrearAsignacion}
              className="grid gap-2 md:grid-cols-5"
            >
            <select
              value={tipoDestinatario}
              onChange={(e) => {
                setTipoDestinatario(e.target.value);
                setDestinatarioId("");
              }}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              {TIPOS_DESTINATARIO_ASIGNACION.map((t) => (
                <option key={t} value={t}>
                  Destino: {t}
                </option>
              ))}
            </select>

            <select
              value={destinatarioId}
              onChange={(e) => setDestinatarioId(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Seleccionar {tipoDestinatario.toLowerCase()} *</option>
              {tipoDestinatario === "EMPLEADO" &&
                empleados.data.map((e) => {
                  const eId = getEntityId(e);
                  return (
                    <option key={eId} value={eId}>
                      {e.apellido}, {e.nombre} (#{eId})
                    </option>
                  );
                })}
              {tipoDestinatario === "OFICINA" &&
                oficinas.data.map((o) => {
                  const oId = getEntityId(o);
                  return (
                    <option key={oId} value={oId}>
                      {o.nombre} (#{oId})
                    </option>
                  );
                })}
              {tipoDestinatario === "DIRECCION" &&
                direcciones.data.map((d) => {
                  const dId = getEntityId(d);
                  return (
                    <option key={dId} value={dId}>
                      {d.nombre} (#{dId})
                    </option>
                  );
                })}
            </select>

            <input
              type="date"
              value={asigFechas.fechaDesde}
              onChange={(e) =>
                setAsigFechas({ ...asigFechas, fechaDesde: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Observaciones"
              value={asigFechas.observaciones}
              onChange={(e) =>
                setAsigFechas({ ...asigFechas, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Asignar custodia
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              {
                key: "destinatario",
                label: "Destinatario exclusivo",
                render: (r) => {
                  if (r.empleadoId) return `Empleado #${r.empleadoId}`;
                  if (r.oficinaId) return `Oficina #${r.oficinaId}`;
                  if (r.direccionId) return `Dirección #${r.direccionId}`;
                  return "—";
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
            rows={asignaciones.data}
            renderActions={(r) =>
              !r.fechaHasta && can("editar") ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Finalizar asignación?",
                      text: "Se dará por finalizada esta asignación.",
                      confirmText: "Sí, finalizar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await asignaciones.finalizar(getEntityId(r), {});
                      showSuccess("Asignación finalizada correctamente");
                    } catch (err) {
                      showError(
                        "Error al finalizar asignación",
                        extractErrorMessage(err),
                      );
                    }
                  }}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Finalizar asignación
                </button>
              ) : null
            }
          />
        </SectionCard>
      )}

      {activeTab === "autorizaciones" && (
        <SectionCard
          title="Autorizaciones operativas de uso"
          subtitle="Permite que empleados utilicen el bien sin alterar quién detenta la asignación patrimonial"
        >
          {can("crear") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                autorizaciones
                .create({
                  bienId: Number(id) || id,
                  empleadoId: Number(autForm.empleadoId) || autForm.empleadoId,
                  ...(autForm.asignacionId
                    ? {
                        asignacionId:
                          Number(autForm.asignacionId) || autForm.asignacionId,
                      }
                    : {}),
                  ...(autForm.observaciones.trim()
                    ? { observaciones: autForm.observaciones.trim() }
                    : {}),
                })
                .then(() => {
                  setAutForm({
                    empleadoId: "",
                    asignacionId: "",
                    observaciones: "",
                  });
                  return autorizaciones.fetchAll({ bienId: id });
                })
                .catch(() => {});
            }}
            className="grid gap-2 md:grid-cols-4"
          >
            <select
              value={autForm.empleadoId}
              onChange={(e) =>
                setAutForm({ ...autForm, empleadoId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Empleado autorizado *</option>
              {empleados.data.map((emp) => {
                const eId = getEntityId(emp);
                return (
                  <option key={eId} value={eId}>
                    {emp.apellido}, {emp.nombre} (#{eId})
                  </option>
                );
              })}
            </select>
            <input
              placeholder="Asignación ID (opcional)"
              value={autForm.asignacionId}
              onChange={(e) =>
                setAutForm({ ...autForm, asignacionId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Observaciones"
              value={autForm.observaciones}
              onChange={(e) =>
                setAutForm({ ...autForm, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Otorgar autorización
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              { key: "empleadoId", label: "Empleado ID" },
              {
                key: "asignacionId",
                label: "Asignación ID",
                render: (r) => r.asignacionId ?? "—",
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={autorizacionesBien}
            renderActions={(r) => {
              const aId = getEntityId(r);
              return can("borrar") ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Activar autorización?",
                        text: "Se habilitará esta autorización de uso.",
                        confirmText: "Sí, activar",
                      });
                      if (!ok) return;
                      try {
                        await autorizaciones.activar(aId);
                        showSuccess("Autorización activada correctamente");
                      } catch (err) {
                        showError(
                          "Error al activar autorización",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Activar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Desactivar autorización?",
                        text: "Se deshabilitará esta autorización de uso.",
                        confirmText: "Sí, desactivar",
                        icon: "warning",
                        danger: true,
                      });
                      if (!ok) return;
                      try {
                        await autorizaciones.desactivar(aId);
                        showSuccess("Autorización desactivada correctamente");
                      } catch (err) {
                        showError(
                          "Error al desactivar autorización",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Desactivar
                  </button>
                </>
              ) : null;
            }}
          />
        </SectionCard>
      )}

      {activeTab === "componentes" && (
        <div className="space-y-4">
          <SectionCard
            title="Componentes instalados en este bien (bien padre)"
            subtitle="Valida ausencia de auto-instalación (bienPadreId !== bienComponenteId)"
          >
            {can("crear") && (
              <form
                onSubmit={handleCrearComponente}
                className="grid gap-2 md:grid-cols-3"
              >
              <input
                placeholder="ID del bien componente *"
                value={compForm.bienComponenteId}
                onChange={(e) =>
                  setCompForm({ ...compForm, bienComponenteId: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <input
                placeholder="Notas de instalación"
                value={compForm.descripcion}
                onChange={(e) =>
                  setCompForm({ ...compForm, descripcion: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Instalar componente
              </button>
            </form>
            )}

            <DataTable
              columns={[
                { key: "id", label: "ID", render: (r) => getEntityId(r) },
                { key: "bienComponenteId", label: "Bien Componente ID" },
                {
                  key: "fechaInstalacion",
                  label: "Instalación",
                  render: (r) =>
                    formatDateValue(r.fechaInstalacion ?? r.fechaDesde),
                },
                {
                  key: "vigencia",
                  label: "Estado",
                  render: (r) =>
                    r.fechaDesinstalacion || r.fechaHasta
                      ? "Desinstalado"
                      : "Instalado",
                },
              ]}
              rows={componentesPadre.data}
              renderActions={(r) =>
                !(r.fechaDesinstalacion || r.fechaHasta) ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Desinstalar componente?",
                        text: "Se registrará la desinstalación del componente.",
                        confirmText: "Sí, desinstalar",
                        icon: "warning",
                        danger: true,
                      });
                      if (!ok) return;
                      try {
                        await componentesPadre.desinstalar(getEntityId(r), {});
                        showSuccess("Componente desinstalado correctamente");
                      } catch (err) {
                        showError(
                          "Error al desinstalar componente",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Desinstalar
                  </button>
                ) : null
              }
            />
          </SectionCard>

          <SectionCard
            title="Participación como componente en otro bien"
            subtitle="Consulta inversa GET /componentebien/bien-componente/:id"
          >
            <DataTable
              columns={[
                { key: "id", label: "ID", render: (r) => getEntityId(r) },
                { key: "bienPadreId", label: "Instalado en Bien Padre ID" },
                {
                  key: "vigencia",
                  label: "Vigencia",
                  render: (r) =>
                    r.fechaDesinstalacion || r.fechaHasta
                      ? "Histórico"
                      : "Vigente",
                },
              ]}
              rows={componentesHijo.data}
            />
          </SectionCard>
        </div>
      )}

      {activeTab === "reparaciones" && (
        <SectionCard
          title="Órdenes de reparación del bien"
          subtitle="Ciclo técnico: PENDIENTE -> EN_CURSO (iniciar) -> FINALIZADA o CANCELADA"
        >
          {can("crear") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                reparaciones
                .create({
                  bienId: Number(id) || id,
                  motivo: repForm.motivo.trim(),
                  ...(repForm.proveedor.trim()
                    ? { proveedor: repForm.proveedor.trim() }
                    : {}),
                  ...(repForm.tecnicoId
                    ? {
                        tecnicoId:
                          Number(repForm.tecnicoId) || repForm.tecnicoId,
                      }
                    : {}),
                })
                .then(() => {
                  setRepForm({ motivo: "", proveedor: "", tecnicoId: "" });
                  return reparaciones.fetchPorBien(id);
                })
                .catch(() => {});
            }}
            className="grid gap-2 md:grid-cols-4"
          >
            <input
              placeholder="Falla / motivo *"
              value={repForm.motivo}
              onChange={(e) =>
                setRepForm({ ...repForm, motivo: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Proveedor externo (opcional)"
              value={repForm.proveedor}
              onChange={(e) =>
                setRepForm({ ...repForm, proveedor: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <select
              value={repForm.tecnicoId}
              onChange={(e) =>
                setRepForm({ ...repForm, tecnicoId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Técnico interno (opcional)</option>
              {empleados.data.map((emp) => {
                const eId = getEntityId(emp);
                return (
                  <option key={eId} value={eId}>
                    {emp.apellido}, {emp.nombre} (#{eId})
                  </option>
                );
              })}
            </select>
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Abrir reparación
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              {
                key: "motivo",
                label: "Motivo",
                render: (r) => r.motivo || r.descripcion || "—",
              },
              { key: "estado", label: "Estado", render: (r) => r.estado || "PENDIENTE" },
              {
                key: "tecnicoId",
                label: "Técnico ID",
                render: (r) => r.tecnicoId ?? "—",
              },
            ]}
            rows={reparaciones.data}
            renderActions={(r) => {
              const rId = getEntityId(r);
              return (
                <>
                  {r.estado === "PENDIENTE" && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: "¿Iniciar reparación?",
                          text: "La orden de reparación pasará a estado EN_CURSO.",
                          confirmText: "Sí, iniciar",
                        });
                        if (!ok) return;
                        try {
                          await reparaciones.iniciar(rId, {});
                          showSuccess("Reparación iniciada correctamente");
                        } catch (err) {
                          showError(
                            "Error al iniciar reparación",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Iniciar
                    </button>
                  )}
                  {(r.estado === "PENDIENTE" || r.estado === "EN_CURSO") && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: "¿Finalizar reparación?",
                            text: "Se marcará la reparación como finalizada.",
                            confirmText: "Sí, finalizar",
                          });
                          if (!ok) return;
                          try {
                            await reparaciones.finalizar(rId, {});
                            showSuccess("Reparación finalizada correctamente");
                          } catch (err) {
                            showError(
                              "Error al finalizar reparación",
                              extractErrorMessage(err),
                            );
                          }
                        }}
                        className="rounded border border-outline px-2 py-1 text-xs"
                      >
                        Finalizar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: "¿Cancelar reparación?",
                            text: "Se cancelará esta orden de reparación.",
                            confirmText: "Sí, cancelar",
                            icon: "warning",
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await reparaciones.cancelar(rId, {});
                            showSuccess("Reparación cancelada correctamente");
                          } catch (err) {
                            showError(
                              "Error al cancelar reparación",
                              extractErrorMessage(err),
                            );
                          }
                        }}
                        className="rounded border border-error px-2 py-1 text-xs text-error"
                      >
                        Cancelar
                      </button>
                    </>
                  )}
                </>
              );
            }}
          />
        </SectionCard>
      )}

      {activeTab === "lineas" && (
        <SectionCard
          title="Líneas móviles asociadas"
          subtitle="Requiere informar al menos número de línea o número de chip"
        >
          {can("crear") && (
            <form
              onSubmit={handleCrearLineaMovil}
              className="grid gap-2 md:grid-cols-4"
            >
            <input
              placeholder="Número de línea"
              value={lineaForm.numeroLinea}
              onChange={(e) =>
                setLineaForm({ ...lineaForm, numeroLinea: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Número de chip (ICCID)"
              value={lineaForm.numeroChip}
              onChange={(e) =>
                setLineaForm({ ...lineaForm, numeroChip: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Operadora"
              value={lineaForm.operadora}
              onChange={(e) =>
                setLineaForm({ ...lineaForm, operadora: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Vincular línea
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              {
                key: "numeroLinea",
                label: "Línea",
                render: (r) => r.numeroLinea || "—",
              },
              {
                key: "numeroChip",
                label: "Chip",
                render: (r) => r.numeroChip || "—",
              },
              {
                key: "operadora",
                label: "Operadora",
                render: (r) => r.operadora || "—",
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={lineasBien}
            renderActions={(r) => {
              const lId = getEntityId(r);
              return (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Activar línea móvil?",
                        text: "Se habilitará esta línea móvil.",
                        confirmText: "Sí, activar",
                      });
                      if (!ok) return;
                      try {
                        await lineasMoviles.activar(lId);
                        showSuccess("Línea móvil activada correctamente");
                      } catch (err) {
                        showError(
                          "Error al activar línea móvil",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Activar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Desactivar línea móvil?",
                        text: "Se deshabilitará esta línea móvil.",
                        confirmText: "Sí, desactivar",
                        icon: "warning",
                        danger: true,
                      });
                      if (!ok) return;
                      try {
                        await lineasMoviles.desactivar(lId);
                        showSuccess("Línea móvil desactivada correctamente");
                      } catch (err) {
                        showError(
                          "Error al desactivar línea móvil",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Desactivar
                  </button>
                </>
              );
            }}
          />
        </SectionCard>
      )}

      {activeTab === "movimientos" && (
        <SectionCard
          title="Historial cronológico de movimientos del bien"
          subtitle="Registro estrictamente inmutable (solo lectura)"
        >
          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              {
                key: "fecha",
                label: "Fecha",
                render: (r) => formatDateValue(r.fecha ?? r.createdAt),
              },
              { key: "tipoOperacion", label: "Operación" },
              {
                key: "remitoId",
                label: "Remito ID",
                render: (r) => r.remitoId ?? "—",
              },
              {
                key: "estados",
                label: "Transición",
                render: (r) =>
                  [r.estadoAnterior, r.estadoNuevo]
                    .filter(Boolean)
                    .join(" -> ") || "—",
              },
            ]}
            rows={movimientos.data}
          />
        </SectionCard>
      )}
    </div>
  );
}
