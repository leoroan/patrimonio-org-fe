// Ficha 360° de bien patrimonial: estado, asignaciones XOR, autorizaciones, componentes, reparaciones, línea móvil e historial.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import {
  useAsignacion,
  useAutorizacionUso,
  useBien,
  useCategoriaBien,
  useComponenteBien,
  useDireccion,
  useEmpleado,
  useLineaMovilBien,
  useMarca,
  useModelo,
  useMovimientoBien,
  useOficina,
  useOrdenCompra,
  useProveedor,
  useReparacionBien,
  useUbicacion,
} from "@/hooks";
import { bienService } from "@/services/inventario/bienService";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { useAutoFocusSection } from "@/hooks/useAutoFocusSection";
import {
  esJerarquiaValida,
  tieneContactoLineaMovil,
  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES,
  TIPOS_OPERACION_PATRIMONIAL_LABELS,
  TRANSICIONES_ESTADO_BIEN,
} from "@/domain";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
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
import KeyValueEditor from "@/components/base/KeyValueEditor";
import SearchableSelect from "@/components/base/SearchableSelect";
import DetailSkeleton from "@/components/base/DetailSkeleton";
import BienInsumosCompatiblesSection from "@/components/inventario/BienInsumosCompatiblesSection";
import {
  confirmAction,
  confirmBajaDefinitiva,
  showSuccess,
  showError,
} from "../../utils/alerts";

const ENVELOPE_KEYS = new Set([
  "status",
  "success",
  "requester",
  "message",
  "error",
  "errors",
  "meta",
  "code",
  "timestamp",
  "payload",
]);

const IGNORED_STRUCT_KEYS = new Set([
  "id",
  "_id",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "created_at",
  "updated_at",
  "deleted_at",
  "eliminado",
]);

const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function isIgnoredRelationalKey(key) {
  return (
    ENVELOPE_KEYS.has(key) ||
    IGNORED_STRUCT_KEYS.has(key) ||
    /Id$/.test(key) ||
    /_id$/.test(key)
  );
}

const BIEN_DEP_LABELS = {
  asignaciones: "Asignaciones",
  autorizaciones: "Autorizaciones de uso",
  autorizacionesUso: "Autorizaciones de uso",
  componentes: "Componentes instalados",
  componentesPadre: "Componentes instalados",
  componentesHijo: "Instalado como componente en",
  reparaciones: "Reparaciones",
  lineasMoviles: "Líneas móviles",
  movimientos: "Movimientos registrados",
  remitos: "Remitos asociados",
  insumos: "Insumos compatibles",
  total: "Total de dependencias",
  totalDependencias: "Total de dependencias",
  puedeEliminar: "Puede eliminarse",
};

const BIEN_DEP_LINKS = {
  asignaciones: { to: "/inventario/operaciones", label: "Ver operaciones" },
  movimientos: { to: "/trazabilidad/movimientos", label: "Ver movimientos" },
  remitos: { to: "/trazabilidad/remitos", label: "Ver remitos" },
  reparaciones: { to: "/inventario/operaciones", label: "Ver operaciones" },
  insumos: { to: "/inventario/insumos", label: "Ver insumos" },
};

function unwrapEnvelope(raw) {
  let value = raw;
  for (
    let i = 0;
    i < 4 && value && typeof value === "object" && !Array.isArray(value);
    i += 1
  ) {
    if (Object.prototype.hasOwnProperty.call(value, "payload")) {
      value = value.payload;
    } else if (
      Object.prototype.hasOwnProperty.call(value, "data") &&
      (Object.prototype.hasOwnProperty.call(value, "status") ||
        Object.prototype.hasOwnProperty.call(value, "requester"))
    ) {
      value = value.data;
    } else {
      break;
    }
  }
  return value;
}

function parseAtributosEspecificos(raw) {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return Object.keys(raw).length > 0 ? raw : null;
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return Object.keys(parsed).length > 0 ? parsed : null;
      }
      return { notas: raw.trim() };
    } catch {
      return { notas: raw.trim() };
    }
  }
  return null;
}

function formatKeyLabel(key) {
  return (
    BIEN_DEP_LABELS[key] ||
    String(key)
      .replace(/([A-Z])/g, " $1")
      .replace(/[_-]+/g, " ")
      .replace(/^./, (c) => c.toUpperCase())
      .trim()
  );
}

