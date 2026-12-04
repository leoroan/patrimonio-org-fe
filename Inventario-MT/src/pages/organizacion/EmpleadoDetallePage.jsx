// Legajo relacional de empleado: adscripciones, responsabilidades de oficina, bienes y usuario 0..1.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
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
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { sonFechasCoherentes } from "@/domain";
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
import SearchableSelect from "@/components/base/SearchableSelect";

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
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
  const bienes = useBien({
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

  const [activeTab, setActiveTab] = useState("adscripciones");
  const [formError, setFormError] = useState("");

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
      label: "Adscripciones organizacionales",
      count: adscripciones.data.length,
    },
    {
      key: "responsabilidades",
      label: "Responsabilidades de oficina",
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
  const combinedError =
    formError ||
    extractErrorMessage(
      empleado.error ||
        adscripciones.error ||
        responsabilidades.error ||
        asignaciones.error ||
        autorizaciones.error,
    );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización · Legajo de personal"
        title={
          reg
            ? `Empleado: ${[reg.apellido, reg.nombre].filter(Boolean).join(", ")}`
            : `Empleado #${id}`
        }
        description="Distingue pertenencia funcional (adscripción), jefatura formal (responsabilidad de oficina), tenencia de bienes (asignación) y permiso operativo (autorización de uso)."
        backTo="/organizacion/empleados"
        backLabel="Volver a empleados"
      />

      <ErrorMessage message={combinedError} />
      {empleado.loading && <LoadingSpinner label="Cargando legajo..." />}

      {reg && (
        <SectionCard title="Ficha del empleado">
          <dl className="grid gap-3 text-xs md:grid-cols-5">
            <div>
              <dt className="text-on-surface-variant">ID</dt>
              <dd className="font-medium">{getEntityId(reg)}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Legajo</dt>
              <dd className="font-medium">{reg.legajo || "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Documento</dt>
              <dd className="font-medium">{reg.documento || reg.dni || "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Superior ID</dt>
              <dd className="font-medium">{reg.superiorId ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Estado</dt>
              <dd className="font-medium">{formatEstadoActivo(reg)}</dd>
            </div>
          </dl>
        </SectionCard>
      )}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "adscripciones" && (
        <SectionCard
          title="Adscripciones organizacionales"
          subtitle="Regla de dominio: cada empleado mantiene como máximo una adscripción vigente sin fechaHasta."
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.ADSCRIPCION_EMPLEADO)) && (
            <form
              onSubmit={handleCrearAdscripcion}
              className="grid gap-2 md:grid-cols-5"
            >
              <SearchableSelect
                value={adsForm.direccionId}
                onChange={(val) =>
                  setAdsForm({ ...adsForm, direccionId: val, oficinaId: "" })
                }
                options={direccionesOptions}
                placeholder="Dirección *"
                emptyMessage="Sin direcciones coincidentes"
                required
              />
              <SearchableSelect
                value={adsForm.oficinaId}
                onChange={(val) =>
                  setAdsForm({ ...adsForm, oficinaId: val })
                }
                options={oficinasAdscripcionOptions}
                disabled={!adsForm.direccionId}
                placeholder={
                  adsForm.direccionId
                    ? "Oficina (opcional)"
                    : "Elegí una dirección primero"
                }
                emptyMessage="Sin oficinas en esta dirección"
              />
              <input
                placeholder="Función / rol operativo"
                value={adsForm.funcion}
                onChange={(e) =>
                  setAdsForm({ ...adsForm, funcion: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <input
                type="date"
                value={adsForm.fechaDesde}
                onChange={(e) =>
                  setAdsForm({ ...adsForm, fechaDesde: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Registrar adscripción
              </button>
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
          subtitle="Designación formal de responsable de oficina con control de fechas"
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.RESPONSABILIDAD_OFICINA)) && (
            <form
              onSubmit={handleCrearResponsabilidad}
              className="grid gap-2 md:grid-cols-4"
            >
              <SearchableSelect
                value={respForm.oficinaId}
                onChange={(val) =>
                  setRespForm({ ...respForm, oficinaId: val })
                }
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
              ]}
              rows={asignaciones.data}
            />
          </SectionCard>

          <SectionCard
            title="Autorizaciones de uso operativo"
            subtitle="Permisos para utilizar bienes asignados a una oficina o dirección"
          >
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
            />
          </SectionCard>
        </div>
      )}

      {activeTab === "usuario" && (
        <div className="space-y-4">
          <SectionCard
            title="Vínculo 0..1 con cuenta de usuario"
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
              <JsonPreview
                label="Estructura jerárquica (/estructura)"
                data={empleado.estructura}
              />
              <JsonPreview
                label="Dependencias (/dependencias)"
                data={empleado.dependencias}
              />
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
