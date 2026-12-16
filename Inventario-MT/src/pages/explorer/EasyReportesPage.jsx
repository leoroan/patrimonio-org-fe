// Centro de Reportes en Modo Fácil: filtros limpios y generación directa de PDF institucionales.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { env } from "@/lib/env";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import {
  asignacionService,
  bienService,
  categoriaBienService,
  depositoService,
  direccionService,
  edificioService,
  empleadoService,
  insumoService,
  marcaService,
  modeloService,
  oficinaService,
  proveedorService,
  reparacionBienService,
  stockInsumoService,
  ubicacionService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import {
  downloadActaPdf,
  openActaPdf,
} from "@/features/comprobantes/pdf/pdfClient";
import {
  ESTADO_STOCK_LABELS,
  buildReporteBienesFilename,
  buildReporteBienesModel,
  buildReporteInsumosFilename,
  buildReporteInsumosModel,
  createReporteBienesPdfDocDefinition,
  createReporteInsumosPdfDocDefinition,
} from "@/features/reportes";
import {
  NATURALEZAS_BIEN,
  NATURALEZAS_INSUMO,
  splitCategoriasByNaturaleza,
} from "@/components/base/categoriaFilterUtils";
import { ESTADO_BIEN_LABELS } from "@/components/Explorer/explorerUtils";
import { FetchingBadge } from "@/components/Explorer/ExplorerSkeletons";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import ErrorMessage from "@/components/ErrorMessage";
import { showError, showWarning } from "@/utils/alerts";

const CATALOG_STALE_TIME = 1000 * 60 * 20;
const DYNAMIC_STALE_TIME = 1000 * 60 * 2;

const ESTADO_BIEN_OPTIONS = Object.freeze([
  { value: "", label: "Todos" },
  { value: "DISPONIBLE", label: ESTADO_BIEN_LABELS.DISPONIBLE },
  { value: "ASIGNADO", label: ESTADO_BIEN_LABELS.ASIGNADO },
  { value: "EN_REPARACION", label: ESTADO_BIEN_LABELS.EN_REPARACION },
  { value: "BAJA", label: ESTADO_BIEN_LABELS.BAJA },
]);

const ESTADO_STOCK_OPTIONS = Object.freeze([
  { value: "", label: "Todos" },
  { value: "CON_STOCK", label: ESTADO_STOCK_LABELS.CON_STOCK },
  { value: "BAJO_MINIMO", label: ESTADO_STOCK_LABELS.BAJO_MINIMO },
  { value: "SIN_STOCK", label: ESTADO_STOCK_LABELS.SIN_STOCK },
]);

const INITIAL_BIENES_FILTERS = Object.freeze({
  categoriaId: "",
  subcategoriaId: "",
  estado: "",
  edificioId: "",
  direccionId: "",
});

const INITIAL_INSUMOS_FILTERS = Object.freeze({
  categoriaId: "",
  subcategoriaId: "",
  estadoStock: "",
  edificioId: "",
});

