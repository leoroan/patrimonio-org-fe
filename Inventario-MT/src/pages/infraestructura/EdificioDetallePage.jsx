// Sede física de edificio: articula oficinas (con edición y responsables), depósitos, ubicaciones tipificadas y estructura.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  useAsignacion,
  useBien,
  useDeposito,
  useDireccion,
  useEdificio,
  useEmpleado,
  useOficina,
  useResponsabilidadOficina,
  useUbicacion,
} from "@/hooks";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
  ModalTraspasoResponsable,
} from "@/features/comprobantes";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS,
  CARGO_EMPLEADO,
} from "@/domain";
import { confirmAction, showError, showSuccess } from "@/utils/alerts";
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
import Pagination from "@/components/base/Pagination";
import RowActionMenu from "@/components/base/RowActionMenu";
import ResumenRelacionalCard from "@/components/base/ResumenRelacionalCard";
import SearchableSelect from "@/components/base/SearchableSelect";
import DetailSkeleton from "@/components/base/DetailSkeleton";

function sortItems(items, sortKey) {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sortKey === "nombre_asc") {
      return String(a.nombre ?? "").localeCompare(String(b.nombre ?? ""), "es");
    }
    if (sortKey === "nombre_desc") {
      return String(b.nombre ?? "").localeCompare(String(a.nombre ?? ""), "es");
    }
    if (sortKey === "estado_asc") {
      return Number(a.activo === false) - Number(b.activo === false);
    }
    if (sortKey === "estado_desc") {
      return Number(b.activo === false) - Number(a.activo === false);
    }
    return 0;
  });
  return copy;
}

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
  const responsabilidades = useResponsabilidadOficina();
  const asignacionesOficina = useAsignacion();
  const canVerAsignaciones = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(
    permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION),
  );
  const canVerBienes = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canTraspasarResponsabilidad = can(
    permiso(ACCIONES.EDITAR, RECURSOS.RESPONSABILIDAD_OFICINA),
  );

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

  const [activeTab, setActiveTab] = useState("oficinas");
  const [selectedOficina, setSelectedOficina] = useState(null);
  const [selectedDeposito, setSelectedDeposito] = useState(null);
  const [showOfiForm, setShowOfiForm] = useState(false);
  const [showDepForm, setShowDepForm] = useState(false);
  const [showEditOfiForm, setShowEditOfiForm] = useState(false);
  const [entregaOficinaTarget, setEntregaOficinaTarget] = useState(null);
  const [devolucionOficinaTarget, setDevolucionOficinaTarget] = useState(null);
  const [pdfOficinaTarget, setPdfOficinaTarget] = useState(null);
  const [traspasoOficinaTarget, setTraspasoOficinaTarget] = useState(null);

  // Carga bajo demanda: empleados y bienes solo al operar sobre una oficina o abrir formularios.
  const empleados = useEmpleado({
    autoFetch: Boolean(selectedOficina) || showOfiForm || showEditOfiForm,
    initialParams: { noPagination: true },
  });
  const bienes = useBien({
    autoFetch: Boolean(selectedOficina) && canVerBienes,
    initialParams: { noPagination: true },
  });

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienes.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienes.data]);

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const e of empleados.data) map.set(String(getEntityId(e)), e);
    return map;
  }, [empleados.data]);

  // Filtros, orden y paginación client-side de Oficinas
  const [ofiSearch, setOfiSearch] = useState("");
  const [ofiSort, setOfiSort] = useState("nombre_asc");
  const [ofiPage, setOfiPage] = useState(1);
  const [ofiLimit, setOfiLimit] = useState(10);

  // Filtros, orden y paginación client-side de Depósitos
  const [depSearch, setDepSearch] = useState("");
  const [depSort, setDepSort] = useState("nombre_asc");
  const [depPage, setDepPage] = useState(1);
  const [depLimit, setDepLimit] = useState(10);

  // Formularios de creación
  const [ubiForm, setUbiForm] = useState({
    nombre: "",
    tipo: "EDIFICIO",
    piso: "",
    sector: "",
  });
  const [ofiForm, setOfiForm] = useState({
    nombre: "",
    direccionId: "",
    numero: "",
    piso: "",
  });
  const [depForm, setDepForm] = useState({
    nombre: "",
    codigo: "",
    descripcion: "",
  });

  // Formulario de edición y asignación de responsable en el panel de oficina seleccionada
  const [editOfiForm, setEditOfiForm] = useState({
    nombre: "",
    numero: "",
    piso: "",
    internoTelefonico: "",
    direccionId: "",
  });
  const [respForm, setRespForm] = useState({
    empleadoId: "",
    cargoResponsabilidad: "",
    fechaDesde: "",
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

  const ubicacionesEdificio = useMemo(
    () =>
      ubicaciones.data.filter(
        (u) => u.edificioId == null || String(u.edificioId) === String(id),
      ),
    [ubicaciones.data, id],
  );

  const espaciosComunesEdificio = useMemo(
    () =>
      ubicacionesEdificio.filter(
        (u) => String(u.tipo || "").toUpperCase() === "EDIFICIO",
      ),
    [ubicacionesEdificio],
  );

  const ubicacionIdsEdificio = useMemo(
    () => new Set(ubicacionesEdificio.map((u) => String(getEntityId(u)))),
    [ubicacionesEdificio],
  );

  const oficinasEdificio = useMemo(
    () =>
      oficinas.data.filter((item) => {
        if (item.edificioId != null)
          return String(item.edificioId) === String(id);
        if (ubicacionIdsEdificio.size > 0 && item.ubicacionId != null) {
          return ubicacionIdsEdificio.has(String(item.ubicacionId));
        }
        return true;
      }),
    [oficinas.data, id, ubicacionIdsEdificio],
  );

  const depositosEdificio = useMemo(
    () =>
      depositos.data.filter((item) => {
        if (item.edificioId != null)
          return String(item.edificioId) === String(id);
        if (ubicacionIdsEdificio.size > 0 && item.ubicacionId != null) {
          return ubicacionIdsEdificio.has(String(item.ubicacionId));
        }
        return true;
      }),
    [depositos.data, id, ubicacionIdsEdificio],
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

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((e) => {
        const eId = getEntityId(e);
        const fullName = [e.apellido, e.nombre].filter(Boolean).join(", ");
        return {
          value: String(eId),
          label: fullName || `Empleado #${eId}`,
          sublabel: e.legajo ? `Legajo ${e.legajo}` : `#${eId}`,
        };
      }),
    [empleados.data],
  );

  // Filtrado, orden y paginación de Oficinas
  const filteredOficinas = useMemo(() => {
    const q = ofiSearch.trim().toLowerCase();
    const filtered = q
      ? oficinasEdificio.filter((o) => {
          const ub =
            o.ubicacion || ubicacionMap.get(String(o.ubicacionId ?? ""));
          const dir =
            o.direccion || direccionMap.get(String(o.direccionId ?? ""));
          return [o.nombre, ub?.nombre, dir?.nombre]
            .filter(Boolean)
            .some((text) => String(text).toLowerCase().includes(q));
        })
      : oficinasEdificio;
    return sortItems(filtered, ofiSort);
  }, [oficinasEdificio, ofiSearch, ofiSort, ubicacionMap, direccionMap]);

  const ofiTotalPages = Math.max(
    1,
    Math.ceil(filteredOficinas.length / ofiLimit),
  );
  const safeOfiPage = Math.min(ofiPage, ofiTotalPages);
  const paginatedOficinas = useMemo(() => {
    const start = (safeOfiPage - 1) * ofiLimit;
    return filteredOficinas.slice(start, start + ofiLimit);
  }, [filteredOficinas, safeOfiPage, ofiLimit]);

  // Filtrado, orden y paginación de Depósitos
  const filteredDepositos = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    const filtered = q
      ? depositosEdificio.filter((d) => {
          const ub =
            d.ubicacion || ubicacionMap.get(String(d.ubicacionId ?? ""));
          return [d.nombre, d.descripcion, ub?.nombre]
            .filter(Boolean)
            .some((text) => String(text).toLowerCase().includes(q));
        })
      : depositosEdificio;
    return sortItems(filtered, depSort);
  }, [depositosEdificio, depSearch, depSort, ubicacionMap]);

  const depTotalPages = Math.max(
    1,
    Math.ceil(filteredDepositos.length / depLimit),
  );
  const safeDepPage = Math.min(depPage, depTotalPages);
  const paginatedDepositos = useMemo(() => {
    const start = (safeDepPage - 1) * depLimit;
    return filteredDepositos.slice(start, start + depLimit);
  }, [filteredDepositos, safeDepPage, depLimit]);

  async function handleCrearUbicacion(event) {
    event.preventDefault();
    try {
      await edificio.crearUbicacion(id, {
        nombre: ubiForm.nombre.trim(),
        tipo: ubiForm.tipo || "EDIFICIO",
        ...(ubiForm.piso.trim() ? { piso: ubiForm.piso.trim() } : {}),
        ...(ubiForm.sector.trim() ? { sector: ubiForm.sector.trim() } : {}),
      });
      setUbiForm({ nombre: "", tipo: "EDIFICIO", piso: "", sector: "" });
      showSuccess("Ubicación creada");
      await ubicaciones.fetchAll({ edificioId: id, noPagination: true });
    } catch (err) {
      showError("Error al crear ubicación", extractErrorMessage(err));
    }
  }

  async function handleCrearOficina(event) {
    event.preventDefault();
    try {
      await oficinas.create({
        edificioId: Number(id) || id,
        direccionId: Number(ofiForm.direccionId) || ofiForm.direccionId,
        nombre: ofiForm.nombre.trim(),
        ...(ofiForm.numero.trim() ? { numero: ofiForm.numero.trim() } : {}),
        ...(ofiForm.piso.trim() ? { piso: ofiForm.piso.trim() } : {}),
      });
      setOfiForm({ nombre: "", direccionId: "", numero: "", piso: "" });
      showSuccess("Oficina creada");
      await Promise.all([
        oficinas.fetchAll({ edificioId: id, noPagination: true }),
        ubicaciones.fetchAll({ edificioId: id, noPagination: true }),
      ]);
    } catch (err) {
      showError("Error al crear oficina", extractErrorMessage(err));
    }
  }

  async function handleCrearDeposito(event) {
    event.preventDefault();
    try {
      await depositos.create({
        edificioId: Number(id) || id,
        nombre: depForm.nombre.trim(),
        ...(depForm.codigo.trim() ? { codigo: depForm.codigo.trim() } : {}),
        ...(depForm.descripcion.trim()
          ? { descripcion: depForm.descripcion.trim() }
          : {}),
      });
      setDepForm({ nombre: "", codigo: "", descripcion: "" });
      showSuccess("Depósito creado");
      await Promise.all([
        depositos.fetchAll({ edificioId: id, noPagination: true }),
        ubicaciones.fetchAll({ edificioId: id, noPagination: true }),
      ]);
    } catch (err) {
      showError("Error al crear depósito", extractErrorMessage(err));
    }
  }

  function fetchAsignacionesDeOficina(oficinaId) {
    if (!oficinaId || !canVerAsignaciones) return Promise.resolve();
    return asignacionesOficina
      .fetchAll({ oficinaId, noPagination: true })
      .catch(() => {});
  }

  function handleGestionarOficina(oficinaRow) {
    const oId = getEntityId(oficinaRow);
    setSelectedOficina(oficinaRow);
    setEditOfiForm({
      nombre: oficinaRow.nombre || "",
      numero: oficinaRow.numero ?? "",
      piso: oficinaRow.piso ?? "",
      internoTelefonico: oficinaRow.internoTelefonico ?? "",
      direccionId:
        oficinaRow.direccionId != null ? String(oficinaRow.direccionId) : "",
    });
    setRespForm({ empleadoId: "", cargoResponsabilidad: "", fechaDesde: "" });
    responsabilidades.fetchPorOficina(oId).catch(() => {});
    oficinas.fetchDependencias(oId).catch(() => {});
    fetchAsignacionesDeOficina(oId);
  }

  async function handleActualizarOficina(event) {
    event.preventDefault();
    if (!selectedOficina) return;
    const oId = getEntityId(selectedOficina);
    try {
      const nextNombre = editOfiForm.nombre.trim();
      const nextPiso = editOfiForm.piso.trim() || null;
      const payload = {
        nombre: nextNombre,
        numero: editOfiForm.numero.trim() || null,
        piso: nextPiso,
        internoTelefonico: editOfiForm.internoTelefonico.trim() || null,
        ...(editOfiForm.direccionId
          ? {
              direccionId:
                Number(editOfiForm.direccionId) || editOfiForm.direccionId,
            }
          : {}),
      };
      await oficinas.update(oId, payload);

      // Sincronización 1:1 con la Ubicacion física asociada si cambió nombre o piso.
      const ubicacionId =
        selectedOficina.ubicacionId ?? getEntityId(selectedOficina.ubicacion);
      const prevNombre = String(selectedOficina.nombre ?? "").trim();
      const prevPiso = String(selectedOficina.piso ?? "").trim() || null;
      const shouldSyncUbicacion =
        Boolean(ubicacionId) &&
        (nextNombre !== prevNombre || nextPiso !== prevPiso);

      if (shouldSyncUbicacion) {
        await ubicaciones.update(ubicacionId, {
          nombre: nextNombre,
          piso: nextPiso,
        });
      }

      showSuccess("Oficina actualizada");
      setSelectedOficina((prev) =>
        prev
          ? {
              ...prev,
              ...payload,
              ...(shouldSyncUbicacion && prev.ubicacion
                ? {
                    ubicacion: {
                      ...prev.ubicacion,
                      nombre: nextNombre,
                      piso: nextPiso,
                    },
                  }
                : {}),
            }
          : prev,
      );
      await Promise.all([
        oficinas.fetchAll({ edificioId: id, noPagination: true }),
        ...(shouldSyncUbicacion
          ? [ubicaciones.fetchAll({ edificioId: id, noPagination: true })]
          : []),
      ]);
    } catch (err) {
      showError("Error al actualizar oficina", extractErrorMessage(err));
    }
  }

  async function handleToggleEstadoOficina() {
    if (!selectedOficina) return;
    const oId = getEntityId(selectedOficina);
    const isActive = selectedOficina.activo !== false;
    const ok = await confirmAction({
      title: isActive ? "¿Desactivar oficina?" : "¿Activar oficina?",
      text: isActive
        ? "La oficina quedará marcada como inactiva."
        : "La oficina volverá a estar activa para operaciones.",
      confirmText: isActive ? "Sí, desactivar" : "Sí, activar",
      icon: isActive ? "warning" : "question",
      danger: isActive,
    });
    if (!ok) return;
    try {
      if (isActive) {
        await oficinas.desactivar(oId);
        showSuccess("Oficina desactivada");
      } else {
        await oficinas.activar(oId);
        showSuccess("Oficina activada");
      }
      setSelectedOficina((prev) =>
        prev ? { ...prev, activo: !isActive } : prev,
      );
      await oficinas.fetchAll({ edificioId: id, noPagination: true });
    } catch (err) {
      showError(
        isActive ? "Error al desactivar oficina" : "Error al activar oficina",
        extractErrorMessage(err),
      );
    }
  }

  async function handleAgregarResponsable(event) {
    event.preventDefault();
    if (!selectedOficina || !respForm.empleadoId) return;
    const oId = getEntityId(selectedOficina);
    try {
      await oficinas.crearResponsabilidad(oId, {
        empleadoId: Number(respForm.empleadoId) || respForm.empleadoId,
        ...(respForm.cargoResponsabilidad.trim()
          ? { cargoResponsabilidad: respForm.cargoResponsabilidad.trim() }
          : {}),
        ...(respForm.fechaDesde ? { fechaDesde: respForm.fechaDesde } : {}),
      });
      setRespForm({ empleadoId: "", cargoResponsabilidad: "", fechaDesde: "" });
      showSuccess("Responsable asignado a la oficina");
      await Promise.allSettled([
        responsabilidades.fetchPorOficina(oId),
        oficinas.fetchAll({ edificioId: id, noPagination: true }),
      ]);
    } catch (err) {
      showError("Error al asignar responsable", extractErrorMessage(err));
    }
  }

  async function handleFinalizarResponsable(respRow) {
    const rId = getEntityId(respRow);
    const ok = await confirmAction({
      title: "¿Finalizar responsabilidad?",
      text: "Se registrará el cierre de la responsabilidad vigente en esta oficina.",
      confirmText: "Sí, finalizar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await responsabilidades.finalizar(rId, {});
      showSuccess("Responsabilidad finalizada");
      if (selectedOficina) {
        await Promise.allSettled([
          responsabilidades.fetchPorOficina(getEntityId(selectedOficina)),
          oficinas.fetchAll({ edificioId: id, noPagination: true }),
        ]);
      }
    } catch (err) {
      showError("Error al finalizar responsabilidad", extractErrorMessage(err));
    }
  }

  const tabs = [
    { key: "oficinas", label: "Oficinas", count: oficinasEdificio.length },
    { key: "depositos", label: "Depósitos", count: depositosEdificio.length },
    {
      key: "ubicaciones",
      label: "Espacios comunes",
      count: espaciosComunesEdificio.length,
    },
    { key: "estructura", label: "Estructura y dependencias" },
  ];

  const reg = edificio.item;

  if (!reg && !edificio.error) {
    return <DetailSkeleton cards={2} />;
  }

  const selectedOficinaLive = selectedOficina
    ? oficinasEdificio.find(
        (o) =>
          String(getEntityId(o)) === String(getEntityId(selectedOficina)),
      ) || selectedOficina
    : null;

  const selectedOficinaUbicacion = selectedOficinaLive
    ? selectedOficinaLive.ubicacion ||
      ubicacionMap.get(String(selectedOficinaLive.ubicacionId ?? ""))
    : null;
  const selectedOficinaDireccion = selectedOficinaLive
    ? selectedOficinaLive.direccion ||
      direccionMap.get(String(selectedOficinaLive.direccionId ?? ""))
    : null;
  const responsableVigenteOficina =
    responsabilidades.data.find((r) => !r.fechaHasta && r.vigente !== false) ??
    null;

  const responsableEfectivoSelected = (() => {
    if (responsableVigenteOficina) {
      const empId =
        responsableVigenteOficina.empleadoId ??
        getEntityId(responsableVigenteOficina.empleado);
      const emp =
        responsableVigenteOficina.empleado ||
        (empId != null ? empleadoMap.get(String(empId)) : null);
      return {
        empleado: emp ?? null,
        empleadoId: empId ?? null,
        cargoResponsabilidad:
          responsableVigenteOficina.cargoResponsabilidad ||
          CARGO_EMPLEADO.ENCARGADO,
        origen: "OFICINA",
        esHeredado: false,
      };
    }
    const backendResp = selectedOficinaLive?.responsableEfectivo ?? null;
    if (backendResp) {
      return {
        empleado: backendResp.empleado ?? null,
        empleadoId: getEntityId(backendResp.empleado) || null,
        cargoResponsabilidad: backendResp.cargoResponsabilidad ?? null,
        origen: backendResp.origen ?? "SIN_RESPONSABLE",
        esHeredado: Boolean(backendResp.esHeredado),
      };
    }
    return {
      empleado: null,
      empleadoId: null,
      cargoResponsabilidad: null,
      origen: "SIN_RESPONSABLE",
      esHeredado: false,
    };
  })();

  function renderResponsableEfectivoBadge(resp) {
    const origen = resp?.origen || "SIN_RESPONSABLE";
    const emp = resp?.empleado;
    const empId = getEntityId(emp) || resp?.empleadoId;
    const empNombre = emp
      ? [emp.apellido, emp.nombre].filter(Boolean).join(", ") ||
        `Empleado #${empId}`
      : empId
        ? `Empleado #${empId}`
        : "";

    if (origen === "OFICINA" && empNombre) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {empId ? (
            <Link
              to={`/organizacion/empleados/${empId}`}
              className="font-medium text-primary underline"
            >
              {empNombre}
            </Link>
          ) : (
            <span className="font-medium text-on-surface">{empNombre}</span>
          )}
          <span className="inline-flex items-center rounded border border-success/30 bg-success-container px-1.5 py-0.5 text-[10px] font-semibold text-on-success-container">
            Encargado/a (Oficina)
          </span>
        </div>
      );
    }

    if (origen === "DIRECCION" && empNombre) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {empId ? (
            <Link
              to={`/organizacion/empleados/${empId}`}
              className="font-medium text-primary underline"
            >
              {empNombre}
            </Link>
          ) : (
            <span className="font-medium text-on-surface">{empNombre}</span>
          )}
          <span className="inline-flex items-center rounded border border-primary/30 bg-primary-container px-1.5 py-0.5 text-[10px] font-semibold text-on-primary-container">
            Director/a (Heredado de Dirección)
          </span>
        </div>
      );
    }

    return (
      <span className="inline-flex items-center rounded border border-outline bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
        Sin responsable
      </span>
    );
  }
  const bienesOficinaVigentesCount = selectedOficina
    ? asignacionesOficina.data.filter(
        (a) =>
          !a.fechaHasta &&
          a.vigente !== false &&
          String(a.oficinaId ?? getEntityId(a.oficina)) ===
            String(getEntityId(selectedOficina)),
      ).length
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Infraestructura · Sede edilicia"
        title={reg ? `Edificio: ${reg.nombre}` : `Edificio #${id}`}
        description="Coordina las oficinas (con dirección y responsables), depósitos de resguardo y ubicaciones tipificadas del edificio."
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

      {activeTab === "oficinas" && (
        <div className="space-y-4">
          {showOfiForm && can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA)) && (
            <SectionCard
              title="Nueva oficina"
              subtitle="Vinculada a este edificio y a una Dirección organizativa"
              focusKey="nueva-oficina"
              actions={
                <button
                  type="button"
                  onClick={() => setShowOfiForm(false)}
                  className="rounded border border-outline bg-surface px-2 py-1 text-xs"
                >
                  Cerrar
                </button>
              }
            >
              <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-3 py-2 text-xs text-on-surface">
                <i
                  className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  La oficina quedará registrada en este edificio y disponible
                  para asignar responsables y bienes patrimoniales.
                </span>
              </p>
              <form
                onSubmit={async (e) => {
                  await handleCrearOficina(e);
                  setShowOfiForm(false);
                }}
                className="grid gap-2 md:grid-cols-5"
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
                  value={ofiForm.direccionId}
                  onChange={(val) =>
                    setOfiForm({ ...ofiForm, direccionId: val })
                  }
                  options={direccionesOptions}
                  placeholder="Dirección organizativa *"
                  emptyMessage="Sin direcciones coincidentes"
                  required
                />
                <input
                  placeholder="Número (ej: 204)"
                  value={ofiForm.numero}
                  onChange={(e) =>
                    setOfiForm({ ...ofiForm, numero: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
                <input
                  placeholder="Piso (ej: 2 / PB)"
                  value={ofiForm.piso}
                  onChange={(e) =>
                    setOfiForm({ ...ofiForm, piso: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  Crear oficina
                </button>
              </form>
            </SectionCard>
          )}

          <SectionCard
            title="Oficinas del edificio"
            subtitle="Oficinas registradas en esta sede, vinculadas a su Dirección organizativa y responsables"
            actions={
              can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA)) ? (
                <button
                  type="button"
                  onClick={() => setShowOfiForm((prev) => !prev)}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  {showOfiForm ? "Cerrar formulario" : "+ Nueva oficina"}
                </button>
              ) : null
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={ofiSearch}
                onChange={(e) => {
                  setOfiSearch(e.target.value);
                  setOfiPage(1);
                }}
                placeholder="Buscar por nombre, ubicación o dirección..."
                className="h-9 min-w-[220px] flex-1 rounded border border-outline bg-surface px-2.5 text-xs"
              />
              <select
                value={ofiSort}
                onChange={(e) => {
                  setOfiSort(e.target.value);
                  setOfiPage(1);
                }}
                aria-label="Ordenar oficinas"
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              >
                <option value="nombre_asc">Nombre (A–Z)</option>
                <option value="nombre_desc">Nombre (Z–A)</option>
                <option value="estado_asc">Activas primero</option>
                <option value="estado_desc">Inactivas primero</option>
              </select>
            </div>

            <DataTable
              actionsWidthClass="w-52"
              columns={[
                { key: "nombre", label: "Nombre" },
                {
                  key: "numero",
                  label: "Número",
                  widthClass: "w-28",
                  render: (r) => {
                    const ub =
                      r.ubicacion ||
                      ubicacionMap.get(String(r.ubicacionId ?? ""));
                    if (r.numero) return r.numero;
                    if (r.piso || ub?.piso) return `Piso ${r.piso || ub.piso}`;
                    return `#${getEntityId(r)}`;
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
                {
                  key: "responsableEfectivo",
                  label: "Responsable efectivo",
                  render: (r) =>
                    renderResponsableEfectivoBadge(r.responsableEfectivo),
                },
              ]}
              rows={paginatedOficinas}
              loading={oficinas.loading}
              renderActions={(r) => {
                const isDeleted = Boolean(r.deletedAt || r.eliminado);

                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canCrearAsignacion && !isDeleted && r.activo !== false && (
                      <button
                        type="button"
                        onClick={() => setEntregaOficinaTarget(r)}
                        className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                      >
                        <i className="bi bi-plus-lg" aria-hidden="true" />
                        <span>Entregar bien</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleGestionarOficina(r)}
                      className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary/5"
                    >
                      Gestionar
                    </button>
                  </div>
                );
              }}
            />

            <Pagination
              pagination={{
                total: filteredOficinas.length,
                pages: ofiTotalPages,
                current: safeOfiPage,
                limit: ofiLimit,
              }}
              onPageChange={setOfiPage}
              onLimitChange={(nextLimit) => {
                setOfiLimit(nextLimit);
                setOfiPage(1);
              }}
              loading={oficinas.loading}
            />
          </SectionCard>

          {selectedOficina && (
            <SectionCard
              title={`Gestión de oficina: ${selectedOficina.nombre}`}
              subtitle="Información física, responsables y dependencias"
              focusKey={selectedOficina.id ?? selectedOficina.nombre}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  {canCrearAsignacion && selectedOficina.activo !== false && (
                    <button
                      type="button"
                      onClick={() => setEntregaOficinaTarget(selectedOficina)}
                      className="inline-flex items-center gap-1.5 rounded bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                    >
                      <i className="bi bi-plus-lg" aria-hidden="true" />
                      <span>Entregar bien a oficina</span>
                    </button>
                  )}
                  {canTraspasarResponsabilidad &&
                    selectedOficina.activo !== false && (
                      <button
                        type="button"
                        onClick={() => setTraspasoOficinaTarget(selectedOficina)}
                        className="inline-flex items-center gap-1.5 rounded border border-primary bg-surface px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-container"
                      >
                        <i
                          className="bi bi-person-lines-fill"
                          aria-hidden="true"
                        />
                        <span>Traspasar responsabilidad</span>
                      </button>
                    )}
                  {can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA)) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowEditOfiForm((prev) => !prev)}
                        className="rounded border border-primary px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-container"
                      >
                        {showEditOfiForm ? "Cancelar edición" : "Editar"}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleEstadoOficina}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          selectedOficina.activo !== false
                            ? "border-error/40 bg-error-container text-on-error-container hover:opacity-90"
                            : "border-success/40 bg-success-container text-on-success-container hover:opacity-90"
                        }`}
                      >
                        <i
                          className={`bi ${
                            selectedOficina.activo !== false
                              ? "bi-slash-circle"
                              : "bi-check-circle"
                          }`}
                          aria-hidden="true"
                        />
                        <span>
                          {selectedOficina.activo !== false
                            ? "Desactivar"
                            : "Activar"}
                        </span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOficina(null);
                      setShowEditOfiForm(false);
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Cerrar
                  </button>
                </div>
              }
            >
              <div className="grid gap-3 md:grid-cols-4">
                <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">
                    Edificio
                  </p>
                  <p className="text-xs font-semibold text-on-surface">
                    {reg?.nombre || `Edificio #${id}`}
                  </p>
                </div>
                <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">
                    Número / Piso
                  </p>
                  <p className="text-xs font-semibold text-on-surface">
                    {[
                      selectedOficina.numero
                        ? `N.º ${selectedOficina.numero}`
                        : null,
                      selectedOficina.piso || selectedOficinaUbicacion?.piso
                        ? `Piso ${selectedOficina.piso || selectedOficinaUbicacion.piso}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                </div>
                <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">
                    Dirección organizativa
                  </p>
                  <p className="text-xs font-semibold text-on-surface">
                    {selectedOficinaDireccion?.nombre ||
                      (selectedOficina.direccionId
                        ? `Dirección #${selectedOficina.direccionId}`
                        : "—")}
                  </p>
                </div>
                <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">Estado</p>
                  <div className="mt-0.5 text-xs font-semibold text-on-surface">
                    {formatEstadoActivo(selectedOficina)}
                  </div>
                </div>
              </div>

              {showEditOfiForm &&
                can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA)) && (
                  <form
                    onSubmit={async (e) => {
                      await handleActualizarOficina(e);
                      setShowEditOfiForm(false);
                    }}
                    className="grid gap-3 rounded border border-outline-variant bg-surface-container-low p-3 md:grid-cols-2"
                  >
                    <label className="space-y-1 text-xs md:col-span-2">
                      <span className="font-medium text-on-surface-variant">
                        Nombre de oficina *
                      </span>
                      <input
                        placeholder="Nombre de oficina *"
                        value={editOfiForm.nombre}
                        onChange={(e) =>
                          setEditOfiForm({
                            ...editOfiForm,
                            nombre: e.target.value,
                          })
                        }
                        className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
                        required
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-on-surface-variant">
                        Número de oficina
                      </span>
                      <input
                        placeholder="Ej: 104 / A-2"
                        value={editOfiForm.numero}
                        onChange={(e) =>
                          setEditOfiForm({
                            ...editOfiForm,
                            numero: e.target.value,
                          })
                        }
                        className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-on-surface-variant">
                        Piso
                      </span>
                      <input
                        placeholder="Ej: 2 / PB"
                        value={editOfiForm.piso}
                        onChange={(e) =>
                          setEditOfiForm({
                            ...editOfiForm,
                            piso: e.target.value,
                          })
                        }
                        className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
                      />
                    </label>
                    <label className="space-y-1 text-xs md:col-span-2">
                      <span className="font-medium text-on-surface-variant">
                        Interno telefónico
                      </span>
                      <input
                        placeholder="Ej: 4120"
                        value={editOfiForm.internoTelefonico}
                        onChange={(e) =>
                          setEditOfiForm({
                            ...editOfiForm,
                            internoTelefonico: e.target.value,
                          })
                        }
                        className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
                      />
                    </label>
                    <div className="space-y-1 text-xs md:col-span-2">
                      <span className="font-medium text-on-surface-variant">
                        Dirección organizativa
                      </span>
                      <SearchableSelect
                        value={editOfiForm.direccionId}
                        onChange={(val) =>
                          setEditOfiForm({ ...editOfiForm, direccionId: val })
                        }
                        options={direccionesOptions}
                        placeholder="Dirección organizativa"
                        emptyMessage="Sin direcciones coincidentes"
                      />
                    </div>
                    <div className="flex items-center gap-2 md:col-span-2">
                      <button
                        type="submit"
                        className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                      >
                        Guardar cambios
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEditOfiForm(false)}
                        className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}

              <div className="grid gap-4 lg:grid-cols-3">
                <div className="space-y-3 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-on-surface">
                      Responsables de oficina
                    </h4>
                  </div>

                  <div className="space-y-1.5 rounded border border-outline-variant bg-surface-container-low p-3 text-xs">
                    <p className="text-[11px] font-medium text-on-surface-variant">
                      Responsable efectivo actual
                    </p>
                    {renderResponsableEfectivoBadge(
                      responsableEfectivoSelected,
                    )}
                    {responsableEfectivoSelected.origen === "DIRECCION" && (
                      <p className="text-[11px] text-on-surface-variant">
                        <i
                          className="bi bi-info-circle mr-1 text-primary"
                          aria-hidden="true"
                        />
                        Esta oficina no tiene un Encargado/a propio designado y
                        hereda la responsabilidad del Director/a vigente de su
                        Dirección. Podés asignar un Encargado/a debajo sin
                        modificar al Director/a de la Dirección.
                      </p>
                    )}
                  </div>

                  {can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA)) && (
                    <form
                      onSubmit={handleAgregarResponsable}
                      className="grid gap-2 md:grid-cols-4"
                    >
                      <SearchableSelect
                        value={respForm.empleadoId}
                        onChange={(val) =>
                          setRespForm({ ...respForm, empleadoId: val })
                        }
                        options={empleadosOptions}
                        placeholder="Seleccionar empleado *"
                        emptyMessage="Sin empleados coincidentes"
                        required
                      />
                       <select
                         value={respForm.cargoResponsabilidad || CARGO_EMPLEADO.ENCARGADO}
                         onChange={(e) =>
                           setRespForm({
                             ...respForm,
                             cargoResponsabilidad: e.target.value,
                           })
                         }
                         aria-label="Cargo de responsabilidad"
                         className="h-9 rounded border border-outline bg-surface px-2 text-xs"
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
                          setRespForm({
                            ...respForm,
                            fechaDesde: e.target.value,
                          })
                        }
                        aria-label="Fecha desde"
                        className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                      >
                        Asignar responsable
                      </button>
                    </form>
                  )}

                  <DataTable
                    columns={[
                      {
                        key: "empleado",
                        label: "Empleado",
                        render: (r) => {
                          const empId = r.empleadoId ?? getEntityId(r.empleado);
                          if (!empId && !r.empleado) return "—";
                          const emp =
                            r.empleado || empleadoMap.get(String(empId));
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
                          r.fechaHasta
                            ? formatDateValue(r.fechaHasta)
                            : "Vigente",
                      },
                    ]}
                    rows={responsabilidades.data}
                    loading={responsabilidades.loading}
                    renderActions={(r) => {
                      if (
                        r.fechaHasta ||
                        !can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA))
                      ) {
                        return null;
                      }
                      return (
                        <button
                          type="button"
                          onClick={() => handleFinalizarResponsable(r)}
                          className="rounded border border-error px-2 py-1 text-xs text-error whitespace-nowrap"
                        >
                          Finalizar
                        </button>
                      );
                    }}
                  />
                </div>

                <div>
                  <ResumenRelacionalCard
                    title="Dependencias de la oficina"
                    data={oficinas.dependencias}
                  />
                </div>
              </div>

              {canVerAsignaciones && (
                <div className="space-y-2 border-t border-outline-variant pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-on-surface">
                        Bienes patrimoniales bajo custodia de la oficina
                      </h4>
                      <p className="text-[11px] text-on-surface-variant">
                        El responsable vigente firma los comprobantes de entrega
                        y devolución en representación de la oficina.
                      </p>
                    </div>
                  </div>

                  <DataTable
                    columns={[
                      {
                        key: "bien",
                        label: "Bien patrimonial",
                        render: (r) => {
                          const bId = r.bienId ?? getEntityId(r.bien);
                          if (!bId) return "—";
                          const bObj = r.bien || bienMap.get(String(bId));
                          const label = bObj
                            ? [
                                bObj.numeroPatrimonio || `#${bId}`,
                                bObj.mtEquipo,
                                bObj.descripcion || bObj.nombre,
                              ]
                                .filter(Boolean)
                                .join(" — ")
                            : `Bien #${bId}`;
                          return (
                            <Link
                              to={`/inventario/bienes/${bId}`}
                              className="text-primary underline"
                            >
                              {label}
                            </Link>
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
                        label: "Estado / Hasta",
                        render: (r) =>
                          r.fechaHasta
                            ? formatDateValue(r.fechaHasta)
                            : "Vigente",
                      },
                      {
                        key: "observaciones",
                        label: "Observaciones",
                        render: (r) => r.observaciones || "—",
                      },
                    ]}
                    rows={asignacionesOficina.data.filter(
                      (a) =>
                        String(a.oficinaId ?? getEntityId(a.oficina)) ===
                        String(getEntityId(selectedOficina)),
                    )}
                    loading={asignacionesOficina.loading}
                    actionsWidthClass="w-72"
                    renderActions={(r) => {
                      const bObj =
                        r.bien || bienMap.get(String(r.bienId ?? ""));
                      const asigConOficina = {
                        ...r,
                        oficina: r.oficina || selectedOficina,
                      };
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setPdfOficinaTarget({
                                asignacion: asigConOficina,
                                bien: bObj,
                                tipoOperacion: "ASIGNACION",
                                tituloModal: "Comprobante de entrega a oficina",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                          >
                            <i
                              className="bi bi-file-earmark-pdf"
                              aria-hidden="true"
                            />
                            <span>PDF Entrega</span>
                          </button>
                          {r.fechaHasta ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPdfOficinaTarget({
                                  asignacion: asigConOficina,
                                  bien: bObj,
                                  tipoOperacion: "DEVOLUCION",
                                  tituloModal:
                                    "Comprobante de devolución de oficina",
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
                            canEditarAsignacion && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDevolucionOficinaTarget(asigConOficina)
                                }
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
                </div>
              )}
            </SectionCard>
          )}
        </div>
      )}

      {activeTab === "depositos" && (
        <div className="space-y-4">
          {showDepForm && can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO)) && (
            <SectionCard
              title="Nuevo depósito"
              subtitle="Espacio de resguardo dentro de este edificio"
              focusKey="nuevo-deposito"
              actions={
                <button
                  type="button"
                  onClick={() => setShowDepForm(false)}
                  className="rounded border border-outline bg-surface px-2 py-1 text-xs"
                >
                  Cerrar
                </button>
              }
            >
              <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-3 py-2 text-xs text-on-surface">
                <i
                  className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  El depósito quedará registrado en este edificio para
                  resguardar bienes disponibles, en tránsito o stock de insumos.
                </span>
              </p>
              <form
                onSubmit={async (e) => {
                  await handleCrearDeposito(e);
                  setShowDepForm(false);
                }}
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
                <input
                  placeholder="Código (ej: DEP-CENTRAL)"
                  value={depForm.codigo}
                  onChange={(e) =>
                    setDepForm({ ...depForm, codigo: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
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
            </SectionCard>
          )}

          <SectionCard
            title="Depósitos de resguardo"
            subtitle="Espacios de resguardo para bienes disponibles o en tránsito (no son destinatarios de asignaciones)."
            actions={
              can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO)) ? (
                <button
                  type="button"
                  onClick={() => setShowDepForm((prev) => !prev)}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  {showDepForm ? "Cerrar formulario" : "+ Nuevo depósito"}
                </button>
              ) : null
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={depSearch}
                onChange={(e) => {
                  setDepSearch(e.target.value);
                  setDepPage(1);
                }}
                placeholder="Buscar por nombre, ubicación o descripción..."
                className="h-9 min-w-[220px] flex-1 rounded border border-outline bg-surface px-2.5 text-xs"
              />
              <select
                value={depSort}
                onChange={(e) => {
                  setDepSort(e.target.value);
                  setDepPage(1);
                }}
                aria-label="Ordenar depósitos"
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              >
                <option value="nombre_asc">Nombre (A–Z)</option>
                <option value="nombre_desc">Nombre (Z–A)</option>
                <option value="estado_asc">Activos primero</option>
                <option value="estado_desc">Inactivos primero</option>
              </select>
            </div>

            <DataTable
              actionsWidthClass="w-60"
              columns={[
                { key: "nombre", label: "Nombre" },
                {
                  key: "codigo",
                  label: "Código",
                  render: (r) => r.codigo || "—",
                },
                {
                  key: "descripcion",
                  label: "Descripción",
                  render: (r) => r.descripcion || "—",
                },
                { key: "estado", label: "Estado", render: formatEstadoActivo },
              ]}
              rows={paginatedDepositos}
              loading={depositos.loading}
              renderActions={(r) => {
                const dId = getEntityId(r);
                const isDeleted = Boolean(r.deletedAt || r.eliminado);
                const canEdit = can(
                  permiso(ACCIONES.EDITAR, RECURSOS.DEPOSITO),
                );
                const canDelete = can(
                  permiso(ACCIONES.ELIMINAR, RECURSOS.DEPOSITO),
                );

                const menuItems = [
                  canEdit &&
                    (r.activo !== false
                      ? {
                          label: "Desactivar",
                          danger: true,
                          onClick: async () => {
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
                          },
                        }
                      : {
                          label: "Activar",
                          onClick: async () => {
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
                          },
                        }),
                  canDelete &&
                    (!isDeleted
                      ? {
                          label: "Eliminar",
                          danger: true,
                          onClick: async () => {
                            const ok = await confirmAction({
                              title: "¿Eliminar depósito?",
                              text: "El depósito quedará marcado como eliminado.",
                              confirmText: "Sí, eliminar",
                              icon: "warning",
                              danger: true,
                            });
                            if (!ok) return;
                            try {
                              await depositos.remove(dId);
                              if (
                                selectedDeposito &&
                                String(getEntityId(selectedDeposito)) ===
                                  String(dId)
                              ) {
                                setSelectedDeposito(null);
                              }
                              showSuccess("Depósito eliminado");
                            } catch (err) {
                              showError(
                                "Error al eliminar",
                                extractErrorMessage(err),
                              );
                            }
                          },
                        }
                      : {
                          label: "Restaurar",
                          onClick: async () => {
                            try {
                              await depositos.restaurar(dId);
                              showSuccess("Depósito restaurado");
                            } catch (err) {
                              showError(
                                "Error al restaurar",
                                extractErrorMessage(err),
                              );
                            }
                          },
                        }),
                ].filter(Boolean);

                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      title="Ver stock y dependencias"
                      onClick={() => {
                        setSelectedDeposito(r);
                        depositos.fetchDependencias(dId).catch(() => {});
                      }}
                      className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                    >
                      Ver stock
                    </button>
                    <RowActionMenu items={menuItems} />
                  </div>
                );
              }}
            />

            <Pagination
              pagination={{
                total: filteredDepositos.length,
                pages: depTotalPages,
                current: safeDepPage,
                limit: depLimit,
              }}
              onPageChange={setDepPage}
              onLimitChange={(nextLimit) => {
                setDepLimit(nextLimit);
                setDepPage(1);
              }}
              loading={depositos.loading}
            />

            {depositos.dependencias && (
              <ResumenRelacionalCard
                title={
                  selectedDeposito
                    ? `Stock y dependencias: ${selectedDeposito.nombre}`
                    : "Stock y dependencias del depósito"
                }
                data={depositos.dependencias}
              />
            )}
          </SectionCard>
        </div>
      )}

      {activeTab === "ubicaciones" && (
        <SectionCard
          title="Espacios comunes del edificio"
          subtitle="Áreas generales del edificio fuera de oficinas y depósitos"
        >
          <p className="flex items-start gap-2 rounded border border-primary/25 bg-primary-container/50 px-3 py-2 text-xs text-on-surface">
            <i
              className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              Usá esta sección solo para áreas generales del edificio que no son
              oficina ni depósito (ej. hall, pasillo, playón o recepción), para
              poder ubicar bienes como matafuegos, cámaras o mobiliario común.
            </span>
          </p>
          {can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION)) && (
            <form
              onSubmit={handleCrearUbicacion}
              className="grid gap-2 md:grid-cols-4"
            >
              <input
                placeholder="Nombre del espacio común *"
                value={ubiForm.nombre}
                onChange={(e) =>
                  setUbiForm({ ...ubiForm, nombre: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <input
                placeholder="Piso"
                value={ubiForm.piso}
                onChange={(e) =>
                  setUbiForm({ ...ubiForm, piso: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <input
                placeholder="Sector / ala"
                value={ubiForm.sector}
                onChange={(e) =>
                  setUbiForm({ ...ubiForm, sector: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Crear espacio común
              </button>
            </form>
          )}

          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              { key: "piso", label: "Piso", render: (r) => r.piso || "—" },
              {
                key: "sector",
                label: "Sector",
                render: (r) => r.sector || "—",
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={espaciosComunesEdificio}
            loading={ubicaciones.loading}
          />
        </SectionCard>
      )}

      {activeTab === "estructura" && (
        <SectionCard title="Estructura edilicia y dependencias">
          <div className="grid gap-3 md:grid-cols-2">
            <ResumenRelacionalCard
              title="Estructura edilicia"
              data={edificio.estructura}
            />
            <ResumenRelacionalCard
              title="Dependencias del edificio"
              data={edificio.dependencias}
            />
          </div>
        </SectionCard>
      )}

      <ModalEntregaPatrimonial
        open={Boolean(entregaOficinaTarget)}
        onClose={() => setEntregaOficinaTarget(null)}
        oficinaPreseleccionada={entregaOficinaTarget}
        onSuccess={() => {
          const targetId = getEntityId(entregaOficinaTarget);
          const selId = getEntityId(selectedOficina);
          if (selId && String(selId) === String(targetId)) {
            fetchAsignacionesDeOficina(selId);
            oficinas.fetchDependencias(selId).catch(() => {});
          }
          edificio.fetchDependencias(id).catch(() => {});
        }}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionOficinaTarget)}
        onClose={() => setDevolucionOficinaTarget(null)}
        asignacion={devolucionOficinaTarget}
        bien={
          devolucionOficinaTarget
            ? devolucionOficinaTarget.bien ||
              bienMap.get(String(devolucionOficinaTarget.bienId ?? ""))
            : null
        }
        onSuccess={() => {
          const selId = getEntityId(selectedOficina);
          if (selId) {
            fetchAsignacionesDeOficina(selId);
            oficinas.fetchDependencias(selId).catch(() => {});
          }
          edificio.fetchDependencias(id).catch(() => {});
        }}
      />

      <ModalComprobantePdf
        open={Boolean(pdfOficinaTarget)}
        onClose={() => setPdfOficinaTarget(null)}
        asignacion={pdfOficinaTarget?.asignacion}
        bien={pdfOficinaTarget?.bien}
        tipoOperacion={pdfOficinaTarget?.tipoOperacion}
        tituloModal={pdfOficinaTarget?.tituloModal}
        catalogos={{
          bienes: bienMap,
          empleados: empleadoMap,
          oficinas: oficinasEdificio,
          direcciones: direccionMap,
          ubicaciones: ubicacionMap,
          edificios: reg ? [reg] : [],
          responsabilidadesOficina: responsabilidades.data,
        }}
      />

      <ModalTraspasoResponsable
        open={Boolean(traspasoOficinaTarget)}
        onClose={() => setTraspasoOficinaTarget(null)}
        oficina={traspasoOficinaTarget}
        responsableActual={responsableVigenteOficina}
        bienesOficinaCount={bienesOficinaVigentesCount}
        onSuccess={() => {
          const oId = getEntityId(traspasoOficinaTarget || selectedOficina);
          if (oId) {
            responsabilidades.fetchPorOficina(oId).catch(() => {});
          }
          oficinas.fetchAll({ edificioId: id, noPagination: true }).catch(() => {});
        }}
      />
    </div>
  );
}
