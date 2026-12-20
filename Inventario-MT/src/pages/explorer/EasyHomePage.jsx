// Pantalla principal de Modo Fácil: buscador patrimonial bajo demanda y accesos adaptados al perfil del usuario.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  keepPreviousData,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  asignacionService,
  bienService,
  categoriaBienService,
  empleadoService,
  oficinaService,
} from "@/services";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import {
  getEasyQuickActions,
  normalizeCollection,
  unwrapPayload,
  useUiMode,
} from "@/features/ui-mode";
import ErrorMessage from "@/components/ErrorMessage";
import SectionCard from "@/components/base/SectionCard";
import Pagination from "@/components/base/Pagination";
import CategoriaSubcategoriaFilter from "@/components/base/CategoriaSubcategoriaFilter";
import SortControl from "@/components/base/SortControl";
import {
  BIEN_SORT_OPTIONS,
  NATURALEZAS_BIEN,
  buildCategoriaFilterParams,
  buildCategoriaMap,
  formatCategoriaLabel,
} from "@/components/base/categoriaFilterUtils";
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import BienResultCard from "@/components/Explorer/BienResultCard";
import EasyEmpleadoModal from "@/components/Explorer/EasyEmpleadoModal";
import EmpleadoQuickModal from "@/components/Explorer/EmpleadoQuickModal";
import {
  CardListSkeleton,
  FetchingBadge,
  InlineTextSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatBienSummary,
  formatEmpleadoDisplay,
  isVigenteRecord,
} from "@/components/Explorer/explorerUtils";

const ESTADO_CHIPS = Object.freeze([
  { value: "TODOS", label: "Todos los estados" },
  { value: "DISPONIBLE", label: "Solo disponibles" },
  { value: "ASIGNADO", label: "Asignados" },
  { value: "EN_REPARACION", label: "En reparación" },
]);

function unwrapBienEntity(raw) {
  const unwrapped = unwrapPayload(raw);
  if (!unwrapped || typeof unwrapped !== "object" || Array.isArray(unwrapped)) {
    return null;
  }
  return unwrapped;
}