function sortByNombre(list) {
  return [...list].sort((a, b) =>
    String(a?.nombre ?? "").localeCompare(String(b?.nombre ?? ""), "es", {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

function formatEmittedBy(user) {
  if (!user || typeof user !== "object") return "Usuario del sistema";
  const apellido = String(user.apellido ?? "").trim();
  const nombre = String(user.nombre ?? "").trim();
  if (apellido && nombre) return `${apellido}, ${nombre}`;
  return (
    String(
      user.nombreCompleto ||
        nombre ||
        apellido ||
        user.username ||
        user.email ||
        "",
    ).trim() || "Usuario del sistema"
  );
}

function useReportesData(can, tipo) {
  const isBienes = tipo === "BIENES";
  const isInsumos = tipo === "INSUMOS";

  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canVerReparacion = can(permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN));
  const canVerInsumo = can(permiso(ACCIONES.VER, RECURSOS.INSUMO));
  const canVerStockInsumo = can(permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO));

  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));
  const canVerMarca = can(permiso(ACCIONES.VER, RECURSOS.MARCA));
  const canVerModelo = can(permiso(ACCIONES.VER, RECURSOS.MODELO));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const canVerEdificio = can(permiso(ACCIONES.VER, RECURSOS.EDIFICIO));
  const canVerDeposito = can(permiso(ACCIONES.VER, RECURSOS.DEPOSITO));
  const canVerProveedor = can(permiso(ACCIONES.VER, RECURSOS.PROVEEDOR));

  // Consultas dinámicas: Bienes (lazy según tipo activo)
  const bienesEnabled = isBienes && canVerBien;
  const bienesQuery = useQuery({
    queryKey: queryKeys.list("bien", { noPagination: true }),
    queryFn: ({ signal }) =>
      bienService.getAll({ noPagination: true }, { signal }),
    enabled: bienesEnabled,
    staleTime: DYNAMIC_STALE_TIME,
  });

  const asignacionesEnabled = isBienes && canVerAsignacion;
  const asignacionesQuery = useQuery({
    queryKey: [
      ...queryKeys.all("asignacion"),
      "vigentes",
      { noPagination: true },
    ],
    queryFn: ({ signal }) =>
      asignacionService.getVigentes({ noPagination: true }, { signal }),
    enabled: asignacionesEnabled,
    staleTime: DYNAMIC_STALE_TIME,
  });

  const reparacionesEnabled = isBienes && canVerReparacion;
  const reparacionesQuery = useQuery({
    queryKey: [
      ...queryKeys.all("reparacionbien"),
      "abiertas",
      { noPagination: true },
    ],
    queryFn: ({ signal }) =>
      reparacionBienService.getAbiertas({ noPagination: true }, { signal }),
    enabled: reparacionesEnabled,
    staleTime: DYNAMIC_STALE_TIME,
  });

  // Consultas dinámicas: Insumos (lazy según tipo activo)
  const insumosEnabled = isInsumos && canVerInsumo;
  const insumosQuery = useQuery({
    queryKey: queryKeys.list("insumo", { noPagination: true }),
    queryFn: ({ signal }) =>
      insumoService.getAll({ noPagination: true }, { signal }),
    enabled: insumosEnabled,
    staleTime: DYNAMIC_STALE_TIME,
  });

  const stockInsumosEnabled = isInsumos && canVerStockInsumo;
  const stockInsumosQuery = useQuery({
    queryKey: queryKeys.list("stockinsumo", { noPagination: true }),
    queryFn: ({ signal }) =>
      stockInsumoService.getAll({ noPagination: true }, { signal }),
    enabled: stockInsumosEnabled,
    staleTime: DYNAMIC_STALE_TIME,
  });

  // Catálogos de referencia (cache largo de 20 min)
  const categoriasQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    enabled: canVerCategoria,
    staleTime: CATALOG_STALE_TIME,
  });

  const ubicacionesQuery = useQuery({
    queryKey: queryKeys.list("ubicacion", { noPagination: true }),
    queryFn: ({ signal }) =>
      ubicacionService.getAll({ noPagination: true }, { signal }),
    enabled: canVerUbicacion,
    staleTime: CATALOG_STALE_TIME,
  });

  const edificiosQuery = useQuery({
    queryKey: queryKeys.list("edificio", { noPagination: true }),
    queryFn: ({ signal }) =>
      edificioService.getAll({ noPagination: true }, { signal }),
    enabled: canVerEdificio,
    staleTime: CATALOG_STALE_TIME,
  });

  const depositosQuery = useQuery({
    queryKey: queryKeys.list("deposito", { noPagination: true }),
    queryFn: ({ signal }) =>
      depositoService.getAll({ noPagination: true }, { signal }),
    enabled: canVerDeposito,
    staleTime: CATALOG_STALE_TIME,
  });

  const oficinasQuery = useQuery({
    queryKey: queryKeys.list("oficina", { noPagination: true }),
    queryFn: ({ signal }) =>
      oficinaService.getAll({ noPagination: true }, { signal }),
    enabled: canVerOficina,
    staleTime: CATALOG_STALE_TIME,
  });

  // Catálogos exclusivos de Bienes (lazy)
  const marcasQuery = useQuery({
    queryKey: queryKeys.list("marca", { noPagination: true }),
    queryFn: ({ signal }) =>
      marcaService.getAll({ noPagination: true }, { signal }),
    enabled: isBienes && canVerMarca,
    staleTime: CATALOG_STALE_TIME,
  });

  const modelosQuery = useQuery({
    queryKey: queryKeys.list("modelo", { noPagination: true }),
    queryFn: ({ signal }) =>
      modeloService.getAll({ noPagination: true }, { signal }),
    enabled: isBienes && canVerModelo,
    staleTime: CATALOG_STALE_TIME,
  });

  const direccionesQuery = useQuery({
    queryKey: queryKeys.list("direccion", { noPagination: true }),
    queryFn: ({ signal }) =>
      direccionService.getAll({ noPagination: true }, { signal }),
    enabled: isBienes && canVerDireccion,
    staleTime: CATALOG_STALE_TIME,
  });

  const empleadosQuery = useQuery({
    queryKey: queryKeys.list("empleado", { noPagination: true }),
    queryFn: ({ signal }) =>
      empleadoService.getAll({ noPagination: true }, { signal }),
    enabled: isBienes && canVerEmpleado,
    staleTime: CATALOG_STALE_TIME,
  });

  const proveedoresQuery = useQuery({
    queryKey: queryKeys.list("proveedor", { noPagination: true }),
    queryFn: ({ signal }) =>
      proveedorService.getAll({ noPagination: true }, { signal }),
    enabled: isBienes && canVerProveedor,
    staleTime: CATALOG_STALE_TIME,
  });

  const activeDynamicEntries = isBienes
    ? [
        { query: bienesQuery, enabled: bienesEnabled },
        { query: asignacionesQuery, enabled: asignacionesEnabled },
        { query: reparacionesQuery, enabled: reparacionesEnabled },
      ]
    : [
        { query: insumosQuery, enabled: insumosEnabled },
        { query: stockInsumosQuery, enabled: stockInsumosEnabled },
      ];

  const isLoading = isBienes
    ? bienesQuery.isLoading ||
      categoriasQuery.isLoading ||
      asignacionesQuery.isLoading ||
      reparacionesQuery.isLoading
    : insumosQuery.isLoading ||
      stockInsumosQuery.isLoading ||
      categoriasQuery.isLoading;

  const isFetchingDynamic = activeDynamicEntries.some(
    ({ enabled, query }) => enabled && query.isFetching,
  );

  const error = isBienes
    ? bienesQuery.error || null
    : stockInsumosQuery.error || insumosQuery.error || null;

  async function refetchActiveDynamic() {
    await Promise.allSettled(
      activeDynamicEntries
        .filter(
          ({ enabled, query }) =>
            enabled && typeof query.refetch === "function",
        )
        .map(({ query }) => query.refetch()),
    );
  }

  return {
    bienes: useMemo(
      () => normalizeCollection(bienesQuery.data).items,
      [bienesQuery.data],
    ),
    asignacionesVigentes: useMemo(
      () => normalizeCollection(asignacionesQuery.data).items,
      [asignacionesQuery.data],
    ),
    reparacionesAbiertas: useMemo(
      () => normalizeCollection(reparacionesQuery.data).items,
      [reparacionesQuery.data],
    ),
    insumos: useMemo(
      () => normalizeCollection(insumosQuery.data).items,
      [insumosQuery.data],
    ),
    stockInsumos: useMemo(
      () => normalizeCollection(stockInsumosQuery.data).items,
      [stockInsumosQuery.data],
    ),
    categorias: useMemo(
      () => normalizeCollection(categoriasQuery.data).items,
      [categoriasQuery.data],
    ),
    marcas: useMemo(
      () => normalizeCollection(marcasQuery.data).items,
      [marcasQuery.data],
    ),
    modelos: useMemo(
      () => normalizeCollection(modelosQuery.data).items,
      [modelosQuery.data],
    ),
    direcciones: useMemo(
      () => sortByNombre(normalizeCollection(direccionesQuery.data).items),
      [direccionesQuery.data],
    ),
    oficinas: useMemo(
      () => normalizeCollection(oficinasQuery.data).items,
      [oficinasQuery.data],
    ),
    empleados: useMemo(
      () => normalizeCollection(empleadosQuery.data).items,
      [empleadosQuery.data],
    ),
    ubicaciones: useMemo(
      () => normalizeCollection(ubicacionesQuery.data).items,
      [ubicacionesQuery.data],
    ),
    edificios: useMemo(
      () => sortByNombre(normalizeCollection(edificiosQuery.data).items),
      [edificiosQuery.data],
    ),
    depositos: useMemo(
      () => normalizeCollection(depositosQuery.data).items,
      [depositosQuery.data],
    ),
    proveedores: useMemo(
      () => normalizeCollection(proveedoresQuery.data).items,
      [proveedoresQuery.data],
    ),
    isLoading,
    isFetchingDynamic,
    error,
    refetchActiveDynamic,
  };
}

