// Sede física de edificio: articula ubicaciones tipificadas, oficinas (con responsables) y depósitos.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  useDeposito,
  useDireccion,
  useEdificio,
  useEmpleado,
  useOficina,
  useResponsabilidadOficina,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { TIPOS_UBICACION } from "@/domain";
import {
  confirmAction,
  showError,
  showSuccess,
} from "@/utils/alerts";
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
import DetailSkeleton from "@/components/base/DetailSkeleton";

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
  const edificio = useEdificio();
  const ubicaciones = useUbicacion();
  const oficinas = useOficina();
  const depositos = useDeposito();
  const direcciones = useDireccion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const responsabilidades = useResponsabilidadOficina();

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    for (const u of ubicaciones.data) map.set(String(getEntityId(u)), u);
    return map;
  }, [ubicaciones.data]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const d of direcciones.data) map.set(String(getEntityId(d)), d);
    return map;
  }, [direcciones.data]);

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const e of empleados.data) map.set(String(getEntityId(e)), e);
    return map;
  }, [empleados.data]);

  const [activeTab, setActiveTab] = useState("ubicaciones");
  const [selectedOficina, setSelectedOficina] = useState(null);

  const [ubiForm, setUbiForm] = useState({
    nombre: "",
    tipo: "OFICINA",
    piso: "",
    sector: "",
  });
  const [ofiForm, setOfiForm] = useState({
    nombre: "",
    ubicacionId: "",
    direccionId: "",
  });
  const [depForm, setDepForm] = useState({
    nombre: "",
    ubicacionId: "",
    descripcion: "",
  });

  const { fetchOne, fetchEstructura, fetchDependencias } = edificio;
  const { fetchAll: fetchUbicaciones } = ubicaciones;
  const { fetchAll: fetchOficinas } = oficinas;
  const { fetchAll: fetchDepositos } = depositos;

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    fetchEstructura(id).catch(() => {});
    fetchDependencias(id).catch(() => {});
    fetchUbicaciones({ edificioId: id, noPagination: true }).catch(() => {});
    fetchOficinas({ edificioId: id, noPagination: true }).catch(() => {});
    fetchDepositos({ edificioId: id, noPagination: true }).catch(() => {});
  }, [
    id,
    fetchOne,
    fetchEstructura,
    fetchDependencias,
    fetchUbicaciones,
    fetchOficinas,
    fetchDepositos,
  ]);

  const ubicacionesEdificio = ubicaciones.data.filter(
    (u) => u.edificioId == null || String(u.edificioId) === String(id),
  );
  const ubicacionIdsEdificio = new Set(
    ubicacionesEdificio.map((u) => String(getEntityId(u))),
  );
  const belongsToEdificio = (item) => {
    if (item.edificioId != null) return String(item.edificioId) === String(id);
    if (ubicacionIdsEdificio.size > 0 && item.ubicacionId != null) {
      return ubicacionIdsEdificio.has(String(item.ubicacionId));
    }
    return true;
  };
  const oficinasEdificio = oficinas.data.filter(belongsToEdificio);
  const depositosEdificio = depositos.data.filter(belongsToEdificio);
  const ubicacionesTipoOficina = ubicacionesEdificio.filter(
    (u) => u.tipo === "OFICINA",
  );
  const ubicacionesTipoDeposito = ubicacionesEdificio.filter(
    (u) => u.tipo === "DEPOSITO",
  );

  const ubicacionesOficinaOptions = useMemo(
    () =>
      ubicacionesTipoOficina.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.nombre || `Ubicación #${uId}`,
          sublabel: `#${uId}`,
        };
      }),
    [ubicacionesTipoOficina],
  );

  const ubicacionesDepositoOptions = useMemo(
    () =>
      ubicacionesTipoDeposito.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.nombre || `Ubicación #${uId}`,
          sublabel: `#${uId}`,
        };
      }),
    [ubicacionesTipoDeposito],
  );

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

  async function handleCrearUbicacion(event) {
    event.preventDefault();
    try {
      await edificio.crearUbicacion(id, {
        nombre: ubiForm.nombre.trim(),
        tipo: ubiForm.tipo,
        ...(ubiForm.piso.trim() ? { piso: ubiForm.piso.trim() } : {}),
        ...(ubiForm.sector.trim() ? { sector: ubiForm.sector.trim() } : {}),
      });
      setUbiForm({ nombre: "", tipo: "OFICINA", piso: "", sector: "" });
      await ubicaciones.fetchAll({ edificioId: id, noPagination: true });
    } catch {
      // Error gestionado por el hook.
    }
  }

  async function handleCrearOficina(event) {
    event.preventDefault();
    try {
      await edificio.crearOficina(id, {
        nombre: ofiForm.nombre.trim(),
        ubicacionId: Number(ofiForm.ubicacionId) || ofiForm.ubicacionId,
        direccionId: Number(ofiForm.direccionId) || ofiForm.direccionId,
      });
      setOfiForm({ nombre: "", ubicacionId: "", direccionId: "" });
      await oficinas.fetchAll({ edificioId: id, noPagination: true });
    } catch {
      // Error gestionado por el hook.
    }
  }

  async function handleCrearDeposito(event) {
    event.preventDefault();
    try {
      await edificio.crearDeposito(id, {
        nombre: depForm.nombre.trim(),
        ubicacionId: Number(depForm.ubicacionId) || depForm.ubicacionId,
        ...(depForm.descripcion.trim()
          ? { descripcion: depForm.descripcion.trim() }
          : {}),
      });
      setDepForm({ nombre: "", ubicacionId: "", descripcion: "" });
      await depositos.fetchAll({ edificioId: id, noPagination: true });
    } catch {
      // Error gestionado por el hook.
    }
  }

  function handleVerResponsables(oficinaRow) {
    setSelectedOficina(oficinaRow);
    responsabilidades.fetchPorOficina(getEntityId(oficinaRow)).catch(() => {});
  }

  const tabs = [
    {
      key: "ubicaciones",
      label: "Ubicaciones físicas",
      count: ubicacionesEdificio.length,
    },
    { key: "oficinas", label: "Oficinas", count: oficinasEdificio.length },
    { key: "depositos", label: "Depósitos", count: depositosEdificio.length },
    { key: "estructura", label: "Estructura y dependencias" },
  ];

  const reg = edificio.item;

  if (!reg && !edificio.error) {
    return <DetailSkeleton cards={2} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Infraestructura · Sede edilicia"
        title={reg ? `Edificio: ${reg.nombre}` : `Edificio #${id}`}
        description="Coordina las ubicaciones tipificadas del edificio y sus especializaciones en oficinas (con dirección y responsables) o depósitos de resguardo."
        backTo="/infraestructura/edificios"
        backLabel="Volver a edificios"
      />

      <ErrorMessage
        message={extractErrorMessage(
          edificio.error ||
            ubicaciones.error ||
            oficinas.error ||
            depositos.error ||
            responsabilidades.error,
        )}
      />
      {edificio.loading && <LoadingSpinner label="Cargando sede..." />}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "ubicaciones" && (
        <SectionCard
          title="Ubicaciones físicas del edificio"
          subtitle="POST /edificio/:id/ubicaciones · Tipos admitidos: EDIFICIO, OFICINA, DEPOSITO"
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION)) && (
            <form
              onSubmit={handleCrearUbicacion}
              className="grid gap-2 md:grid-cols-5"
            >
            <input
              placeholder="Nombre de ubicación *"
              value={ubiForm.nombre}
              onChange={(e) => setUbiForm({ ...ubiForm, nombre: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <select
              value={ubiForm.tipo}
              onChange={(e) => setUbiForm({ ...ubiForm, tipo: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              {TIPOS_UBICACION.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              placeholder="Piso"
              value={ubiForm.piso}
              onChange={(e) => setUbiForm({ ...ubiForm, piso: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Sector / ala"
              value={ubiForm.sector}
              onChange={(e) => setUbiForm({ ...ubiForm, sector: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Crear ubicación
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              { key: "tipo", label: "Tipo" },
              { key: "piso", label: "Piso", render: (r) => r.piso || "—" },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={ubicacionesEdificio}
            loading={ubicaciones.loading}
          />
        </SectionCard>
      )}

      {activeTab === "oficinas" && (
        <div className="space-y-4">
          <SectionCard
            title="Oficinas del edificio"
            subtitle="Especializa una Ubicación de tipo OFICINA vinculada a una Dirección organizativa"
          >
            {can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA)) && (
              <form
                onSubmit={handleCrearOficina}
                className="grid gap-2 md:grid-cols-4"
              >
              <input
                placeholder="Nombre de oficina *"
                value={ofiForm.nombre}
                onChange={(e) =>
                  setOfiForm({ ...ofiForm, nombre: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <SearchableSelect
                value={ofiForm.ubicacionId}
                onChange={(val) =>
                  setOfiForm({ ...ofiForm, ubicacionId: val })
                }
                options={ubicacionesOficinaOptions}
                placeholder="Ubicación (tipo OFICINA) *"
                emptyMessage="Sin ubicaciones tipo OFICINA"
                required
              />
              <SearchableSelect
                value={ofiForm.direccionId}
                onChange={(val) =>
                  setOfiForm({ ...ofiForm, direccionId: val })
                }
                options={direccionesOptions}
                placeholder="Dirección organizativa *"
                emptyMessage="Sin direcciones coincidentes"
                required
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Crear oficina
              </button>
            </form>
            )}

            <DataTable
              columns={[
                { key: "nombre", label: "Nombre" },
                {
                  key: "ubicacion",
                  label: "Ubicación",
                  render: (r) => {
                    const ub =
                      r.ubicacion ||
                      ubicacionMap.get(String(r.ubicacionId ?? ""));
                    return (
                      ub?.nombre ||
                      (r.ubicacionId ? `Ubicación #${r.ubicacionId}` : "—")
                    );
                  },
                },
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
                { key: "estado", label: "Estado", render: formatEstadoActivo },
              ]}
              rows={oficinasEdificio}
              loading={oficinas.loading}
              renderActions={(r) => {
                const oId = getEntityId(r);
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => handleVerResponsables(r)}
                      className="rounded border border-primary px-2 py-1 text-xs text-primary"
                    >
                      Responsables
                    </button>
                    {can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA)) && (
                      <>
                        {r.activo !== false ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirmAction({
                                title: "¿Desactivar oficina?",
                                confirmText: "Sí, desactivar",
                                icon: "warning",
                                danger: true,
                              });
                              if (!ok) return;
                              try {
                                await oficinas.desactivar(oId);
                                showSuccess("Oficina desactivada");
                              } catch (err) {
                                showError(
                                  "Error al desactivar",
                                  extractErrorMessage(err),
                                );
                              }
                            }}
                            className="rounded border border-outline px-2 py-1 text-xs"
                          >
                            Desactivar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirmAction({
                                title: "¿Activar oficina?",
                                confirmText: "Sí, activar",
                              });
                              if (!ok) return;
                              try {
                                await oficinas.activar(oId);
                                showSuccess("Oficina activada");
                              } catch (err) {
                                showError(
                                  "Error al activar",
                                  extractErrorMessage(err),
                                );
                              }
                            }}
                            className="rounded border border-outline px-2 py-1 text-xs"
                          >
                            Activar
                          </button>
                        )}
                      </>
                    )}
                  </>
                );
              }}
            />
          </SectionCard>

          {selectedOficina && (
            <SectionCard
              title={`Responsables de oficina: ${selectedOficina.nombre}`}
              focusKey={selectedOficina.id ?? selectedOficina.nombre}
              actions={
                <button
                  type="button"
                  onClick={() => setSelectedOficina(null)}
                  className="rounded border border-outline px-2 py-1 text-xs"
                >
                  Cerrar
                </button>
              }
            >
              <DataTable
                columns={[
                  {
                    key: "empleado",
                    label: "Empleado",
                    render: (r) => {
                      const empId = r.empleadoId ?? getEntityId(r.empleado);
                      if (!empId && !r.empleado) return "—";
                      const emp = r.empleado || empleadoMap.get(String(empId));
                      const label = emp
                        ? [emp.apellido, emp.nombre]
                            .filter(Boolean)
                            .join(", ") || `Empleado #${empId}`
                        : `Empleado #${empId}`;
                      return empId ? (
                        <Link
                          to={`/organizacion/empleados/${empId}`}
                          className="text-primary underline"
                        >
                          {label}
                        </Link>
                      ) : (
                        label
                      );
                    },
                  },
                  {
                    key: "cargo",
                    label: "Cargo",
                    render: (r) => r.cargoResponsabilidad || "—",
                  },
                  {
                    key: "vigencia",
                    label: "Vigencia",
                    render: (r) =>
                      r.fechaHasta ? formatDateValue(r.fechaHasta) : "Vigente",
                  },
                ]}
                rows={responsabilidades.data}
                loading={responsabilidades.loading}
              />
            </SectionCard>
          )}
        </div>
      )}

      {activeTab === "depositos" && (
        <SectionCard
          title="Depósitos de resguardo"
          subtitle="Especializa una Ubicación de tipo DEPOSITO. Resguarda bienes disponibles o en tránsito, pero no es destinatario de asignaciones."
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO)) && (
            <form
              onSubmit={handleCrearDeposito}
              className="grid gap-2 md:grid-cols-4"
            >
            <input
              placeholder="Nombre del depósito *"
              value={depForm.nombre}
              onChange={(e) =>
                setDepForm({ ...depForm, nombre: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <SearchableSelect
              value={depForm.ubicacionId}
              onChange={(val) =>
                setDepForm({ ...depForm, ubicacionId: val })
              }
              options={ubicacionesDepositoOptions}
              placeholder="Ubicación (tipo DEPOSITO) *"
              emptyMessage="Sin ubicaciones tipo DEPOSITO"
              required
            />
            <input
              placeholder="Descripción"
              value={depForm.descripcion}
              onChange={(e) =>
                setDepForm({ ...depForm, descripcion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Crear depósito
            </button>
          </form>
          )}

          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              {
                key: "ubicacion",
                label: "Ubicación",
                render: (r) => {
                  const ub =
                    r.ubicacion ||
                    ubicacionMap.get(String(r.ubicacionId ?? ""));
                  return (
                    ub?.nombre ||
                    (r.ubicacionId ? `Ubicación #${r.ubicacionId}` : "—")
                  );
                },
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={depositosEdificio}
            loading={depositos.loading}
            renderActions={(r) => {
              const dId = getEntityId(r);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => depositos.fetchDependencias(dId).catch(() => {})}
                    className="rounded border border-primary px-2 py-1 text-xs text-primary"
                  >
                    Ver stock / dependencias
                  </button>
                  {can(permiso(ACCIONES.EDITAR, RECURSOS.DEPOSITO)) && (
                    <>
                      {r.activo !== false ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: "¿Desactivar depósito?",
                              confirmText: "Sí, desactivar",
                              icon: "warning",
                              danger: true,
                            });
                            if (!ok) return;
                            try {
                              await depositos.desactivar(dId);
                              showSuccess("Depósito desactivado");
                            } catch (err) {
                              showError(
                                "Error al desactivar",
                                extractErrorMessage(err),
                              );
                            }
                          }}
                          className="rounded border border-outline px-2 py-1 text-xs"
                        >
                          Desactivar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: "¿Activar depósito?",
                              confirmText: "Sí, activar",
                            });
                            if (!ok) return;
                            try {
                              await depositos.activar(dId);
                              showSuccess("Depósito activado");
                            } catch (err) {
                              showError(
                                "Error al activar",
                                extractErrorMessage(err),
                              );
                            }
                          }}
                          className="rounded border border-outline px-2 py-1 text-xs"
                        >
                          Activar
                        </button>
                      )}
                    </>
                  )}
                </>
              );
            }}
          />
          {depositos.dependencias && (
            <JsonPreview
              label="Dependencias del depósito seleccionado"
              data={depositos.dependencias}
              defaultOpen
            />
          )}
        </SectionCard>
      )}

      {activeTab === "estructura" && (
        <SectionCard title="Estructura edilicia y dependencias">
          <div className="grid gap-3 md:grid-cols-2">
            <JsonPreview
              label="Estructura (/estructura)"
              data={edificio.estructura}
              defaultOpen
            />
            <JsonPreview
              label="Dependencias (/dependencias)"
              data={edificio.dependencias}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