function formatReadableValue(val) {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Sí" : "No";
  if (typeof val === "string") {
    return ISO_DATE_RE.test(val.trim()) ? formatDateValue(val) : val;
  }
  if (typeof val === "number") return String(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return "Ninguno";
    return val
      .map((item) => {
        if (typeof item === "object" && item) {
          const fullName = [item.apellido, item.nombre]
            .filter(Boolean)
            .join(", ");
          if (item.apellido && item.nombre) return fullName;
          return (
            item.nombre ||
            item.descripcion ||
            item.numeroPatrimonio ||
            item.codigo ||
            item.motivo ||
            item.numeroLinea ||
            item.razonSocial ||
            "—"
          );
        }
        return formatReadableValue(item);
      })
      .join(", ");
  }
  if (typeof val === "object") {
    const fullName = [val.apellido, val.nombre].filter(Boolean).join(", ");
    if (val.apellido && val.nombre) return fullName;
    return (
      val.nombre ||
      val.descripcion ||
      val.numeroPatrimonio ||
      val.codigo ||
      val.motivo ||
      val.numeroLinea ||
      val.razonSocial ||
      Object.entries(val)
        .filter(
          ([k, v]) =>
            !isIgnoredRelationalKey(k) &&
            v !== null &&
            v !== undefined &&
            v !== "",
        )
        .map(([k, v]) => `${formatKeyLabel(k)}: ${formatReadableValue(v)}`)
        .join(" · ") ||
      "—"
    );
  }
  return String(val);
}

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

  const [activeTab, setActiveTab] = useState("ficha");
  const [editingBien, setEditingBien] = useState(false);

  // Carga bajo demanda: los catálogos pesados solo se piden cuando la sección que los usa está visible.
  const STATIC_STALE = 1000 * 60 * 15;
  const asignacionesSinAnidar = asignaciones.data.some(
    (a) =>
      (a.empleadoId && !a.empleado) ||
      (a.oficinaId && !a.oficina) ||
      (a.direccionId && !a.direccion),
  );
  const needsPersonas =
    editingBien || activeTab !== "ficha" || asignacionesSinAnidar;
  const needsBienesCatalogo =
    activeTab === "componentes" ||
    componentesPadre.data.length > 0 ||
    componentesHijo.data.length > 0;

  const empleados = useEmpleado({
    autoFetch: needsPersonas,
    initialParams: { noPagination: true },
  });
  const oficinas = useOficina({
    autoFetch: needsPersonas,
    initialParams: { noPagination: true },
  });
  const direcciones = useDireccion({
    autoFetch: needsPersonas,
    initialParams: { noPagination: true },
  });
  const proveedores = useProveedor({
    autoFetch: activeTab === "reparaciones",
    initialParams: { noPagination: true },
  });
  const categorias = useCategoriaBien({
    autoFetch: true,
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: true,
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: true,
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });
  const ordenesCompra = useOrdenCompra({
    autoFetch: editingBien,
    initialParams: { noPagination: true },
  });
  const bienesCatalogo = useBien({
    autoFetch: needsBienesCatalogo,
    initialParams: { noPagination: true },
  });

  const [formError, setFormError] = useState("");

  const insumosQuery = useQuery({
    queryKey: queryKeys.custom("bien", "insumos-compatibles", String(id ?? "")),
    queryFn: async ({ signal }) => {
      const res = await bienService.getInsumosCompatibles(id, { signal });
      return Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.insumos)
            ? res.insumos
            : [];
    },
    enabled: Boolean(id),
  });
  const insumosCompatibles = insumosQuery.data ?? [];
  const insumosLoading = insumosQuery.isLoading;
  const insumosError = insumosQuery.error ?? null;

  const { ref: editFormRef, isHighlighted: isEditFormHighlighted } =
    useAutoFocusSection(editingBien, { block: "start" });
  const [editForm, setEditForm] = useState({
    numeroPatrimonio: "",
    mtEquipo: "",
    descripcion: "",
    marcaId: "",
    modeloId: "",
    numeroSerie: "",
    categoriaGeneralId: "",
    categoriaBienId: "",
    ubicacionId: "",
    ordenCompraId: "",
    remitoProveedor: "",
    atributosEspecificos: undefined,
  });

  const [motivoBaja, setMotivoBaja] = useState("");
  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [devolucionTarget, setDevolucionTarget] = useState(null);
  const [pdfModalTarget, setPdfModalTarget] = useState(null);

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
    proveedorId: "",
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

  const reg = useMemo(() => unwrapEnvelope(bien.item), [bien.item]);
  const estructuraData = useMemo(
    () => unwrapEnvelope(bien.estructura),
    [bien.estructura],
  );
  const oficinaActual = useMemo(() => {
    const asigVigente = estructuraData?.asignaciones?.find(
      (a) => a.fechaHasta == null,
    );
    return (
      asigVigente?.oficina ??
      asigVigente?.empleado?.adscripciones?.[0]?.oficina ??
      null
    );
  }, [estructuraData]);
  const dependenciasData = useMemo(
    () => unwrapEnvelope(bien.dependencias),
    [bien.dependencias],
  );
  const estadoActual = reg?.estado ?? "DISPONIBLE";
  const esBaja = estadoActual === "BAJA";
  const transicionesPermitidas = TRANSICIONES_ESTADO_BIEN[estadoActual] ?? [];
  const puedePasarAReparacion = transicionesPermitidas.includes("EN_REPARACION");
  const puedeVolverADisponible =
    estadoActual === "EN_REPARACION" &&
    transicionesPermitidas.includes("DISPONIBLE");

  const categoriaMap = useMemo(() => {
    const map = new Map();
    for (const c of categorias.data) map.set(String(getEntityId(c)), c);
    return map;
  }, [categorias.data]);

  const marcaMap = useMemo(() => {
    const map = new Map();
    for (const m of marcas.data) map.set(String(getEntityId(m)), m);
    return map;
  }, [marcas.data]);

  const modeloMap = useMemo(() => {
    const map = new Map();
    for (const m of modelos.data) map.set(String(getEntityId(m)), m);
    return map;
  }, [modelos.data]);

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    for (const u of ubicaciones.data) map.set(String(getEntityId(u)), u);
    return map;
  }, [ubicaciones.data]);

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const e of empleados.data) map.set(String(getEntityId(e)), e);
    return map;
  }, [empleados.data]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    for (const o of oficinas.data) map.set(String(getEntityId(o)), o);
    return map;
  }, [oficinas.data]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const d of direcciones.data) map.set(String(getEntityId(d)), d);
    return map;
  }, [direcciones.data]);

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienesCatalogo.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienesCatalogo.data]);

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

  function renderEmpleadoLink(empId, empObj) {
    if (!empId && !empObj) return "—";
    const e = empObj || empleadoMap.get(String(empId));
    const label = e
      ? [e.apellido, e.nombre].filter(Boolean).join(", ") ||
        e.nombreCompleto ||
        `Empleado #${empId}`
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
  }

  const categoriaActual = useMemo(() => {
    if (!reg) return null;
    const cat =
      reg.categoriaBien ||
      categoriaMap.get(String(reg.categoriaBienId ?? ""));
    if (!cat) return null;
    const padre = cat.categoriaPadreId
      ? categoriaMap.get(String(cat.categoriaPadreId))
      : null;
    return { cat, padre };
  }, [reg, categoriaMap]);

  const marcaNombre = useMemo(() => {
    if (!reg) return null;
    return (
      reg.marca?.nombre ||
      (typeof reg.marca === "string" ? reg.marca : null) ||
      marcaMap.get(String(reg.marcaId ?? ""))?.nombre ||
      null
    );
  }, [reg, marcaMap]);

  const modeloNombre = useMemo(() => {
    if (!reg) return null;
    return (
      reg.modelo?.nombre ||
      (typeof reg.modelo === "string" ? reg.modelo : null) ||
      modeloMap.get(String(reg.modeloId ?? ""))?.nombre ||
      null
    );
  }, [reg, modeloMap]);

  const ubicacionActual = useMemo(() => {
    if (!reg) return null;
    return (
      reg.ubicacion ||
      ubicacionMap.get(String(reg.ubicacionId ?? "")) ||
      null
    );
  }, [reg, ubicacionMap]);

  const asignacionActivaRecord = useMemo(
    () => asignaciones.data.find((a) => !a.fechaHasta) || null,
    [asignaciones.data],
  );

  const asignacionVigente = useMemo(() => {
    const active = asignacionActivaRecord;
    if (!active) return null;
    if (active.empleadoId) {
      const emp =
        active.empleado || empleadoMap.get(String(active.empleadoId));
      return {
        label: emp
          ? `${emp.apellido}, ${emp.nombre}`
          : `Empleado #${active.empleadoId}`,
        tipo: "Empleado",
        to: `/organizacion/empleados/${active.empleadoId}`,
      };
    }
    if (active.oficinaId) {
      const ofi = active.oficina || oficinaMap.get(String(active.oficinaId));
      return {
        label: ofi?.nombre || `Oficina #${active.oficinaId}`,
        tipo: "Oficina",
        to: null,
      };
    }
    if (active.direccionId) {
      const dir =
        active.direccion || direccionMap.get(String(active.direccionId));
      return {
        label: dir?.nombre || `Dirección #${active.direccionId}`,
        tipo: "Dirección",
        to: `/organizacion/direcciones`,
      };
    }
    return null;
  }, [asignacionActivaRecord, empleadoMap, oficinaMap, direccionMap]);

  const atributosObj = useMemo(
    () => parseAtributosEspecificos(reg?.atributosEspecificos),
    [reg],
  );

  const categoriasGeneralesOptions = useMemo(
    () =>
      categorias.data
        .filter((c) => !c.categoriaPadreId)
        .map((c) => ({
          value: String(getEntityId(c)),
          label: c.nombre || `Categoría #${getEntityId(c)}`,
          sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
        })),
    [categorias.data],
  );

  const subcategoriasOptions = useMemo(() => {
    if (!editForm.categoriaGeneralId) return [];
    return categorias.data
      .filter(
        (c) =>
          String(c.categoriaPadreId ?? "") ===
          String(editForm.categoriaGeneralId),
      )
      .map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Subcategoría #${getEntityId(c)}`,
        sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
      }));
  }, [categorias.data, editForm.categoriaGeneralId]);

  const ubicacionesOptions = useMemo(
    () =>
      ubicaciones.data.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.nombre || `Ubicación #${uId}`,
          sublabel: [
            u.tipo,
            u.codigo,
            u.oficina?.nombre,
            u.edificio?.nombre,
            `#${uId}`,
          ]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ubicaciones.data],
  );

  const modelosFiltrados = useMemo(() => {
    if (!editForm.marcaId) return modelos.data;
    return modelos.data.filter(
      (m) => Number(m.marcaId) === Number(editForm.marcaId),
    );
  }, [modelos.data, editForm.marcaId]);

  const marcasOptions = useMemo(
    () =>
      marcas.data.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas.data],
  );

  const modelosOptions = useMemo(
    () =>
      modelosFiltrados.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Modelo #${getEntityId(m)}`,
      })),
    [modelosFiltrados],
  );

  const ordenesCompraOptions = useMemo(
    () =>
      ordenesCompra.data.map((oc) => {
        const ocId = getEntityId(oc);
        return {
          value: String(ocId),
          label: oc.numero || `#${ocId}`,
          sublabel: [oc.proveedor?.razonSocial, oc.estado]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ordenesCompra.data],
  );

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: `#${eId}`,
        };
      }),
    [empleados.data],
  );

  const proveedoresOptions = useMemo(
    () =>
      proveedores.data.map((prov) => {
        const pId = getEntityId(prov);
        return {
          value: String(pId),
          label: prov.razonSocial || prov.nombre || `#${pId}`,
        };
      }),
    [proveedores.data],
  );

  function handleOpenEdit() {
    if (!reg || esBaja) return;
    const catId = String(reg.categoriaBienId ?? reg.categoriaBien?.id ?? "");
    const catObj = categoriaMap.get(catId) || reg.categoriaBien;
    const parentCatId = catObj?.categoriaPadreId
      ? String(catObj.categoriaPadreId)
      : catObj && !catObj.categoriaPadreId
        ? catId
        : "";
    setEditForm({
      numeroPatrimonio: reg.numeroPatrimonio ?? "",
      mtEquipo: reg.mtEquipo ?? "",
      descripcion: reg.descripcion ?? reg.nombre ?? "",
      marcaId: String(reg.marcaId ?? reg.marca?.id ?? ""),
      modeloId: String(reg.modeloId ?? reg.modelo?.id ?? ""),
      numeroSerie: reg.numeroSerie ?? "",
      categoriaGeneralId: parentCatId,
      categoriaBienId: catObj?.categoriaPadreId ? catId : "",
      ubicacionId: String(reg.ubicacionId ?? reg.ubicacion?.id ?? ""),
      ordenCompraId: String(reg.ordenCompraId ?? reg.ordenCompra?.id ?? ""),
      remitoProveedor: reg.remitoProveedor ?? "",
      atributosEspecificos: parseAtributosEspecificos(reg.atributosEspecificos) ?? undefined,
    });
    setEditingBien(true);
    setFormError("");
  }

  async function handleGuardarEdicion(event) {
    event.preventDefault();
    if (esBaja) return;
    setFormError("");
    if (!editForm.ubicacionId) {
      setFormError("La ubicación actual del bien es obligatoria.");
      return;
    }
    const atributosEspecificos =
      editForm.atributosEspecificos &&
      typeof editForm.atributosEspecificos === "object" &&
      Object.keys(editForm.atributosEspecificos).length > 0
        ? editForm.atributosEspecificos
        : undefined;

    const payload = {
      numeroPatrimonio: editForm.numeroPatrimonio.trim(),
      descripcion: editForm.descripcion.trim(),
      ...(editForm.mtEquipo.trim() ? { mtEquipo: editForm.mtEquipo.trim() } : {}),
      marcaId: editForm.marcaId ? Number(editForm.marcaId) : null,
      modeloId: editForm.modeloId ? Number(editForm.modeloId) : null,
      ...(editForm.numeroSerie.trim()
        ? { numeroSerie: editForm.numeroSerie.trim() }
        : {}),
      categoriaBienId:
        Number(editForm.categoriaBienId) || editForm.categoriaBienId,
      ubicacionId: Number(editForm.ubicacionId) || editForm.ubicacionId,
      ordenCompraId: editForm.ordenCompraId
        ? Number(editForm.ordenCompraId)
        : null,
      remitoProveedor: editForm.remitoProveedor.trim() || null,
      ...(atributosEspecificos !== undefined ? { atributosEspecificos } : {}),
    };

    try {
      await bien.update(id, payload);
      showSuccess("Bien actualizado correctamente");
      setEditingBien(false);
      await Promise.allSettled([
        fetchOne(id, { force: true }),
        fetchEstructura(id, { force: true }),
        fetchDependencias(id, { force: true }),
      ]);
    } catch (err) {
      showError("Error al actualizar bien", extractErrorMessage(err));
    }
  }

  const autorizacionesBien = autorizaciones.data.filter(
    (a) => !a.bienId || String(a.bienId) === String(id),
  );
  const lineasBien = lineasMoviles.data.filter(
    (l) => !l.bienId || String(l.bienId) === String(id),
  );

  async function handleCambiarEstado(estadoDestino) {
    setFormError("");
    if (!estadoDestino) return;
    const estadoLabel =
      estadoDestino === "EN_REPARACION"
        ? "En reparación"
        : estadoDestino === "DISPONIBLE"
          ? "Disponible"
          : estadoDestino;
    const ok = await confirmAction({
      title: `¿Pasar el bien a ${estadoLabel}?`,
      text: `El bien pasará al estado ${estadoLabel}.`,
      confirmText: "Sí, cambiar",
    });
    if (!ok) return;
    try {
      await bien.cambiarEstado(id, { estado: estadoDestino });
      showSuccess("Estado actualizado correctamente");
      await Promise.allSettled([
        fetchOne(id, { force: true }),
        movimientos.fetchPorBien(id),
      ]);
    } catch (err) {
      showError("Error al cambiar estado", extractErrorMessage(err));
    }
  }

  async function handleDarDeBaja(event) {
    event.preventDefault();
    if (esBaja) return;
    setFormError("");
    const ok = await confirmBajaDefinitiva({
      numeroPatrimonio: reg?.numeroPatrimonio,
      mtEquipo: reg?.mtEquipo,
      descripcion: reg?.descripcion || reg?.nombre,
      motivo: motivoBaja.trim(),
    });
    if (!ok) return;
    try {
      await bien.darDeBaja(id, {
        ...(motivoBaja.trim() ? { motivo: motivoBaja.trim() } : {}),
      });
      showSuccess("Bien dado de baja definitiva correctamente");
      setEditingBien(false);
      setMotivoBaja("");
      await Promise.allSettled([
        fetchOne(id, { force: true }),
        movimientos.fetchPorBien(id),
      ]);
    } catch (err) {
      showError("Error al dar de baja", extractErrorMessage(err));
    }
  }

  async function refreshBienCustodia() {
    await Promise.allSettled([
      asignaciones.fetchPorBien(id),
      fetchOne(id, { force: true }),
      fetchEstructura(id, { force: true }),
      fetchDependencias(id, { force: true }),
      movimientos.fetchPorBien(id),
    ]);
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
      key: "insumos",
      label: "Insumos compatibles",
      count: insumosCompatibles.length,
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

  if (!reg && !bien.error) {
    return <DetailSkeleton cards={2} />;
  }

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

      {esBaja && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-error/40 bg-error-container px-4 py-3 text-xs text-error"
        >
          <i
            className="bi bi-lock-fill mt-0.5 shrink-0 text-sm"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Bien en estado BAJA definitiva — Solo lectura
            </p>
            <p className="opacity-95">
              Este bien fue dado de baja patrimonial de forma permanente e
              irreversible. Su ficha se mantiene únicamente para consulta y
              trazabilidad histórica: no se permiten ediciones, nuevas
              asignaciones, autorizaciones de uso, reparaciones, instalación de
              componentes ni vinculación o activación de líneas móviles.
            </p>
          </div>
        </div>
      )}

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
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {reg &&
                  estadoActual === "DISPONIBLE" &&
                  !asignacionActivaRecord &&
                  can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) && (
                    <button
                      type="button"
                      onClick={() => setEntregaModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                    >
                      <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                      <span>Entregar bien</span>
                    </button>
                  )}
                {asignacionActivaRecord && (
                  <button
                    type="button"
                    onClick={() =>
                      setPdfModalTarget({
                        asignacion: asignacionActivaRecord,
                        bien: reg,
                        tipoOperacion: "ASIGNACION",
                        tituloModal: "Comprobante de entrega vigente",
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-primary px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary-container"
                  >
                    <i className="bi bi-printer" aria-hidden="true" />
                    <span>Comprobante de entrega</span>
                  </button>
                )}
                {asignacionActivaRecord &&
                  can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)) && (
                    <button
                      type="button"
                      onClick={() => setDevolucionTarget(asignacionActivaRecord)}
                      className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
                    >
                      <i className="bi bi-arrow-return-left" aria-hidden="true" />
                      <span>Registrar devolución</span>
                    </button>
                  )}
                {!esBaja &&
                  can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN)) &&
                  reg && (
                    <button
                      type="button"
                      onClick={() =>
                        editingBien ? setEditingBien(false) : handleOpenEdit()
                      }
                      className="rounded border border-primary px-3 py-1.5 text-xs font-medium text-primary"
                    >
                      {editingBien ? "Cancelar edición" : "Editar bien"}
                    </button>
                  )}
              </div>
            }
          >
            {reg && (
              <dl className="grid gap-3 text-xs md:grid-cols-3">
                <div>
                  <dt className="text-on-surface-variant">Código patrimonial</dt>
                  <dd className="font-medium">{reg.numeroPatrimonio || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">MT Equipo</dt>
                  <dd className="font-medium">{reg.mtEquipo || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Número de serie</dt>
                  <dd className="font-medium">{reg.numeroSerie || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">
                    Categoría / Subcategoría
                  </dt>
                  <dd className="font-medium">
                    {categoriaActual
                      ? [categoriaActual.padre?.nombre, categoriaActual.cat?.nombre]
                          .filter(Boolean)
                          .join(" → ")
                      : reg.categoriaBienId
                        ? `Categoría #${reg.categoriaBienId}`
                        : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Marca / Modelo</dt>
                  <dd className="font-medium">
                    {[marcaNombre, modeloNombre].filter(Boolean).join(" / ") ||
                      "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Ubicación actual</dt>
                  <dd className="font-medium">
                    {ubicacionActual
                      ? `${ubicacionActual.nombre}${ubicacionActual.tipo ? ` (${ubicacionActual.tipo})` : ""}`
                      : reg.ubicacionId
                        ? `Ubicación #${reg.ubicacionId}`
                        : "—"}
                  </dd>
                </div>
                {oficinaActual?.nombre && (
                  <div>
                    <dt className="text-on-surface-variant">Oficina actual</dt>
                    <dd className="font-medium">{oficinaActual.nombre}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-on-surface-variant">Fecha de alta</dt>
                  <dd className="font-medium">
                    {formatDateValue(
                      reg.createdAt ?? reg.fechaAlta ?? reg.fechaCreacion,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Orden de compra</dt>
                  <dd className="font-medium">
                    {reg.ordenCompra?.numero ||
                      (reg.ordenCompraId ? `#${reg.ordenCompraId}` : "—")}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Remito proveedor</dt>
                  <dd className="font-medium">{reg.remitoProveedor || "—"}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">
                    Responsable / Asignación vigente
                  </dt>
                  <dd className="font-medium">
                    {asignacionVigente ? (
                      asignacionVigente.to ? (
                        <Link
                          to={asignacionVigente.to}
                          className="text-primary hover:underline"
                        >
                          {asignacionVigente.tipo}: {asignacionVigente.label}
                        </Link>
                      ) : (
                        <span>
                          {asignacionVigente.tipo}: {asignacionVigente.label}
                        </span>
                      )
                    ) : (
                      "Sin asignación vigente"
                    )}
                  </dd>
                </div>
                {reg.observaciones && (
                  <div className="md:col-span-2">
                    <dt className="text-on-surface-variant">Observaciones</dt>
                    <dd className="font-medium">{reg.observaciones}</dd>
                  </div>
                )}
              </dl>
            )}

            {editingBien &&
              !esBaja &&
              can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN)) && (
              <form
                ref={editFormRef}
                tabIndex={-1}
                onSubmit={handleGuardarEdicion}
                className={`scroll-mt-20 grid gap-3 rounded border-t border-outline-variant pt-4 outline-none transition-shadow md:grid-cols-4 ${
                  isEditFormHighlighted ? "ring-2 ring-primary/50" : ""
                }`}
              >
                <div className="md:col-span-4">
                  <h4 className="text-xs font-semibold text-on-surface">
                    Editar datos del bien
                  </h4>
                </div>
                <input
                  placeholder="N.º patrimonio *"
                  value={editForm.numeroPatrimonio}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      numeroPatrimonio: e.target.value,
                    })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  required
                />
                <input
                  placeholder="MT Equipo"
                  value={editForm.mtEquipo}
                  onChange={(e) =>
                    setEditForm({ ...editForm, mtEquipo: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
                <input
                  placeholder="Descripción *"
                  value={editForm.descripcion}
                  onChange={(e) =>
                    setEditForm({ ...editForm, descripcion: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  required
                />
                <input
                  placeholder="Número de serie"
                  value={editForm.numeroSerie}
                  onChange={(e) =>
                    setEditForm({ ...editForm, numeroSerie: e.target.value })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
                <SearchableSelect
                  value={editForm.marcaId}
                  onChange={(newMarcaId) => {
                    let nextModeloId = editForm.modeloId;
                    if (nextModeloId && newMarcaId) {
                      const selMod = modeloMap.get(String(nextModeloId));
                      if (
                        selMod &&
                        Number(selMod.marcaId) !== Number(newMarcaId)
                      ) {
                        nextModeloId = "";
                      }
                    }
                    setEditForm({
                      ...editForm,
                      marcaId: newMarcaId,
                      modeloId: nextModeloId,
                    });
                  }}
                  options={marcasOptions}
                  placeholder="Marca (opcional)"
                  emptyMessage="Sin marcas coincidentes"
                />
                <SearchableSelect
                  value={editForm.modeloId}
                  onChange={(newModeloId) => {
                    let nextMarcaId = editForm.marcaId;
                    if (newModeloId && !nextMarcaId) {
                      const selMod = modeloMap.get(String(newModeloId));
                      if (selMod?.marcaId != null) {
                        nextMarcaId = String(selMod.marcaId);
                      }
                    }
                    setEditForm({
                      ...editForm,
                      marcaId: nextMarcaId,
                      modeloId: newModeloId,
                    });
                  }}
                  options={modelosOptions}
                  placeholder="Modelo (opcional)"
                  emptyMessage="Sin modelos coincidentes"
                />
                <SearchableSelect
                  value={editForm.categoriaGeneralId}
                  onChange={(val) =>
                    setEditForm({
                      ...editForm,
                      categoriaGeneralId: val,
                      categoriaBienId: "",
                    })
                  }
                  options={categoriasGeneralesOptions}
                  placeholder="Categoría General *"
                  emptyMessage="Sin categorías generales"
                  required
                />
                <SearchableSelect
                  value={editForm.categoriaBienId}
                  onChange={(val) =>
                    setEditForm({ ...editForm, categoriaBienId: val })
                  }
                  options={subcategoriasOptions}
                  placeholder={
                    editForm.categoriaGeneralId
                      ? "Subcategoría / Tipo de Bien *"
                      : "Primero elegí Categoría General"
                  }
                  emptyMessage="Sin subcategorías en esta categoría"
                  disabled={!editForm.categoriaGeneralId}
                  required
                />
                <SearchableSelect
                  value={editForm.ubicacionId}
                  onChange={(val) =>
                    setEditForm({ ...editForm, ubicacionId: val })
                  }
                  options={ubicacionesOptions}
                  placeholder="Ubicación actual *"
                  emptyMessage="Sin ubicaciones coincidentes"
                  required
                />
                <SearchableSelect
                  value={editForm.ordenCompraId}
                  onChange={(val) =>
                    setEditForm({ ...editForm, ordenCompraId: val })
                  }
                  options={ordenesCompraOptions}
                  placeholder="Orden de compra (opcional)"
                  emptyMessage="Sin órdenes de compra coincidentes"
                />
                <input
                  placeholder="Remito proveedor (opcional)"
                  maxLength={80}
                  value={editForm.remitoProveedor}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      remitoProveedor: e.target.value,
                    })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                />
                <KeyValueEditor
                  label="Atributos específicos (opcional)"
                  value={editForm.atributosEspecificos}
                  onChange={(val) =>
                    setEditForm({ ...editForm, atributosEspecificos: val })
                  }
                  keyPlaceholder="Ej: Procesador, RAM, Disco"
                  valuePlaceholder="Ej: Intel i7, 16GB, 512GB SSD"
                  notesPlaceholder="Notas o descripción libre del bien (opcional)"
                  className="md:col-span-4"
                />
                <div className="flex gap-2 md:col-span-4">
                  <button
                    type="submit"
                    disabled={bien.mutating || bien.loading}
                    className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                  >
                    Guardar cambios
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBien(false)}
                    className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {transicionesPermitidas.length > 0 &&
              (can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN)) ||
                can(permiso(ACCIONES.BORRAR, RECURSOS.BIEN))) && (
                <div className="grid gap-3 border-t border-outline-variant pt-3 md:grid-cols-2">
                  {can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN)) &&
                    (puedePasarAReparacion || puedeVolverADisponible) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {puedePasarAReparacion && (
                          <button
                            type="button"
                            disabled={bien.mutating}
                            onClick={() => handleCambiarEstado("EN_REPARACION")}
                            className="h-9 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                          >
                            Pasar a En reparación
                          </button>
                        )}
                        {puedeVolverADisponible && (
                          <button
                            type="button"
                            disabled={bien.mutating}
                            onClick={() => handleCambiarEstado("DISPONIBLE")}
                            className="h-9 rounded border border-primary px-3 py-1.5 text-xs font-semibold text-primary disabled:opacity-50"
                          >
                            Marcar como Disponible
                          </button>
                        )}
                      </div>
                    )}

                  {can(permiso(ACCIONES.BORRAR, RECURSOS.BIEN)) && (
                    <form onSubmit={handleDarDeBaja} className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-error">
                        <i
                          className="bi bi-exclamation-triangle-fill shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Acción definitiva e irreversible: el bien pasará a
                          estado BAJA (solo lectura).
                        </span>
                      </p>
                      <div className="flex gap-2">
                        <input
                          placeholder="Motivo de baja definitiva"
                          value={motivoBaja}
                          onChange={(e) => setMotivoBaja(e.target.value)}
                          className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                        />
                        <button
                          type="submit"
                          title="Acción definitiva e irreversible: el bien pasará permanentemente a estado BAJA (solo lectura)"
                          className="rounded border border-error px-3 py-1.5 text-xs font-semibold text-error hover:bg-error-container"
                        >
                          Dar de baja
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
          </SectionCard>

          <SectionCard title="Atributos específicos">
            {atributosObj ? (
              <dl className="grid gap-2 text-xs sm:grid-cols-2 md:grid-cols-3">
                {Object.entries(atributosObj).map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded border border-outline-variant/70 bg-surface-container/30 px-3 py-2"
                  >
                    <dt className="text-[11px] text-on-surface-variant">
                      {formatKeyLabel(k)}
                    </dt>
                    <dd className="mt-0.5 font-medium text-on-surface">
                      {formatReadableValue(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Sin atributos específicos registrados.
              </p>
            )}
          </SectionCard>

          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard title="Estructura y relaciones">
              {(() => {
                const resolveIdEntry = (key, val) => {
                  const strVal = String(val);
                  if (key === "marcaId") {
                    const m = marcaMap.get(strVal);
                    return m?.nombre ? ["marca", m.nombre] : null;
                  }
                  if (key === "modeloId") {
                    const m = modeloMap.get(strVal);
                    return m?.nombre ? ["modelo", m.nombre] : null;
                  }
                  if (key === "categoriaBienId") {
                    const c = categoriaMap.get(strVal);
                    return c?.nombre ? ["categoriaBien", c.nombre] : null;
                  }
                  if (key === "ubicacionId") {
                    const u = ubicacionMap.get(strVal);
                    return u?.nombre ? ["ubicacion", u.nombre] : null;
                  }
                  if (key === "empleadoId") {
                    const e = empleadoMap.get(strVal);
                    const name = e
                      ? [e.apellido, e.nombre].filter(Boolean).join(", ") ||
                        e.nombreCompleto
                      : null;
                    return name ? ["empleado", name] : null;
                  }
                  if (key === "oficinaId") {
                    const o = oficinaMap.get(strVal);
                    return o?.nombre ? ["oficina", o.nombre] : null;
                  }
                  if (key === "direccionId") {
                    const d = direccionMap.get(strVal);
                    return d?.nombre ? ["direccion", d.nombre] : null;
                  }
                  return null;
                };

                const estObj = [];
                if (
                  estructuraData &&
                  typeof estructuraData === "object" &&
                  !Array.isArray(estructuraData)
                ) {
                  const seenKeys = new Set();
                  for (const [k, v] of Object.entries(estructuraData)) {
                    if (v === null || v === undefined || v === "") continue;
                    if (isIgnoredRelationalKey(k)) {
                      const resolved = resolveIdEntry(k, v);
                      if (
                        resolved &&
                        !estructuraData[resolved[0]] &&
                        !seenKeys.has(resolved[0])
                      ) {
                        seenKeys.add(resolved[0]);
                        estObj.push(resolved);
                      }
                      continue;
                    }
                    if (!seenKeys.has(k)) {
                      seenKeys.add(k);
                      estObj.push([k, v]);
                    }
                  }
                }

                if (
                  estObj.length === 0 &&
                  componentesPadre.data.length === 0 &&
                  componentesHijo.data.length === 0
                ) {
                  return (
                    <p className="text-xs text-on-surface-variant">
                      Este bien no posee relaciones estructurales registradas.
                    </p>
                  );
                }

                return (
                  <div className="space-y-3 text-xs">
                    {estObj.length > 0 && (
                      <dl className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
                        {estObj.map(([k, v]) => (
                          <div
                            key={k}
                            className="flex items-start justify-between gap-4 px-3.5 py-2"
                          >
                            <dt className="text-on-surface-variant">
                              {formatKeyLabel(k)}
                            </dt>
                            <dd className="text-right font-semibold text-on-surface">
                              {Array.isArray(v)
                                ? v.length === 0
                                  ? "Ninguno"
                                  : `${v.length} registro${v.length === 1 ? "" : "s"}`
                                : formatReadableValue(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {componentesPadre.data.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-on-surface-variant">
                          Componentes instalados ({componentesPadre.data.length})
                        </p>
                        <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
                          {componentesPadre.data.map((comp) => {
                            const compId = comp.bienComponenteId;
                            const compBien =
                              comp.bienComponente ||
                              bienMap.get(String(compId ?? ""));
                            const compLabel =
                              comp.descripcion ||
                              [
                                compBien?.numeroPatrimonio,
                                compBien?.descripcion || compBien?.nombre,
                              ]
                                .filter(Boolean)
                                .join(" — ") ||
                              "Componente";
                            return (
                              <li
                                key={getEntityId(comp)}
                                className="flex items-center justify-between gap-3 px-3.5 py-2"
                              >
                                <span className="text-on-surface">
                                  {compLabel}
                                </span>
                                {compId && (
                                  <Link
                                    to={`/inventario/bienes/${compId}`}
                                    className="shrink-0 font-medium text-primary hover:underline"
                                  >
                                    Ver bien →
                                  </Link>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {componentesHijo.data.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-on-surface-variant">
                          Instalado dentro de ({componentesHijo.data.length})
                        </p>
                        <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
                          {componentesHijo.data.map((comp) => {
                            const padreId = comp.bienPadreId;
                            const padreBien =
                              comp.bienPadre ||
                              bienMap.get(String(padreId ?? ""));
                            const padreLabel =
                              [
                                padreBien?.numeroPatrimonio,
                                padreBien?.descripcion || padreBien?.nombre,
                              ]
                                .filter(Boolean)
                                .join(" — ") || "Bien padre";
                            return (
                              <li
                                key={getEntityId(comp)}
                                className="flex items-center justify-between gap-3 px-3.5 py-2"
                              >
                                <span className="text-on-surface">
                                  {padreLabel}
                                </span>
                                {padreId && (
                                  <Link
                                    to={`/inventario/bienes/${padreId}`}
                                    className="shrink-0 font-medium text-primary hover:underline"
                                  >
                                    Ver bien →
                                  </Link>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })()}
            </SectionCard>

            <SectionCard title="Dependencias registradas">
              {(() => {
                if (
                  dependenciasData === null ||
                  dependenciasData === undefined
                ) {
                  return (
                    <p className="text-xs text-on-surface-variant">
                      No se registran dependencias asociadas a este bien.
                    </p>
                  );
                }

                if (typeof dependenciasData === "number") {
                  return (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between rounded border border-outline-variant bg-surface px-3.5 py-2">
                        <span className="text-on-surface-variant">
                          Registros vinculados
                        </span>
                        <span className="font-semibold tabular-nums text-on-surface">
                          {dependenciasData === 0
                            ? "Ninguno"
                            : `${dependenciasData} registro${dependenciasData === 1 ? "" : "s"}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <Link
                          to="/trazabilidad/movimientos"
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Ver movimientos →
                        </Link>
                        <Link
                          to="/inventario/operaciones"
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Ver operaciones →
                        </Link>
                      </div>
                    </div>
                  );
                }

                const entries =
                  typeof dependenciasData === "object" &&
                  !Array.isArray(dependenciasData)
                    ? Object.entries(dependenciasData).filter(
                        ([k, v]) =>
                          !isIgnoredRelationalKey(k) &&
                          v !== null &&
                          v !== undefined &&
                          v !== "",
                      )
                    : [];

                if (entries.length === 0) {
                  return (
                    <p className="text-xs text-on-surface-variant">
                      No se registran dependencias asociadas a este bien.
                    </p>
                  );
                }

                return (
                  <dl className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface text-xs">
                    {entries.map(([k, v]) => {
                      const linkInfo = BIEN_DEP_LINKS[k];
                      const countVal = Array.isArray(v)
                        ? v.length
                        : typeof v === "number"
                          ? v
                          : typeof v === "object"
                            ? (v.count ?? v.total ?? v.cantidad)
                            : null;
                      return (
                        <div key={k} className="px-3.5 py-2">
                          <div className="flex items-center justify-between gap-4">
                            <dt className="text-on-surface-variant">
                              {formatKeyLabel(k)}
                            </dt>
                            <dd className="font-semibold tabular-nums text-on-surface">
                              {Array.isArray(v)
                                ? v.length === 0
                                  ? "Ninguno"
                                  : `${v.length} registro${v.length === 1 ? "" : "s"}`
                                : formatReadableValue(v)}
                            </dd>
                          </div>
                          {linkInfo && (countVal === null || Number(countVal) > 0) && (
                            <div className="mt-1">
                              <Link
                                to={linkInfo.to}
                                className="text-[11px] font-medium text-primary hover:underline"
                              >
                                {linkInfo.label} →
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </dl>
                );
              })()}
            </SectionCard>
          </div>
        </div>
      )}

      {activeTab === "asignaciones" && (
        <SectionCard
          title="Asignaciones de tenencia"
          subtitle="Exclusividad mutua estricta (XOR): cada asignación se dirige a un Empleado, una Oficina o una Dirección, con emisión automática de comprobante."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {reg &&
                estadoActual === "DISPONIBLE" &&
                !asignacionActivaRecord &&
                can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)) && (
                  <button
                    type="button"
                    onClick={() => setEntregaModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    <i className="bi bi-plus-lg" aria-hidden="true" />
                    <span>Entregar bien</span>
                  </button>
                )}
              {asignacionActivaRecord && (
                <button
                  type="button"
                  onClick={() =>
                    setPdfModalTarget({
                      asignacion: asignacionActivaRecord,
                      bien: reg,
                      tipoOperacion: "ASIGNACION",
                      tituloModal: "Comprobante de entrega vigente",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-primary px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary-container"
                >
                  <i className="bi bi-printer" aria-hidden="true" />
                  <span>Imprimir entrega actual</span>
                </button>
              )}
              {asignacionActivaRecord &&
                can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)) && (
                  <button
                    type="button"
                    onClick={() => setDevolucionTarget(asignacionActivaRecord)}
                    className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
                  >
                    <i className="bi bi-arrow-return-left" aria-hidden="true" />
                    <span>Registrar devolución</span>
                  </button>
                )}
            </div>
          }
        >
          <DataTable
            columns={[
              {
                key: "destinatario",
                label: "Destinatario exclusivo",
                render: (r) => {
                  if (r.empleadoId || r.empleado) {
                    return renderEmpleadoLink(r.empleadoId, r.empleado);
                  }
                  if (r.oficinaId || r.oficina) {
                    const ofi =
                      r.oficina || oficinaMap.get(String(r.oficinaId));
                    return ofi?.nombre || `Oficina #${r.oficinaId}`;
                  }
                  if (r.direccionId || r.direccion) {
                    const dir =
                      r.direccion || direccionMap.get(String(r.direccionId));
                    return dir?.nombre || `Dirección #${r.direccionId}`;
                  }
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
              {
                key: "observaciones",
                label: "Observaciones",
                render: (r) => r.observaciones || "—",
              },
            ]}
            rows={asignaciones.data}
            loading={asignaciones.loading}
            actionsWidthClass="w-72"
            renderActions={(r) => (
              <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() =>
                    setPdfModalTarget({
                      asignacion: r,
                      bien: reg,
                      tipoOperacion: "ASIGNACION",
                      tituloModal: "Comprobante de entrega patrimonial",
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
                        asignacion: r,
                        bien: reg,
                        tipoOperacion: "DEVOLUCION",
                        tituloModal: "Comprobante de devolución patrimonial",
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:bg-surface-container"
                  >
                    <i className="bi bi-file-earmark-pdf" aria-hidden="true" />
                    <span>PDF Devolución</span>
                  </button>
                ) : (
                  can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)) && (
                    <button
                      type="button"
                      onClick={() => setDevolucionTarget(r)}
                      className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
                    >
                      <i className="bi bi-arrow-return-left" aria-hidden="true" />
                      <span>Devolver</span>
                    </button>
                  )
                )}
              </div>
            )}
          />
        </SectionCard>
      )}

      {activeTab === "autorizaciones" && (
        <SectionCard
          title="Autorizaciones operativas de uso"
          subtitle="Permite que empleados utilicen el bien sin alterar quién detenta la asignación patrimonial"
        >
          {!esBaja &&
            can(permiso(ACCIONES.CREAR, RECURSOS.AUTORIZACION_USO)) && (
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
            <SearchableSelect
              value={autForm.empleadoId}
              onChange={(val) =>
                setAutForm({ ...autForm, empleadoId: val })
              }
              options={empleadosOptions}
              placeholder="Empleado autorizado *"
              emptyMessage="Sin empleados coincidentes"
              required
            />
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
              {
                key: "empleado",
                label: "Empleado",
                render: (r) => renderEmpleadoLink(r.empleadoId, r.empleado),
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={autorizacionesBien}
            loading={autorizaciones.loading}
            renderActions={(r) => {
              const aId = getEntityId(r);
              const estaActiva = r.activo !== false && r.activa !== false && r.vigente !== false;
              return can(permiso(ACCIONES.EDITAR, RECURSOS.AUTORIZACION_USO)) ? (
                <>
                  {estaActiva ? (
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
                  ) : !esBaja ? (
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
                  ) : null}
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
            {!esBaja &&
              can(permiso(ACCIONES.CREAR, RECURSOS.COMPONENTE_BIEN)) && (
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
                {
                  key: "bienComponente",
                  label: "Bien componente",
                  render: (r) =>
                    renderBienLink(r.bienComponenteId, r.bienComponente),
                },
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
              loading={componentesPadre.loading}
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
                {
                  key: "bienPadre",
                  label: "Instalado en bien padre",
                  render: (r) => renderBienLink(r.bienPadreId, r.bienPadre),
                },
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
              loading={componentesHijo.loading}
            />
          </SectionCard>
        </div>
      )}

      {activeTab === "reparaciones" && (
        <SectionCard
          title="Órdenes de reparación del bien"
          subtitle="Ciclo técnico: PENDIENTE -> EN_CURSO (iniciar) -> FINALIZADA o CANCELADA"
        >
          {!esBaja &&
            can(permiso(ACCIONES.CREAR, RECURSOS.REPARACION_BIEN)) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                reparaciones
                .create({
                  bienId: Number(id) || id,
                  motivo: repForm.motivo.trim(),
                  proveedorId: Number(repForm.proveedorId) || null,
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
                  setRepForm({
                    motivo: "",
                    proveedorId: "",
                    proveedor: "",
                    tecnicoId: "",
                  });
                  return reparaciones.fetchPorBien(id);
                })
                .catch(() => {});
            }}
            className="grid gap-2 md:grid-cols-5"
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
            <SearchableSelect
              value={repForm.proveedorId}
              onChange={(val) =>
                setRepForm({ ...repForm, proveedorId: val })
              }
              options={proveedoresOptions}
              placeholder="Proveedor registrado (opcional)"
              emptyMessage="Sin proveedores coincidentes"
            />
            <input
              placeholder="Taller / proveedor externo (opcional)"
              value={repForm.proveedor}
              onChange={(e) =>
                setRepForm({ ...repForm, proveedor: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <SearchableSelect
              value={repForm.tecnicoId}
              onChange={(val) =>
                setRepForm({ ...repForm, tecnicoId: val })
              }
              options={empleadosOptions}
              placeholder="Técnico interno (opcional)"
              emptyMessage="Sin empleados coincidentes"
            />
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
              {
                key: "motivo",
                label: "Motivo",
                render: (r) => r.motivo || r.descripcion || "—",
              },
              { key: "estado", label: "Estado", render: (r) => r.estado || "PENDIENTE" },
              {
                key: "proveedor",
                label: "Proveedor / Taller",
                render: (r) =>
                  r.proveedorRegistrado?.razonSocial || r.proveedor || "—",
              },
              {
                key: "tecnico",
                label: "Técnico",
                render: (r) => renderEmpleadoLink(r.tecnicoId, r.tecnico),
              },
            ]}
            rows={reparaciones.data}
            loading={reparaciones.loading}
            renderActions={(r) => {
              const rId = getEntityId(r);
              return (
                <>
                  {!esBaja && r.estado === "PENDIENTE" && (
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
                  {!esBaja &&
                    (r.estado === "PENDIENTE" || r.estado === "EN_CURSO") && (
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
                            await Promise.allSettled([
                              fetchOne(id, { force: true }),
                              movimientos.fetchPorBien(id),
                            ]);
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
                            await Promise.allSettled([
                              fetchOne(id, { force: true }),
                              movimientos.fetchPorBien(id),
                            ]);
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
          {!esBaja &&
            can(permiso(ACCIONES.CREAR, RECURSOS.LINEA_MOVIL_BIEN)) && (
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
            loading={lineasMoviles.loading}
            renderActions={(r) => {
              const lId = getEntityId(r);
              const lineaActiva =
                typeof r.activa === "boolean" ? r.activa : Boolean(r.activo);
              if (esBaja) return null;
              return (
                <>
                  {!lineaActiva && (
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
                  )}
                  {lineaActiva && (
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
                  )}
                </>
              );
            }}
          />
        </SectionCard>
      )}

      {activeTab === "insumos" && (
        <BienInsumosCompatiblesSection
          modeloId={reg?.modeloId}
          modeloLabel={
            [marcaNombre, modeloNombre].filter(Boolean).join(" ") ||
            (reg?.modeloId ? `Modelo #${reg.modeloId}` : "")
          }
          insumosCompatibles={insumosCompatibles}
          loading={insumosLoading}
          error={insumosError}
          readOnly={esBaja}
          onUpdated={() => insumosQuery.refetch()}
        />
      )}

      {activeTab === "movimientos" && (
        <SectionCard
          title="Historial cronológico de movimientos del bien"
          subtitle="Registro estrictamente inmutable (solo lectura)"
        >
          <DataTable
            columns={[
              {
                key: "fecha",
                label: "Fecha",
                render: (r) => {
                  const val = r.fecha ?? r.createdAt;
                  if (!val) return "—";
                  const d = new Date(val);
                  if (Number.isNaN(d.getTime())) return formatDateValue(val);
                  return d.toLocaleString("es-AR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                },
              },
              {
                key: "tipoMovimiento",
                label: "Operación",
                render: (r) => {
                  const tipo =
                    r.tipoMovimiento ?? r.tipo_movimiento ?? r.tipoOperacion;
                  if (!tipo) return "—";
                  const label =
                    TIPOS_OPERACION_PATRIMONIAL_LABELS[tipo] ?? tipo;
                  const badgeClass =
                    TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES[tipo] ??
                    "border border-outline bg-surface-container text-on-surface-variant";
                  return (
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                    >
                      {label}
                    </span>
                  );
                },
              },
              {
                key: "empleadoId",
                label: "Responsable",
                render: (r) => {
                  const empId =
                    r.empleadoId ?? r.empleado_id ?? getEntityId(r.empleado);
                  if (!empId && !r.empleado) return "—";
                  const empObj = r.empleado || empleadoMap.get(String(empId));
                  const label = empObj
                    ? [empObj.apellido, empObj.nombre]
                        .filter(Boolean)
                        .join(", ") ||
                      empObj.nombreCompleto ||
                      `Empleado #${empId}`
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
                key: "ubicacion",
                label: "Ubicación (Origen → Destino)",
                render: (r) => {
                  const antId =
                    r.ubicacionAnteriorId ??
                    r.ubicacion_anterior_id ??
                    getEntityId(r.ubicacionAnterior);
                  const nueId =
                    r.ubicacionNuevaId ??
                    r.ubicacion_nueva_id ??
                    getEntityId(r.ubicacionNueva);
                  const antObj =
                    r.ubicacionAnterior ||
                    (antId ? ubicacionMap.get(String(antId)) : null);
                  const nueObj =
                    r.ubicacionNueva ||
                    (nueId ? ubicacionMap.get(String(nueId)) : null);
                  const antName =
                    antObj?.nombre || (antId ? `Ubicación #${antId}` : null);
                  const nueName =
                    nueObj?.nombre || (nueId ? `Ubicación #${nueId}` : null);
                  if (antName && nueName) return `${antName} → ${nueName}`;
                  if (nueName) return nueName;
                  if (antName) return `${antName} → —`;
                  return "—";
                },
              },
              {
                key: "remitoId",
                label: "Remito",
                render: (r) => {
                  const remitoId =
                    r.remitoId ?? r.remito_id ?? getEntityId(r.remito);
                  if (!remitoId) return "—";
                  const label =
                    r.remito?.numero ||
                    r.remito?.codigo ||
                    `Remito #${remitoId}`;
                  return (
                    <Link
                      to={`/trazabilidad/remitos/${remitoId}`}
                      className="text-primary underline"
                    >
                      {label}
                    </Link>
                  );
                },
              },
              {
                key: "descripcion",
                label: "Descripción",
                render: (r) => r.descripcion || "—",
              },
            ]}
            rows={movimientos.data}
            loading={movimientos.loading}
            renderActions={(r) => {
              const remitoId =
                r.remitoId ?? r.remito_id ?? getEntityId(r.remito);
              const tipo =
                r.tipoMovimiento ?? r.tipo_movimiento ?? r.tipoOperacion;
              const admitePdf =
                Boolean(remitoId) ||
                ["ASIGNACION", "DEVOLUCION", "TRASLADO"].includes(tipo);
              if (!admitePdf) return null;
              return (
                <button
                  type="button"
                  onClick={() =>
                    setPdfModalTarget({
                      remitoId: remitoId || null,
                      movimiento: r,
                      bien: reg,
                      tipoOperacion: tipo || "",
                      tituloModal: "Comprobante del movimiento patrimonial",
                    })
                  }
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                >
                  <i className="bi bi-printer" aria-hidden="true" />
                  <span>Imprimir / PDF</span>
                </button>
              );
            }}
          />
        </SectionCard>
      )}

      <ModalEntregaPatrimonial
        open={entregaModalOpen}
        onClose={() => setEntregaModalOpen(false)}
        bienPreseleccionado={reg}
        onSuccess={() => {
          refreshBienCustodia();
        }}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionTarget)}
        onClose={() => setDevolucionTarget(null)}
        asignacion={devolucionTarget}
        bien={reg}
        onSuccess={() => {
          refreshBienCustodia();
        }}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalTarget)}
        onClose={() => setPdfModalTarget(null)}
        remitoId={pdfModalTarget?.remitoId}
        asignacion={pdfModalTarget?.asignacion}
        movimiento={pdfModalTarget?.movimiento}
        bien={pdfModalTarget?.bien ?? reg}
        tipoOperacion={pdfModalTarget?.tipoOperacion}
        tituloModal={pdfModalTarget?.tituloModal}
        catalogos={{
          empleados: empleadoMap,
          oficinas: oficinaMap,
          direcciones: direccionMap,
          ubicaciones: ubicacionMap,
          categorias: categoriaMap,
          marcas: marcaMap,
          modelos: modeloMap,
          asignaciones: asignaciones.data,
        }}
      />
    </div>
  );
}