export function Component() {
  const { user, can } = useAuth();

  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerInsumo = can(permiso(ACCIONES.VER, RECURSOS.INSUMO));
  const canVerStockInsumo = can(permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO));
  const canAccessInsumos = canVerInsumo || canVerStockInsumo;

  const tipoOptions = useMemo(() => {
    const opts = [];
    if (canVerBien) {
      opts.push({ value: "BIENES", label: "Bienes patrimoniales" });
    }
    if (canAccessInsumos) {
      opts.push({ value: "INSUMOS", label: "Insumos" });
    }
    return opts;
  }, [canVerBien, canAccessInsumos]);

  const [selectedTipo, setSelectedTipo] = useState(() =>
    canVerBien ? "BIENES" : "INSUMOS",
  );
  const tipo = tipoOptions.some((opt) => opt.value === selectedTipo)
    ? selectedTipo
    : (tipoOptions[0]?.value ?? "BIENES");

  const [bienesFilters, setBienesFilters] = useState(INITIAL_BIENES_FILTERS);
  const [insumosFilters, setInsumosFilters] = useState(INITIAL_INSUMOS_FILTERS);
  const [pdfAction, setPdfAction] = useState(null); // null | "preview" | "download"

  const isBienes = tipo === "BIENES";
  const activeFilters = isBienes ? bienesFilters : insumosFilters;

  const data = useReportesData(can, tipo);

  const { categoriasGenerales, subcategorias } = useMemo(
    () =>
      splitCategoriasByNaturaleza(
        data.categorias,
        isBienes ? NATURALEZAS_BIEN : NATURALEZAS_INSUMO,
        activeFilters.categoriaId,
      ),
    [data.categorias, isBienes, activeFilters.categoriaId],
  );

  const bienesModel = useMemo(() => {
    if (!isBienes) return null;
    return buildReporteBienesModel({
      bienes: data.bienes,
      categorias: data.categorias,
      asignacionesVigentes: data.asignacionesVigentes,
      reparacionesAbiertas: data.reparacionesAbiertas,
      marcas: data.marcas,
      modelos: data.modelos,
      direcciones: data.direcciones,
      oficinas: data.oficinas,
      empleados: data.empleados,
      ubicaciones: data.ubicaciones,
      edificios: data.edificios,
      depositos: data.depositos,
      proveedores: data.proveedores,
      filters: bienesFilters,
    });
  }, [
    isBienes,
    data.bienes,
    data.categorias,
    data.asignacionesVigentes,
    data.reparacionesAbiertas,
    data.marcas,
    data.modelos,
    data.direcciones,
    data.oficinas,
    data.empleados,
    data.ubicaciones,
    data.edificios,
    data.depositos,
    data.proveedores,
    bienesFilters,
  ]);

  const insumosModel = useMemo(() => {
    if (isBienes) return null;
    return buildReporteInsumosModel({
      stockInsumos: data.stockInsumos,
      insumos: data.insumos,
      categorias: data.categorias,
      ubicaciones: data.ubicaciones,
      edificios: data.edificios,
      depositos: data.depositos,
      oficinas: data.oficinas,
      filters: insumosFilters,
    });
  }, [
    isBienes,
    data.stockInsumos,
    data.insumos,
    data.categorias,
    data.ubicaciones,
    data.edificios,
    data.depositos,
    data.oficinas,
    insumosFilters,
  ]);

  const activeModel = isBienes ? bienesModel : insumosModel;
  const totalRows = activeModel?.rows?.length ?? 0;

  const hasActiveFilters = isBienes
    ? Boolean(
        bienesFilters.categoriaId ||
          bienesFilters.subcategoriaId ||
          bienesFilters.estado ||
          bienesFilters.edificioId ||
          bienesFilters.direccionId,
      )
    : Boolean(
        insumosFilters.categoriaId ||
          insumosFilters.subcategoriaId ||
          insumosFilters.estadoStock ||
          insumosFilters.edificioId,
      );

  const canGeneratePdf = !data.isLoading && totalRows > 0 && pdfAction === null;

  function handleTipoChange(nextTipo) {
    setSelectedTipo(nextTipo);
  }

  function handleCategoriaChange(value) {
    if (isBienes) {
      setBienesFilters((prev) => ({
        ...prev,
        categoriaId: value,
        subcategoriaId: "",
      }));
    } else {
      setInsumosFilters((prev) => ({
        ...prev,
        categoriaId: value,
        subcategoriaId: "",
      }));
    }
  }

  function handleSubcategoriaChange(value) {
    if (isBienes) {
      setBienesFilters((prev) => ({ ...prev, subcategoriaId: value }));
    } else {
      setInsumosFilters((prev) => ({ ...prev, subcategoriaId: value }));
    }
  }

  function handleEstadoChange(value) {
    if (isBienes) {
      setBienesFilters((prev) => ({ ...prev, estado: value }));
    } else {
      setInsumosFilters((prev) => ({ ...prev, estadoStock: value }));
    }
  }

  function handleEdificioChange(value) {
    if (isBienes) {
      setBienesFilters((prev) => ({ ...prev, edificioId: value }));
    } else {
      setInsumosFilters((prev) => ({ ...prev, edificioId: value }));
    }
  }

  function handleDireccionChange(value) {
    setBienesFilters((prev) => ({ ...prev, direccionId: value }));
  }

  function handleResetFilters() {
    if (isBienes) {
      setBienesFilters(INITIAL_BIENES_FILTERS);
    } else {
      setInsumosFilters(INITIAL_INSUMOS_FILTERS);
    }
  }

  function buildPdfArtifacts() {
    const emittedAt = new Date();
    const emittedBy = formatEmittedBy(user);
    const organismoNombre = env.appName || "Inventario MT";

    if (isBienes) {
      const docDef = createReporteBienesPdfDocDefinition({
        rows: bienesModel.rows,
        summary: bienesModel.summary,
        filtrosResumen: bienesModel.filtrosResumen,
        emittedAt,
        emittedBy,
        organismoNombre,
      });
      const filename = buildReporteBienesFilename({
        estado: bienesFilters.estado,
        categoriaNombre: bienesModel.filtrosResumen.categoriaNombre,
        edificioNombre: bienesModel.filtrosResumen.edificioNombre,
        direccionNombre: bienesModel.filtrosResumen.direccionNombre,
        emittedAt,
      });
      return { docDef, filename };
    }

    const docDef = createReporteInsumosPdfDocDefinition({
      rows: insumosModel.rows,
      summary: insumosModel.summary,
      filtrosResumen: insumosModel.filtrosResumen,
      emittedAt,
      emittedBy,
      organismoNombre,
    });
    const filename = buildReporteInsumosFilename({
      estadoStock: insumosFilters.estadoStock,
      categoriaNombre: insumosModel.filtrosResumen.categoriaNombre,
      edificioNombre: insumosModel.filtrosResumen.edificioNombre,
      emittedAt,
    });
    return { docDef, filename };
  }

  async function handlePreviewPdf() {
    if (totalRows === 0) {
      await showWarning(
        "Sin datos para exportar",
        isBienes
          ? "Ajustá los filtros para incluir al menos un bien antes de generar el PDF."
          : "Ajustá los filtros para incluir al menos un registro de insumo antes de generar el PDF.",
      );
      return;
    }

    setPdfAction("preview");
    try {
      const { docDef, filename } = buildPdfArtifacts();
      const result = await openActaPdf(docDef, { filename });
      if (result?.fallbackDownload) {
        await showWarning(
          "Ventana emergente bloqueada",
          "Tu navegador bloqueó la vista previa en una nueva pestaña, por lo que el reporte PDF se descargó automáticamente.",
        );
      }
    } catch (err) {
      await showError(
        "No se pudo generar la vista previa",
        extractErrorMessage(err),
      );
    } finally {
      setPdfAction(null);
    }
  }

  async function handleDownloadPdf() {
    if (totalRows === 0) {
      await showWarning(
        "Sin datos para exportar",
        isBienes
          ? "Ajustá los filtros para incluir al menos un bien antes de descargar el PDF."
          : "Ajustá los filtros para incluir al menos un registro de insumo antes de descargar el PDF.",
      );
      return;
    }

    setPdfAction("download");
    try {
      const { docDef, filename } = buildPdfArtifacts();
      await downloadActaPdf(docDef, filename);
    } catch (err) {
      await showError(
        "No se pudo descargar el reporte",
        extractErrorMessage(err),
      );
    } finally {
      setPdfAction(null);
    }
  }

  const countLabel = isBienes
    ? totalRows === 1
      ? "bien coincide con los filtros"
      : "bienes coinciden con los filtros"
    : totalRows === 1
      ? "registro de insumo coincide con los filtros"
      : "registros de insumos coinciden con los filtros";

  return (
    <div className="space-y-5">
      <PageHeader
        subdomain="Modo Fácil · Reportes"
        title="Reportes"
        description="Seleccioná el tipo de reporte, aplicá los filtros deseados y generá el documento PDF."
        backTo="/facil"
        backLabel="Volver al inicio"
      />

      {data.error && (
        <ErrorMessage
          message={
            extractErrorMessage(data.error) ||
            (isBienes
              ? "No se pudo cargar el inventario de bienes."
              : "No se pudo cargar el stock de insumos.")
          }
        />
      )}

      <SectionCard
        title="Configuración del reporte"
        subtitle={
          isBienes
            ? "Filtrá el parque patrimonial por categoría, estado, edificio o dirección para emitir el reporte PDF."
            : "Filtrá las existencias actuales de insumos por categoría, estado de stock o edificio para emitir el reporte PDF."
        }
      >
        <div
          className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
            isBienes ? "lg:grid-cols-3" : "lg:grid-cols-5"
          }`}
        >
          {/* Tipo */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface-variant">
              Tipo
            </span>
            <select
              value={tipo}
              onChange={(e) => handleTipoChange(e.target.value)}
              disabled={tipoOptions.length <= 1}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:opacity-75"
            >
              {tipoOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Categoría */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface-variant">
              Categoría
            </span>
            <select
              value={activeFilters.categoriaId}
              onChange={(e) => handleCategoriaChange(e.target.value)}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Todas las categorías</option>
              {categoriasGenerales.map((cat) => {
                const id = String(getEntityId(cat));
                return (
                  <option key={id} value={id}>
                    {cat.nombre}
                  </option>
                );
              })}
            </select>
          </label>

          {/* Subcategoría */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface-variant">
              Subcategoría
            </span>
            <select
              value={activeFilters.subcategoriaId}
              onChange={(e) => handleSubcategoriaChange(e.target.value)}
              disabled={!activeFilters.categoriaId || subcategorias.length === 0}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:opacity-60"
            >
              <option value="">
                {!activeFilters.categoriaId
                  ? "Seleccioná una categoría"
                  : subcategorias.length === 0
                    ? "Sin subcategorías"
                    : "Todas las subcategorías"}
              </option>
              {subcategorias.map((sub) => {
                const id = String(getEntityId(sub));
                return (
                  <option key={id} value={id}>
                    {sub.nombre}
                  </option>
                );
              })}
            </select>
          </label>

          {/* Estado / Estado de stock */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface-variant">
              {isBienes ? "Estado" : "Estado de stock"}
            </span>
            <select
              value={isBienes ? bienesFilters.estado : insumosFilters.estadoStock}
              onChange={(e) => handleEstadoChange(e.target.value)}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              {(isBienes ? ESTADO_BIEN_OPTIONS : ESTADO_STOCK_OPTIONS).map(
                (opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ),
              )}
            </select>
          </label>

          {/* Edificio */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface-variant">
              Edificio
            </span>
            <select
              value={activeFilters.edificioId}
              onChange={(e) => handleEdificioChange(e.target.value)}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Todos los edificios</option>
              {data.edificios.map((edif) => {
                const id = String(getEntityId(edif));
                return (
                  <option key={id} value={id}>
                    {edif.nombre}
                  </option>
                );
              })}
            </select>
          </label>

          {/* Dirección (aplica solo a Bienes) */}
          {isBienes && (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-on-surface-variant">
                Dirección
              </span>
              <select
                value={bienesFilters.direccionId}
                onChange={(e) => handleDireccionChange(e.target.value)}
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">Todas las direcciones</option>
                {data.direcciones.map((dir) => {
                  const id = String(getEntityId(dir));
                  return (
                    <option key={id} value={id}>
                      {dir.nombre}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
        </div>

        {/* Barra inferior de estado y acciones */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
            {data.isLoading ? (
              <span className="inline-flex items-center gap-1.5">
                <ButtonSpinner className="text-xs" />
                Cargando datos...
              </span>
            ) : (
              <span>
                <strong className="font-semibold tabular-nums text-on-surface">
                  {totalRows}
                </strong>{" "}
                {countLabel}
              </span>
            )}
            {data.isFetchingDynamic && !data.isLoading && (
              <FetchingBadge label="Actualizando..." />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-low"
              >
                <i className="bi bi-x-circle text-xs" aria-hidden="true" />
                Limpiar filtros
              </button>
            )}

            <button
              type="button"
              onClick={() => data.refetchActiveDynamic()}
              disabled={data.isFetchingDynamic}
              className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
            >
              {data.isFetchingDynamic ? (
                <ButtonSpinner className="text-xs" />
              ) : (
                <i
                  className="bi bi-arrow-clockwise text-xs"
                  aria-hidden="true"
                />
              )}
              Actualizar datos
            </button>

            <button
              type="button"
              onClick={handlePreviewPdf}
              disabled={!canGeneratePdf}
              className="inline-flex items-center gap-1.5 rounded border border-primary bg-surface px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pdfAction === "preview" ? (
                <ButtonSpinner className="text-xs" />
              ) : (
                <i className="bi bi-eye text-xs" aria-hidden="true" />
              )}
              Ver PDF
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!canGeneratePdf}
              className="inline-flex items-center gap-1.5 rounded bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pdfAction === "download" ? (
                <ButtonSpinner className="text-xs" />
              ) : (
                <i
                  className="bi bi-file-earmark-pdf text-xs"
                  aria-hidden="true"
                />
              )}
              Descargar PDF
            </button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