function EmpleadoAsignacionesPanel({
  empleadoId,
  canVerBien,
  canFinalizarAsignacion,
  onQuickViewBien,
  onReturnAsignacion,
  onOpenPdf,
}) {
  const strId = String(empleadoId);
  const asignacionesQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-empleado", strId),
    queryFn: ({ signal }) =>
      asignacionService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId),
  });

  const vigentes = useMemo(() => {
    const { items } = normalizeCollection(asignacionesQuery.data);
    return items.filter((item) => isVigenteRecord(item));
  }, [asignacionesQuery.data]);

  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const asig of vigentes) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [vigentes, canVerBien]);

  const hydratedBienesQueries = useQueries({
    queries: missingBienIds.map((bId) => ({
      queryKey: queryKeys.detail("bien", bId),
      queryFn: ({ signal }) => bienService.getById(bId, { signal }),
      enabled: Boolean(bId && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const hydratedBienMap = useMemo(() => {
    const map = new Map();
    missingBienIds.forEach((bId, index) => {
      const entity = unwrapBienEntity(hydratedBienesQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingBienIds, hydratedBienesQueries]);

  const loadingHydratedIds = useMemo(() => {
    const set = new Set();
    missingBienIds.forEach((bId, index) => {
      if (hydratedBienesQueries[index]?.isLoading) {
        set.add(bId);
      }
    });
    return set;
  }, [missingBienIds, hydratedBienesQueries]);

  if (asignacionesQuery.isLoading) {
    return (
      <div className="mt-2 border-t border-outline-variant pt-2.5">
        <CardListSkeleton
          count={2}
          variant="compact"
          label="Consultando bienes a cargo del empleado..."
        />
      </div>
    );
  }

  if (asignacionesQuery.error) {
    return (
      <div className="mt-2 border-t border-outline-variant pt-2.5">
        <ErrorMessage message={extractErrorMessage(asignacionesQuery.error)} />
      </div>
    );
  }

  return (
    <div className="mt-2.5 space-y-2 border-t border-outline-variant pt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-on-surface">
          Bienes bajo custodia vigente ({vigentes.length})
        </p>
        <Link
          to={`/organizacion/empleados/${strId}`}
          className="text-xs font-medium text-primary hover:underline"
        >
          Abrir legajo completo
        </Link>
      </div>

      {vigentes.length === 0 ? (
        <p className="text-xs text-on-surface-variant">
          Este empleado no registra bienes con asignación vigente en este
          momento.
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container-low">
          {vigentes.map((asig) => {
            const asigId = getEntityId(asig);
            const rawBienId =
              asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
            const bienIdStr =
              rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
            const bienObj =
              (bienIdStr && hydratedBienMap.get(bienIdStr)) ||
              asig.bien ||
              null;
            const isLoadingBien = Boolean(
              bienIdStr && !bienObj && loadingHydratedIds.has(bienIdStr),
            );
            const summary = formatBienSummary(
              bienObj || { id: rawBienId, estado: "ASIGNADO" },
            );

            return (
              <li
                key={asigId || bienIdStr}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-on-surface">
                    {isLoadingBien ? (
                      <InlineTextSkeleton widthClass="w-48" />
                    ) : (
                      [
                        summary.mt ? `MT ${summary.mt}` : "",
                        summary.patrimonio ? `Pat. ${summary.patrimonio}` : "",
                        summary.descripcion,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    )}
                  </p>
                  <p className="text-[11px] text-on-surface-variant tabular-nums">
                    {[
                      summary.marcaModelo,
                      `Asignado desde: ${formatDateValue(asig.fechaDesde ?? asig.createdAt)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        asignacion: asig,
                        remitoId: asig.remitoId ?? asig.remito_id ?? null,
                        bien: bienObj,
                        tipoOperacion: "ASIGNACION",
                      })
                    }
                    className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                  >
                    <i
                      className="bi bi-file-earmark-pdf text-error"
                      aria-hidden="true"
                    />
                    <span>PDF</span>
                  </button>

                  {canFinalizarAsignacion && (
                    <button
                      type="button"
                      onClick={() =>
                        onReturnAsignacion({
                          asignacion: asig,
                          bien: bienObj,
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded border border-warning/40 bg-warning-container px-2 text-[11px] font-semibold text-on-warning-container hover:opacity-90 focus-ring"
                    >
                      <i
                        className="bi bi-box-arrow-in-left"
                        aria-hidden="true"
                      />
                      <span>Retirar</span>
                    </button>
                  )}

                  {rawBienId && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickViewBien(bienObj || { id: rawBienId })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                    >
                      <i className="bi bi-eye" aria-hidden="true" />
                      <span>Detalle</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Component() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, can } = useAuth();
  const {
    activeWorkspace,
    activeFocus,
    isReadOnlyEasy,
    visibleModules,
    openCustomizer,
  } = useUiMode();

  const canVerBien = can(PERMISOS.BIEN.VER);
  const canVerCategoria = can(PERMISOS.CATEGORIA_BIEN.VER);
  const canVerEmpleado = can(PERMISOS.EMPLEADO.VER);
  const canCrearEmpleado = can(PERMISOS.EMPLEADO.CREAR);
  const canVerOficina = can(PERMISOS.OFICINA.VER);
  const canVerOficinaDetalle = can(PERMISOS.OFICINA.VER_DETALLE);
  const canVerAsignacion = can(PERMISOS.ASIGNACION.VER);
  const canCrearAsignacion = can(PERMISOS.ASIGNACION.CREAR);
  const canFinalizarAsignacion = can(PERMISOS.ASIGNACION.FINALIZAR);

  const permittedScopes = useMemo(() => {
    const scopes = [];
    if (canVerBien) {
      scopes.push({
        id: "bienes",
        label: "Bienes (Equipos, otros...)",
        icon: "bi-box-seam",
        placeholder:
          "Escribí al menos 2 caracteres: N.º MT, patrimonio, serie o descripción...",
      });
    }
    if (canVerEmpleado) {
      scopes.push({
        id: "empleados",
        label: "Empleados",
        icon: "bi-people",
        placeholder:
          "Buscá por apellido, nombre, legajo o DNI (mínimo 2 caracteres)...",
      });
    }
    if (canVerOficina) {
      scopes.push({
        id: "oficinas",
        label: "Oficinas",
        icon: "bi-door-open",
        placeholder:
          "Buscá una oficina por nombre para explorarla o asignarle equipamiento...",
      });
    }
    return scopes;
  }, [canVerBien, canVerEmpleado, canVerOficina]);

  const [selectedScope, setSelectedScope] = useState("bienes");
  const activeScopeObj =
    permittedScopes.find((s) => s.id === selectedScope) ??
    permittedScopes[0] ??
    null;
  const activeScope = activeScopeObj?.id ?? "";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [estadoFilter, setEstadoFilter] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });
  const [bienesOrder, setBienesOrder] = useState("numeroPatrimonio");
  const [bienesDirection, setBienesDirection] = useState("ASC");
  const [searchPage, setSearchPage] = useState(1);
  const [expandedEmpleadoId, setExpandedEmpleadoId] = useState("");

  const categoriasQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean(canVerBien && canVerCategoria),
    staleTime: 1000 * 60 * 10,
  });

  const categoriasList = useMemo(
    () => normalizeCollection(categoriasQuery.data).items,
    [categoriasQuery.data],
  );
  const categoriaMap = useMemo(
    () => buildCategoriaMap(categoriasList),
    [categoriasList],
  );

  // Estados de modales operativos (montados bajo demanda).
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [quickBienTarget, setQuickBienTarget] = useState(null);
  const [quickEmpleadoTarget, setQuickEmpleadoTarget] = useState(null);
  const [empleadoModalOpen, setEmpleadoModalOpen] = useState(false);
  const [resolvingReturnBienId, setResolvingReturnBienId] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const hasQuery = debouncedQuery.length >= 2;
  const hasCategoriaFilter = Boolean(categoriaFilter.categoriaId);
  const shouldFetchBienes =
    activeScope === "bienes" &&
    (hasQuery || Boolean(estadoFilter) || hasCategoriaFilter);
  const shouldFetchEmpleados = activeScope === "empleados" && hasQuery;
  const shouldFetchOficinas = activeScope === "oficinas" && hasQuery;

  const bienesParams = useMemo(
    () => ({
      page: searchPage,
      limit: 12,
      order: bienesOrder,
      direction: bienesDirection,
      ...(estadoFilter && estadoFilter !== "TODOS"
        ? { estado: estadoFilter }
        : {}),
      ...buildCategoriaFilterParams(categoriaFilter, categoriasList),
      ...(hasQuery
        ? {
            numeroPatrimonio__contains: debouncedQuery,
            mtEquipo__contains: debouncedQuery,
            numeroSerie__contains: debouncedQuery,
            descripcion__contains: debouncedQuery,
          }
        : {}),
    }),
    [
      searchPage,
      bienesOrder,
      bienesDirection,
      estadoFilter,
      categoriaFilter,
      categoriasList,
      hasQuery,
      debouncedQuery,
    ],
  );

  const empleadosParams = useMemo(
    () => ({
      activo: true,
      page: searchPage,
      limit: 12,
      order: "apellido",
      direction: "ASC",
      ...(hasQuery
        ? {
            apellido__contains: debouncedQuery,
            nombre__contains: debouncedQuery,
            legajo__contains: debouncedQuery,
            dni__contains: debouncedQuery,
          }
        : {}),
    }),
    [searchPage, hasQuery, debouncedQuery],
  );

  const oficinasParams = useMemo(
    () => ({
      activo: true,
      page: searchPage,
      limit: 12,
      ...(hasQuery ? { nombre__contains: debouncedQuery } : {}),
    }),
    [searchPage, hasQuery, debouncedQuery],
  );

  const bienesQuery = useQuery({
    queryKey: queryKeys.list("bien", bienesParams, "getAll"),
    queryFn: ({ signal }) => bienService.getAll(bienesParams, { signal }),
    enabled: shouldFetchBienes,
    placeholderData: keepPreviousData,
  });

  const empleadosQuery = useQuery({
    queryKey: queryKeys.list("empleado", empleadosParams, "getAll"),
    queryFn: ({ signal }) =>
      empleadoService.getAll(empleadosParams, { signal }),
    enabled: shouldFetchEmpleados,
    placeholderData: keepPreviousData,
  });

  const oficinasQuery = useQuery({
    queryKey: queryKeys.list("oficina", oficinasParams, "getAll"),
    queryFn: ({ signal }) => oficinaService.getAll(oficinasParams, { signal }),
    enabled: shouldFetchOficinas,
    placeholderData: keepPreviousData,
  });

  const bienesResult = useMemo(
    () => normalizeCollection(bienesQuery.data),
    [bienesQuery.data],
  );
  const empleadosResult = useMemo(
    () => normalizeCollection(empleadosQuery.data),
    [empleadosQuery.data],
  );
  const oficinasResult = useMemo(
    () => normalizeCollection(oficinasQuery.data),
    [oficinasQuery.data],
  );

  // Hidrata estructura (edificio/piso/dirección) bajo demanda solo para las oficinas visibles (máx. 12).
  const oficinasToHydrateIds = useMemo(() => {
    if (!shouldFetchOficinas || !canVerOficina) return [];
    return oficinasResult.items
      .filter((ofi) => {
        const hasEdificio = Boolean(
          ofi.edificio?.nombre || ofi.ubicacion?.edificio?.nombre,
        );
        return !hasEdificio && Boolean(getEntityId(ofi));
      })
      .map((ofi) => String(getEntityId(ofi)));
  }, [shouldFetchOficinas, canVerOficina, oficinasResult.items]);

  const oficinasEstructuraQueries = useQueries({
    queries: oficinasToHydrateIds.map((ofiId) => ({
      queryKey: queryKeys.custom("oficina", "estructura", ofiId),
      queryFn: ({ signal }) => oficinaService.getEstructura(ofiId, { signal }),
      enabled: Boolean(ofiId && shouldFetchOficinas && canVerOficinaDetalle),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const oficinasEstructuraMap = useMemo(() => {
    const map = new Map();
    oficinasToHydrateIds.forEach((ofiId, idx) => {
      const entity = unwrapBienEntity(oficinasEstructuraQueries[idx]?.data);
      if (entity) map.set(ofiId, entity);
    });
    return map;
  }, [oficinasToHydrateIds, oficinasEstructuraQueries]);

  const loadingOficinaIds = useMemo(() => {
    const set = new Set();
    oficinasToHydrateIds.forEach((ofiId, idx) => {
      if (oficinasEstructuraQueries[idx]?.isLoading) set.add(ofiId);
    });
    return set;
  }, [oficinasToHydrateIds, oficinasEstructuraQueries]);

  const taskModules = useMemo(
    () => visibleModules.filter((mod) => mod.id !== "buscar"),
    [visibleModules],
  );

  const quickActions = useMemo(
    () => getEasyQuickActions({ can, activeFocus }),
    [can, activeFocus],
  );

  const nombreUsuario =
    user?.empleado?.nombre ?? user?.nombre ?? user?.username ?? "";

  function handleScopeChange(nextScope) {
    setSelectedScope(nextScope);
    setSearchPage(1);
    setExpandedEmpleadoId("");
  }

  function handleSearchChange(event) {
    setSearchInput(event.target.value);
    setSearchPage(1);
  }

  function handleEstadoChipClick(nextEstado) {
    setEstadoFilter((prev) => (prev === nextEstado ? "" : nextEstado));
    setSearchPage(1);
  }

  function handleClearSearch() {
    setSearchInput("");
    setDebouncedQuery("");
    setEstadoFilter("");
    setCategoriaFilter({ categoriaId: "", subcategoriaId: "" });
    setSearchPage(1);
    setExpandedEmpleadoId("");
  }

  async function handleRequestReturnFromBien(bien) {
    const bId = String(getEntityId(bien) ?? "");
    if (!bId) return;

    if (!canVerAsignacion) {
      setQuickBienTarget(bien);
      return;
    }

    setResolvingReturnBienId(bId);
    try {
      const res = await queryClient.fetchQuery({
        queryKey: queryKeys.custom("asignacion", "por-bien", bId),
        queryFn: ({ signal }) => asignacionService.getPorBien(bId, { signal }),
      });
      const { items } = normalizeCollection(res);
      const vigente = items.find((item) => isVigenteRecord(item)) ?? null;
      if (vigente) {
        setDevolucionModalState({ asignacion: vigente, bien });
      } else {
        setQuickBienTarget(bien);
      }
    } catch {
      setQuickBienTarget(bien);
    } finally {
      setResolvingReturnBienId("");
    }
  }

  function buildExploreOfficeUrl(oficina) {
    const ofiId = getEntityId(oficina);
    const edificioId =
      oficina.edificioId ??
      oficina.edificio_id ??
      getEntityId(oficina.edificio) ??
      oficina.ubicacion?.edificioId ??
      getEntityId(oficina.ubicacion?.edificio);
    const ubicacionId =
      oficina.ubicacionId ??
      oficina.ubicacion_id ??
      getEntityId(oficina.ubicacion);

    const params = new URLSearchParams();
    if (edificioId) params.set("edificioId", String(edificioId));
    if (ubicacionId) params.set("ubicacionId", String(ubicacionId));
    if (ofiId) params.set("oficinaId", String(ofiId));
    const qs = params.toString();
    return qs ? `/facil/explorar?${qs}` : "/facil/explorar";
  }

  return (
    <div className="space-y-6">
      <header className="rounded border border-outline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <span aria-hidden="true" className="bi bi-lightning-charge" />
                <span>Modo Fácil · {activeWorkspace.label}</span>
              </p>
              {isReadOnlyEasy && (
                <span className="inline-flex items-center gap-1 rounded border border-outline bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                  <span aria-hidden="true" className="bi bi-eye" />
                  <span>Vista de consulta</span>
                </span>
              )}
            </div>
            <h1 className="text-2xl font-semibold text-on-surface">
              {nombreUsuario
                ? `Hola, ${nombreUsuario}`
                : "Inicio y búsqueda rápida"}
            </h1>
            <p className="max-w-2xl text-sm text-on-surface-variant">
              {isReadOnlyEasy
                ? "Localizá equipos, empleados u oficinas al instante y consultá trazabilidad, custodias vigentes y reportes PDF."
                : "Localizá equipos, empleados u oficinas al instante sin cargar listados pesados y resolvé entregas o devoluciones con comprobante PDF en un solo paso."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isReadOnlyEasy && canCrearAsignacion && (
              <button
                type="button"
                onClick={() => setEntregaModalState({})}
                className="inline-flex h-10 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <span aria-hidden="true" className="bi bi-plus-circle" />
                <span>Nueva entrega / asignación</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCustomizer}
              className="inline-flex h-10 items-center gap-1.5 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <span aria-hidden="true" className="bi bi-sliders" />
              <span>Personalizar vista</span>
            </button>
          </div>
        </div>
      </header>

      {quickActions.length > 0 && (
        <section
          aria-label={
            isReadOnlyEasy
              ? "Accesos rápidos de consulta"
              : "Accesos rápidos para tu tarea"
          }
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              {isReadOnlyEasy
                ? "Accesos rápidos de consulta"
                : "Accesos rápidos para tu tarea"}
            </h2>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {quickActions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => navigate(action.to)}
                className="group flex items-start gap-2.5 rounded border border-outline bg-surface p-3 text-left transition-colors hover:border-primary/50 hover:bg-surface-container-low focus-ring"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-outline-variant bg-primary-container text-primary">
                  <span
                    aria-hidden="true"
                    className={`bi ${action.icon} text-sm`}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-on-surface group-hover:text-primary">
                    {action.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                    {action.description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {permittedScopes.length > 0 && (
        <SectionCard
          title="Buscador directo"
          subtitle="La consulta se ejecuta únicamente cuando escribís o elegís un filtro rápido."
        >
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="Ámbito de búsqueda"
              className="flex flex-wrap items-center gap-1.5"
            >
              {permittedScopes.map((scope) => {
                const isActive = scope.id === activeScope;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleScopeChange(scope.id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded border px-3 text-xs font-semibold transition-colors focus-ring ${
                      isActive
                        ? "border-primary bg-primary-container text-primary"
                        : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    }`}
                  >
                    <span aria-hidden="true" className={`bi ${scope.icon}`} />
                    <span>{scope.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-60 flex-1">
                <span
                  aria-hidden="true"
                  className="bi bi-search pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-on-surface-variant"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={handleSearchChange}
                  aria-label={
                    activeScopeObj?.label || "Buscar en el inventario"
                  }
                  placeholder={activeScopeObj?.placeholder || "Buscar..."}
                  className="h-10 w-full rounded border border-outline bg-surface pr-3 pl-9 text-sm text-on-surface focus-ring"
                />
              </div>

              {(searchInput || estadoFilter || hasCategoriaFilter) && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="h-10 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container focus-ring"
                >
                  Limpiar
                </button>
              )}

              {activeScope === "empleados" && canCrearEmpleado && (
                <button
                  type="button"
                  onClick={() => setEmpleadoModalOpen(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                >
                  <i className="bi bi-person-plus" aria-hidden="true" />
                  <span>Nuevo empleado</span>
                </button>
              )}
            </div>

            {activeScope === "bienes" && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-on-surface-variant">
                    Filtro rápido:
                  </span>
                  {ESTADO_CHIPS.map((chip) => {
                    const active = estadoFilter === chip.value;
                    return (
                      <button
                        key={chip.value || "todos"}
                        type="button"
                        onClick={() => handleEstadoChipClick(chip.value)}
                        className={`h-7 rounded border px-2.5 text-xs font-medium transition-colors focus-ring ${
                          active
                            ? "border-primary bg-primary-container font-semibold text-primary"
                            : "border-outline bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {canVerCategoria && (
                    <CategoriaSubcategoriaFilter
                      compact
                      categorias={categoriasList}
                      naturalezas={NATURALEZAS_BIEN}
                      categoriaId={categoriaFilter.categoriaId}
                      subcategoriaId={categoriaFilter.subcategoriaId}
                      onChange={(next) => {
                        setCategoriaFilter(next);
                        setSearchPage(1);
                      }}
                    />
                  )}
                  <SortControl
                    compact
                    options={BIEN_SORT_OPTIONS}
                    order={bienesOrder}
                    direction={bienesDirection}
                    onOrderChange={(nextOrder) => {
                      setBienesOrder(nextOrder);
                      setSearchPage(1);
                    }}
                    onDirectionToggle={() => {
                      setBienesDirection((prev) =>
                        prev === "ASC" ? "DESC" : "ASC",
                      );
                      setSearchPage(1);
                    }}
                  />
                </div>
              </div>
            )}

            {/* Estado vacío inicial (cero llamadas de red) */}
            {activeScope === "bienes" && !shouldFetchBienes && (
              <div className="flex items-center justify-center gap-2 rounded border border-dashed border-primary/30 bg-primary-container px-4 py-6 text-center text-xs text-on-primary-container">
                <i
                  className="bi bi-info-circle shrink-0 text-sm text-primary"
                  aria-hidden="true"
                />
                <span>
                  Ingresá al menos 2 caracteres (N.º MT, patrimonio, serie o
                  descripción) o seleccioná un filtro de estado o categoría para
                  consultar bienes.
                </span>
              </div>
            )}

            {activeScope !== "bienes" && !hasQuery && (
              <div className="flex items-center justify-center gap-2 rounded border border-dashed border-primary/30 bg-primary-container px-4 py-6 text-center text-xs text-on-primary-container">
                <i
                  className="bi bi-info-circle shrink-0 text-sm text-primary"
                  aria-hidden="true"
                />
                <span>
                  Ingresá al menos 2 caracteres para buscar{" "}
                  {activeScope === "empleados" ? "empleados" : "oficinas"}.
                </span>
              </div>
            )}

            {/* Resultados de Bienes */}
            {activeScope === "bienes" && shouldFetchBienes && (
              <div className="space-y-2.5 pt-1">
                {bienesQuery.isLoading && (
                  <CardListSkeleton
                    count={4}
                    variant="bien"
                    label="Buscando bienes patrimoniales..."
                  />
                )}

                {bienesQuery.error && (
                  <ErrorMessage
                    message={extractErrorMessage(bienesQuery.error)}
                  />
                )}

                {!bienesQuery.isLoading &&
                  !bienesQuery.error &&
                  bienesResult.items.length === 0 && (
                    <p className="rounded border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
                      No se encontraron bienes con los criterios ingresados.
                    </p>
                  )}

                {!bienesQuery.isLoading && bienesResult.items.length > 0 && (
                  <>
                    {bienesQuery.isFetching && (
                      <div className="flex justify-end">
                        <FetchingBadge />
                      </div>
                    )}
                    <div
                      className={`space-y-2 transition-opacity ${
                        bienesQuery.isFetching ? "opacity-60" : ""
                      }`}
                    >
                      {bienesResult.items.map((bien) => {
                        const bId = String(getEntityId(bien));
                        return (
                          <BienResultCard
                            key={bId}
                            bien={bien}
                            categoriaLabel={formatCategoriaLabel(
                              bien,
                              categoriaMap,
                            )}
                            canAssign={canCrearAsignacion}
                            canReturn={canFinalizarAsignacion}
                            resolvingReturn={resolvingReturnBienId === bId}
                            onAssign={(target) =>
                              setEntregaModalState({
                                bienPreseleccionado: target,
                              })
                            }
                            onReturn={handleRequestReturnFromBien}
                            onQuickView={(target) => setQuickBienTarget(target)}
                          />
                        );
                      })}
                    </div>

                    <Pagination
                      size="small"
                      pagination={bienesResult.pagination}
                      onPageChange={setSearchPage}
                      loading={bienesQuery.isFetching}
                      hideIfSinglePage
                    />
                  </>
                )}
              </div>
            )}

            {/* Resultados de Empleados */}
            {activeScope === "empleados" && shouldFetchEmpleados && (
              <div className="space-y-2.5 pt-1">
                {empleadosQuery.isLoading && (
                  <CardListSkeleton
                    count={3}
                    variant="compact"
                    label="Buscando empleados..."
                  />
                )}

                {empleadosQuery.error && (
                  <ErrorMessage
                    message={extractErrorMessage(empleadosQuery.error)}
                  />
                )}

                {!empleadosQuery.isLoading &&
                  !empleadosQuery.error &&
                  empleadosResult.items.length === 0 && (
                    <p className="rounded border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
                      No se encontraron empleados coincidentes.
                    </p>
                  )}

                {!empleadosQuery.isLoading &&
                  empleadosResult.items.length > 0 && (
                    <>
                      {empleadosQuery.isFetching && (
                        <div className="flex justify-end">
                          <FetchingBadge />
                        </div>
                      )}
                      <div
                        className={`space-y-2 transition-opacity ${
                          empleadosQuery.isFetching ? "opacity-60" : ""
                        }`}
                      >
                        {empleadosResult.items.map((emp) => {
                          const empId = String(getEntityId(emp));
                          const display = formatEmpleadoDisplay(emp, empId);
                          const isExpanded = expandedEmpleadoId === empId;

                          return (
                            <article
                              key={empId}
                              className="rounded border border-outline-variant bg-surface p-3.5"
                            >
                              <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-on-surface">
                                    {display.title}
                                  </p>
                                  <p className="text-xs text-on-surface-variant">
                                    {[display.subtitle, emp.email]
                                      .filter(Boolean)
                                      .join(" · ") || `ID #${empId}`}
                                  </p>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                  {canCrearAsignacion && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEntregaModalState({
                                          empleadoPreseleccionado: emp,
                                        })
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                                    >
                                      <i
                                        className="bi bi-arrow-right-circle"
                                        aria-hidden="true"
                                      />
                                      <span>Asignar bien</span>
                                    </button>
                                  )}

                                  {canVerAsignacion && (
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      onClick={() =>
                                        setExpandedEmpleadoId((prev) =>
                                          prev === empId ? "" : empId,
                                        )
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                                    >
                                      <i
                                        className={`bi ${
                                          isExpanded
                                            ? "bi-chevron-up"
                                            : "bi-box-seam"
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isExpanded
                                          ? "Ocultar bienes"
                                          : "Ver bienes a su cargo"}
                                      </span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setQuickEmpleadoTarget(emp)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                                  >
                                    <i
                                      className="bi bi-person-vcard"
                                      aria-hidden="true"
                                    />
                                    <span>Detalle</span>
                                  </button>
                                </div>
                              </div>

                              {isExpanded && canVerAsignacion && (
                                <EmpleadoAsignacionesPanel
                                  empleadoId={empId}
                                  canVerBien={canVerBien}
                                  canFinalizarAsignacion={canFinalizarAsignacion}
                                  onQuickViewBien={(bienObj) =>
                                    setQuickBienTarget(bienObj)
                                  }
                                  onReturnAsignacion={(payload) =>
                                    setDevolucionModalState(payload)
                                  }
                                  onOpenPdf={(payload) =>
                                    setPdfModalState(payload)
                                  }
                                />
                              )}
                            </article>
                          );
                        })}
                      </div>

                      <Pagination
                        size="small"
                        pagination={empleadosResult.pagination}
                        onPageChange={setSearchPage}
                        loading={empleadosQuery.isFetching}
                        hideIfSinglePage
                      />
                    </>
                  )}
              </div>
            )}

            {/* Resultados de Oficinas */}
            {activeScope === "oficinas" && shouldFetchOficinas && (
              <div className="space-y-2.5 pt-1">
                {oficinasQuery.isLoading && (
                  <CardListSkeleton
                    count={3}
                    variant="compact"
                    label="Buscando oficinas..."
                  />
                )}

                {oficinasQuery.error && (
                  <ErrorMessage
                    message={extractErrorMessage(oficinasQuery.error)}
                  />
                )}

                {!oficinasQuery.isLoading &&
                  !oficinasQuery.error &&
                  oficinasResult.items.length === 0 && (
                    <p className="rounded border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
                      No se encontraron oficinas con ese nombre.
                    </p>
                  )}

                {!oficinasQuery.isLoading &&
                  oficinasResult.items.length > 0 && (
                    <>
                      {oficinasQuery.isFetching && (
                        <div className="flex justify-end">
                          <FetchingBadge />
                        </div>
                      )}
                      <div
                        className={`space-y-2 transition-opacity ${
                          oficinasQuery.isFetching ? "opacity-60" : ""
                        }`}
                      >
                        {oficinasResult.items.map((ofi) => {
                          const ofiId = String(getEntityId(ofi));
                          const est = oficinasEstructuraMap.get(ofiId);
                          const isHydratingOfi = loadingOficinaIds.has(ofiId);

                          const edificioNombre =
                            ofi.edificio?.nombre ||
                            ofi.ubicacion?.edificio?.nombre ||
                            est?.edificio?.nombre ||
                            est?.ubicacion?.edificio?.nombre ||
                            "";
                          const piso =
                            ofi.ubicacion?.piso || est?.ubicacion?.piso || "";
                          const direccionNombre =
                            ofi.direccion?.nombre ||
                            est?.direccion?.nombre ||
                            "";

                          const meta = [
                            edificioNombre ? `Edificio: ${edificioNombre}` : "",
                            piso ? `Piso ${piso}` : "",
                            direccionNombre
                              ? `Dirección: ${direccionNombre}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ");

                          const ofiEnriquecida = est
                            ? {
                                ...ofi,
                                edificio: ofi.edificio || est.edificio,
                                ubicacion: ofi.ubicacion || est.ubicacion,
                                direccion: ofi.direccion || est.direccion,
                              }
                            : ofi;

                          return (
                            <article
                              key={ofiId}
                              className="flex flex-col justify-between gap-2.5 rounded border border-outline-variant bg-surface p-3.5 sm:flex-row sm:items-center"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-on-surface">
                                  {ofi.nombre || `Oficina #${ofiId}`}
                                </p>
                                {isHydratingOfi && !meta ? (
                                  <p className="mt-1">
                                    <InlineTextSkeleton widthClass="w-44" />
                                  </p>
                                ) : meta ? (
                                  <p className="mt-0.5 text-xs text-on-surface-variant">
                                    <i
                                      className="bi bi-building mr-1 text-primary"
                                      aria-hidden="true"
                                    />
                                    {meta}
                                  </p>
                                ) : null}
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                {canCrearAsignacion && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEntregaModalState({
                                        oficinaPreseleccionada: ofiEnriquecida,
                                      })
                                    }
                                    className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                                  >
                                    <i
                                      className="bi bi-arrow-right-circle"
                                      aria-hidden="true"
                                    />
                                    <span>Asignar bien a oficina</span>
                                  </button>
                                )}

                                <Link
                                  to={buildExploreOfficeUrl(ofiEnriquecida)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                                >
                                  <i
                                    className="bi bi-building"
                                    aria-hidden="true"
                                  />
                                  <span>Explorar oficina</span>
                                </Link>
                              </div>
                            </article>
                          );
                        })}
                      </div>

                      <Pagination
                        size="small"
                        pagination={oficinasResult.pagination}
                        onPageChange={setSearchPage}
                        loading={oficinasQuery.isFetching}
                        hideIfSinglePage
                      />
                    </>
                  )}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Secciones habilitadas"
        subtitle={`Módulos ordenados según tu foco activo (${activeWorkspace.shortLabel}).`}
      >
        {taskModules.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            Ocultaste todos los módulos secundarios. Podés volver a activarlos
            desde &ldquo;Personalizar vista&rdquo;.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {taskModules.map((mod) => (
              <Link
                key={mod.id}
                to={mod.to}
                className="group flex flex-col justify-between gap-3 rounded border border-outline-variant bg-surface-container-low p-4 transition-colors hover:border-outline hover:bg-surface-container focus-ring"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-outline bg-surface text-primary">
                    <span
                      aria-hidden="true"
                      className={`bi ${mod.icon} text-base`}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface group-hover:text-primary">
                      {mod.label}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end text-xs font-semibold text-primary">
                  <span>Abrir sección</span>
                  <span
                    aria-hidden="true"
                    className="bi bi-arrow-right ml-1 transition-transform group-hover:translate-x-0.5"
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </SectionCard>

      <BienQuickModal
        open={Boolean(quickBienTarget)}
        bienId={quickBienTarget ? getEntityId(quickBienTarget) : null}
        initialBien={quickBienTarget}
        onClose={() => setQuickBienTarget(null)}
        onAssign={(bien) => {
          setQuickBienTarget(null);
          setEntregaModalState({ bienPreseleccionado: bien });
        }}
        onReturn={({ asignacion, bien }) => {
          setQuickBienTarget(null);
          setDevolucionModalState({ asignacion, bien });
        }}
        onOpenPdf={(payload) => {
          setQuickBienTarget(null);
          setPdfModalState(payload);
        }}
      />

      <EmpleadoQuickModal
        open={Boolean(quickEmpleadoTarget)}
        empleadoId={
          quickEmpleadoTarget ? getEntityId(quickEmpleadoTarget) : null
        }
        initialEmpleado={quickEmpleadoTarget}
        onClose={() => setQuickEmpleadoTarget(null)}
        onAssign={(emp) => {
          setQuickEmpleadoTarget(null);
          setEntregaModalState({ empleadoPreseleccionado: emp });
        }}
        onReturnAsignacion={(payload) => {
          setQuickEmpleadoTarget(null);
          setDevolucionModalState(payload);
        }}
        onOpenPdf={(payload) => {
          setQuickEmpleadoTarget(null);
          setPdfModalState(payload);
        }}
        onQuickViewBien={(bienObj) => {
          setQuickEmpleadoTarget(null);
          setQuickBienTarget(bienObj);
        }}
      />

      <ModalEntregaPatrimonial
        open={Boolean(entregaModalState)}
        onClose={() => setEntregaModalState(null)}
        bienPreseleccionado={entregaModalState?.bienPreseleccionado ?? null}
        empleadoPreseleccionado={
          entregaModalState?.empleadoPreseleccionado ?? null
        }
        oficinaPreseleccionada={
          entregaModalState?.oficinaPreseleccionada ?? null
        }
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionModalState?.asignacion)}
        onClose={() => setDevolucionModalState(null)}
        asignacion={devolucionModalState?.asignacion ?? null}
        bien={devolucionModalState?.bien ?? null}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalState)}
        onClose={() => setPdfModalState(null)}
        remitoId={pdfModalState?.remitoId ?? null}
        asignacion={pdfModalState?.asignacion ?? null}
        movimiento={pdfModalState?.movimiento ?? null}
        bien={pdfModalState?.bien ?? null}
        tipoOperacion={pdfModalState?.tipoOperacion ?? ""}
      />

      <EasyEmpleadoModal
        open={empleadoModalOpen}
        onClose={() => setEmpleadoModalOpen(false)}
        onCreated={(created) => {
          const searchTerm = String(
            created?.dni || created?.apellido || created?.nombre || "",
          ).trim();
          if (searchTerm.length >= 2) {
            setSelectedScope("empleados");
            setSearchInput(searchTerm);
            setDebouncedQuery(searchTerm);
            setSearchPage(1);
          }
        }}
      />
    </div>
  );
}
