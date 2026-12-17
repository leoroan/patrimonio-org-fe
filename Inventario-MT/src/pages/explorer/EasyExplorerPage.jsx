// Explorador guiado en cascada bajo demanda: Edificio -> Oficinas y ubicaciones -> Responsable, personal adscripto y bienes.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  keepPreviousData,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  adscripcionEmpleadoService,
  asignacionService,
  bienService,
  categoriaBienService,
  depositoService,
  direccionService,
  edificioService,
  empleadoService,
  oficinaService,
  responsabilidadOficinaService,
  ubicacionService,
} from "@/services";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
  ModalTraspasoResponsable,
} from "@/features/comprobantes";
import { normalizeCollection } from "@/features/ui-mode";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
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
  matchesCategoriaFilter,
  sortBienesClientSide,
} from "@/components/base/categoriaFilterUtils";
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import BienResultCard from "@/components/Explorer/BienResultCard";
import EasyInfraestructuraModal from "@/components/Explorer/EasyInfraestructuraModal";
import EmpleadoQuickModal from "@/components/Explorer/EmpleadoQuickModal";
import EspacioInsumosSection from "@/components/Explorer/EspacioInsumosSection";
import { confirmDelete, showError, showSuccess } from "@/utils/alerts";
import {
  CardListSkeleton,
  FetchingBadge,
  GridCardsSkeleton,
  InlineTextSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatEmpleadoDisplay,
  isVigenteRecord,
  resolveResponsableEfectivoOficina,
  selectReferenteDireccion,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";

const EDIFICIOS_INIT_PARAMS = Object.freeze({ page: 1, limit: 50 });
const MAX_HYDRATED_ADSCRIPTOS = 20;
const MAX_ADSCRIPTO_BIENES = 20;

function EmpleadoAdscriptoCard({
  adscripcion,
  empleado,
  empleadoIdStr,
  isLoadingEmpleado,
  categoriaMap,
  canVerAsignacion,
  canVerBien,
  canCrearAsignacion,
  canEditarAsignacion,
  onOpenEmpleadoDetail,
  onAssignToEmpleado,
  onReturnAsignacion,
  onQuickViewBien,
  onOpenPdf,
}) {
  const [expanded, setExpanded] = useState(false);

  const empDisplay = formatEmpleadoDisplay(empleado, empleadoIdStr);
  const cargoOFuncion = String(
    adscripcion.funcion ??
      adscripcion.cargo ??
      empleado?.cargo ??
      empleado?.puesto ??
      "",
  ).trim();
  const fechaDesde = formatDateValue(
    adscripcion.fechaDesde ?? adscripcion.fecha_desde ?? adscripcion.createdAt,
  );

  // Carga bajo demanda de bienes a cargo del empleado solo al expandir.
  const asignacionesEmpQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-empleado", empleadoIdStr),
    queryFn: ({ signal }) =>
      asignacionService.getPorEmpleado(empleadoIdStr, { signal }),
    enabled: Boolean(expanded && empleadoIdStr && canVerAsignacion),
    staleTime: 1000 * 60 * 2,
  });

  const asignacionesVigentes = useMemo(() => {
    if (!expanded) return [];
    const { items } = normalizeCollection(asignacionesEmpQuery.data);
    return items.filter((item) => isVigenteRecord(item));
  }, [expanded, asignacionesEmpQuery.data]);

  const visibleAsignaciones = useMemo(
    () => asignacionesVigentes.slice(0, MAX_ADSCRIPTO_BIENES),
    [asignacionesVigentes],
  );

  const missingBienIds = useMemo(() => {
    if (!expanded || !canVerBien) return [];
    const ids = new Set();
    for (const asig of visibleAsignaciones) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [expanded, visibleAsignaciones, canVerBien]);

  const hydratedBienesQueries = useQueries({
    queries: missingBienIds.map((bId) => ({
      queryKey: queryKeys.detail("bien", bId),
      queryFn: ({ signal }) => bienService.getById(bId, { signal }),
      enabled: Boolean(expanded && bId && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const hydratedBienMap = useMemo(() => {
    const map = new Map();
    missingBienIds.forEach((bId, index) => {
      const entity = unwrapEntity(hydratedBienesQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingBienIds, hydratedBienesQueries]);

  const empleadoTarget = empleado || (empleadoIdStr ? { id: empleadoIdStr } : null);

  return (
    <div className="rounded border border-outline-variant bg-surface-container-low p-3">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-xs font-semibold text-on-surface wrap-break-words">
            {isLoadingEmpleado ? (
              <InlineTextSkeleton widthClass="w-44" className="block h-4" />
            ) : (
              empDisplay.title
            )}
          </p>
          {(empDisplay.subtitle || cargoOFuncion) && (
            <p className="text-[11px] text-on-surface-variant wrap-break-words">
              {[cargoOFuncion, empDisplay.subtitle].filter(Boolean).join(" · ")}
            </p>
          )}
          {fechaDesde && (
            <p className="text-[11px] text-on-surface-variant tabular-nums">
              Adscripto desde: {fechaDesde}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canVerAsignacion && empleadoIdStr && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-ring ${
                expanded
                  ? "border-primary bg-primary-container text-primary"
                  : "border-outline bg-surface text-on-surface hover:bg-surface-container"
              }`}
            >
              <i
                className={`bi ${expanded ? "bi-chevron-up" : "bi-box-seam"}`}
                aria-hidden="true"
              />
              <span>{expanded ? "Ocultar bienes" : "Ver bienes a cargo"}</span>
            </button>
          )}

          {empleadoTarget && (
            <button
              type="button"
              onClick={() => onOpenEmpleadoDetail(empleadoTarget)}
              className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <i className="bi bi-person-vcard" aria-hidden="true" />
              <span>Detalle</span>
            </button>
          )}

          {canCrearAsignacion && empleadoTarget && (
            <button
              type="button"
              onClick={() => onAssignToEmpleado(empleadoTarget)}
              className="inline-flex h-8 items-center gap-1 rounded bg-primary px-2.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
            >
              <i className="bi bi-plus-circle" aria-hidden="true" />
              <span>Asignar bien</span>
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2 border-t border-outline-variant pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-on-surface-variant">
              Bienes bajo custodia personal de este empleado (trabaja en esta
              oficina)
            </p>
            {asignacionesEmpQuery.isFetching &&
              !asignacionesEmpQuery.isLoading && <FetchingBadge />}
          </div>

          {asignacionesEmpQuery.isLoading ? (
            <CardListSkeleton
              count={2}
              variant="compact"
              label="Consultando bienes a cargo del empleado..."
            />
          ) : asignacionesEmpQuery.error ? (
            <ErrorMessage
              message={extractErrorMessage(asignacionesEmpQuery.error)}
            />
          ) : visibleAsignaciones.length === 0 ? (
            <p className="rounded border border-outline-variant bg-surface p-2.5 text-xs text-on-surface-variant">
              Este empleado no posee bienes bajo custodia vigente en este
              momento.
            </p>
          ) : (
            <div className="space-y-2">
              {visibleAsignaciones.map((asig) => {
                const asigId = String(getEntityId(asig) ?? "");
                const rawBienId =
                  asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
                const bienIdStr =
                  rawBienId !== "" && rawBienId != null
                    ? String(rawBienId)
                    : "";
                const bienObj =
                  (bienIdStr && hydratedBienMap.get(bienIdStr)) ||
                  asig.bien || {
                    id: rawBienId,
                    estado: "ASIGNADO",
                  };
                const asigConEmpleado = asig.empleado
                  ? asig
                  : { ...asig, empleado: empleadoTarget };

                return (
                  <div
                    key={asigId || bienIdStr}
                    className="space-y-1.5"
                  >
                    <BienResultCard
                      bien={bienObj}
                      categoriaLabel={formatCategoriaLabel(
                        bienObj,
                        categoriaMap,
                      )}
                      contextBadge={
                        <span className="inline-flex items-center gap-1 rounded border border-outline bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface">
                          <i
                            className="bi bi-person-check text-primary"
                            aria-hidden="true"
                          />
                          <span>Asignado a este empleado (trabaja aquí)</span>
                        </span>
                      }
                      custodiaText={`Asignado desde ${formatDateValue(
                        asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt,
                      )}`}
                      canAssign={false}
                      canReturn={canEditarAsignacion}
                      onReturn={() =>
                        onReturnAsignacion({
                          asignacion: asigConEmpleado,
                          bien: bienObj,
                        })
                      }
                      onQuickView={() => onQuickViewBien(bienObj)}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdf({
                            asignacion: asigConEmpleado,
                            remitoId:
                              asig.remitoId ?? asig.remito_id ?? null,
                            bien: bienObj,
                            tipoOperacion: "ASIGNACION",
                          })
                        }
                        className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                      >
                        <i
                          className="bi bi-file-earmark-pdf text-error"
                          aria-hidden="true"
                        />
                        <span>Ver comprobante PDF de asignación</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {asignacionesVigentes.length > MAX_ADSCRIPTO_BIENES && (
                <p className="text-[11px] text-on-surface-variant">
                  Mostrando los primeros {MAX_ADSCRIPTO_BIENES} de{" "}
                  {asignacionesVigentes.length} bienes. Abrí &quot;Detalle&quot;
                  o el legajo para ver el listado completo.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Component() {
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const paramEdificioId = searchParams.get("edificioId") || "";
  const paramUbicacionId = searchParams.get("ubicacionId") || "";
  const paramOficinaId = searchParams.get("oficinaId") || "";
  const bienesPage = Math.max(1, Number(searchParams.get("page") || 1));

  const [edificioFilter, setEdificioFilter] = useState("");
  const [espacioFilter, setEspacioFilter] = useState("");
  const [tipoEspacioFilter, setTipoEspacioFilter] = useState("TODOS");
  const [espacioPage, setEspacioPage] = useState(1);
  const [espacioLimit, setEspacioLimit] = useState(9);
  const [spaceSelectTick, setSpaceSelectTick] = useState(0);
  const [bienesSearchInput, setBienesSearchInput] = useState("");
  const [debouncedBienesSearch, setDebouncedBienesSearch] = useState("");
  const [bienesCategoriaFilter, setBienesCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });
  const [bienesOrder, setBienesOrder] = useState("numeroPatrimonio");
  const [bienesDirection, setBienesDirection] = useState("ASC");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBienesSearch(bienesSearchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [bienesSearchInput]);

  // Estados de modales operativos bajo demanda.
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [traspasoModalOpen, setTraspasoModalOpen] = useState(false);
  const [quickBienTarget, setQuickBienTarget] = useState(null);
  const [quickEmpleadoTarget, setQuickEmpleadoTarget] = useState(null);
  const [resolvingReturnBienId, setResolvingReturnBienId] = useState("");
  const [infraModalState, setInfraModalState] = useState(null);
  const [deletingKey, setDeletingKey] = useState("");

  const canVerEdificio = can(permiso(ACCIONES.VER, RECURSOS.EDIFICIO));
  const canCrearEdificio = can(permiso(ACCIONES.CREAR, RECURSOS.EDIFICIO));
  const canEditarEdificio = can(permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO));
  const canBorrarEdificio = can(permiso(ACCIONES.BORRAR, RECURSOS.EDIFICIO));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const canCrearUbicacion = can(permiso(ACCIONES.CREAR, RECURSOS.UBICACION));
  const canEditarUbicacion = can(permiso(ACCIONES.EDITAR, RECURSOS.UBICACION));
  const canBorrarUbicacion = can(permiso(ACCIONES.BORRAR, RECURSOS.UBICACION));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canCrearOficina = can(permiso(ACCIONES.CREAR, RECURSOS.OFICINA));
  const canEditarOficina = can(permiso(ACCIONES.EDITAR, RECURSOS.OFICINA));
  const canBorrarOficina = can(permiso(ACCIONES.BORRAR, RECURSOS.OFICINA));
  const canVerDeposito = can(permiso(ACCIONES.VER, RECURSOS.DEPOSITO));
  const canCrearDeposito = can(permiso(ACCIONES.CREAR, RECURSOS.DEPOSITO));
  const canEditarDeposito = can(permiso(ACCIONES.EDITAR, RECURSOS.DEPOSITO));
  const canBorrarDeposito = can(permiso(ACCIONES.BORRAR, RECURSOS.DEPOSITO));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));
  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerAdscripcion = can(
    permiso(ACCIONES.VER, RECURSOS.ADSCRIPCION_EMPLEADO),
  );
  const canVerResponsabilidad = can(
    permiso(ACCIONES.VER, RECURSOS.RESPONSABILIDAD_OFICINA),
  );
  const canTraspasarResponsabilidad = can(
    permiso(ACCIONES.EDITAR, RECURSOS.RESPONSABILIDAD_OFICINA),
  );
  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(
    permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION),
  );

  // Si se llega por enlace directo con oficinaId pero sin edificioId, resuelve la oficina puntual.
  const deepOficinaQuery = useQuery({
    queryKey: queryKeys.detail("oficina", paramOficinaId),
    queryFn: ({ signal }) =>
      oficinaService.getById(paramOficinaId, { signal }),
    enabled: Boolean(paramOficinaId && !paramEdificioId && canVerOficina),
  });

  const deepOficina = useMemo(
    () => unwrapEntity(deepOficinaQuery.data),
    [deepOficinaQuery.data],
  );

  const effectiveEdificioId =
    paramEdificioId ||
    String(
      deepOficina?.edificioId ??
        deepOficina?.edificio_id ??
        getEntityId(deepOficina?.edificio) ??
        deepOficina?.ubicacion?.edificioId ??
        getEntityId(deepOficina?.ubicacion?.edificio) ??
        "",
    );

  // Paso 1: Lista liviana de edificios activos (1 petición inicial).
  const edificiosQuery = useQuery({
    queryKey: queryKeys.list("edificio", EDIFICIOS_INIT_PARAMS, "getActivos"),
    queryFn: ({ signal }) =>
      edificioService.getActivos(EDIFICIOS_INIT_PARAMS, { signal }),
    enabled: canVerEdificio,
  });

  const edificiosList = useMemo(() => {
    const { items } = normalizeCollection(edificiosQuery.data);
    const normalizeSearch = (val) =>
      String(val ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = normalizeSearch(edificioFilter.trim());
    if (!q) return items;
    return items.filter((ed) => {
      const text = normalizeSearch(
        [
          ed.nombre,
          ed.codigo,
          ed.domicilio,
          ed.direccion,
          ed.calle,
          ed.localidad,
          ed.provincia,
        ]
          .filter(Boolean)
          .join(" "),
      );
      return text.includes(q);
    });
  }, [edificiosQuery.data, edificioFilter]);

  const selectedEdificio = useMemo(() => {
    if (!effectiveEdificioId) return null;
    const { items } = normalizeCollection(edificiosQuery.data);
    return (
      items.find(
        (ed) => String(getEntityId(ed)) === String(effectiveEdificioId),
      ) ?? null
    );
  }, [edificiosQuery.data, effectiveEdificioId]);

  // Paso 2: Estructura interna del edificio seleccionado (solo al elegir sede).
  const ubicacionesParams = useMemo(
    () => ({ edificioId: effectiveEdificioId, activo: true, noPagination: true }),
    [effectiveEdificioId],
  );
  const oficinasParams = useMemo(
    () => ({ edificioId: effectiveEdificioId, activo: true, noPagination: true }),
    [effectiveEdificioId],
  );
  const depositosParams = useMemo(
    () => ({ edificioId: effectiveEdificioId, activo: true, noPagination: true }),
    [effectiveEdificioId],
  );

  const ubicacionesEdificioQuery = useQuery({
    queryKey: queryKeys.list("ubicacion", ubicacionesParams),
    queryFn: ({ signal }) =>
      ubicacionService.getAll(ubicacionesParams, { signal }),
    enabled: Boolean(effectiveEdificioId && canVerUbicacion),
  });

  const oficinasEdificioQuery = useQuery({
    queryKey: queryKeys.list("oficina", oficinasParams),
    queryFn: ({ signal }) =>
      oficinaService.getAll(oficinasParams, { signal }),
    enabled: Boolean(effectiveEdificioId && canVerOficina),
  });

  const depositosEdificioQuery = useQuery({
    queryKey: queryKeys.list("deposito", depositosParams),
    queryFn: ({ signal }) =>
      depositoService.getAll(depositosParams, { signal }),
    enabled: Boolean(effectiveEdificioId && canVerDeposito),
  });

  const direccionesQuery = useQuery({
    queryKey: queryKeys.list("direccion", { noPagination: true }),
    queryFn: ({ signal }) =>
      direccionService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean(effectiveEdificioId && canVerDireccion),
    staleTime: 1000 * 60 * 5,
  });

  const direccionMap = useMemo(() => {
    const map = new Map();
    const { items } = normalizeCollection(direccionesQuery.data);
    for (const d of items) {
      const id = getEntityId(d);
      if (id !== "" && id != null) map.set(String(id), d);
    }
    return map;
  }, [direccionesQuery.data]);

  const estructuraFallbackQuery = useQuery({
    queryKey: queryKeys.custom(
      "edificio",
      "estructura",
      String(effectiveEdificioId),
    ),
    queryFn: ({ signal }) =>
      edificioService.getEstructura(effectiveEdificioId, { signal }),
    enabled: Boolean(
      effectiveEdificioId &&
        canVerEdificio &&
        !canVerUbicacion &&
        !canVerOficina &&
        !canVerDeposito,
    ),
  });

  const { ubicacionesSede, oficinasSede, espaciosSede } = useMemo(() => {
    const estructuraEntity = unwrapEntity(estructuraFallbackQuery.data);

    const rawUbicaciones = canVerUbicacion
      ? normalizeCollection(ubicacionesEdificioQuery.data).items
      : Array.isArray(estructuraEntity?.ubicaciones)
        ? estructuraEntity.ubicaciones
        : [];

    const ubicacionesFiltradas = rawUbicaciones.filter(
      (u) =>
        u.edificioId == null ||
        String(u.edificioId) === String(effectiveEdificioId),
    );

    const ubicacionMap = new Map();
    for (const u of ubicacionesFiltradas) {
      ubicacionMap.set(String(getEntityId(u)), u);
    }

    const rawOficinas = canVerOficina
      ? normalizeCollection(oficinasEdificioQuery.data).items
      : Array.isArray(estructuraEntity?.oficinas)
        ? estructuraEntity.oficinas
        : [];

    const oficinasFiltradas = rawOficinas.filter((ofi) => {
      const ofiEdificioId =
        ofi.edificioId ??
        ofi.edificio_id ??
        getEntityId(ofi.edificio) ??
        ofi.ubicacion?.edificioId ??
        getEntityId(ofi.ubicacion?.edificio);
      if (ofiEdificioId != null && ofiEdificioId !== "") {
        return String(ofiEdificioId) === String(effectiveEdificioId);
      }
      const ofiUbicacionId =
        ofi.ubicacionId ?? ofi.ubicacion_id ?? getEntityId(ofi.ubicacion);
      if (
        ubicacionMap.size > 0 &&
        ofiUbicacionId != null &&
        ofiUbicacionId !== ""
      ) {
        return ubicacionMap.has(String(ofiUbicacionId));
      }
      return true;
    });

    const rawDepositos = canVerDeposito
      ? normalizeCollection(depositosEdificioQuery.data).items
      : Array.isArray(estructuraEntity?.depositos)
        ? estructuraEntity.depositos
        : [];

    const depositosFiltrados = rawDepositos.filter((dep) => {
      const depEdificioId =
        dep.edificioId ??
        dep.edificio_id ??
        getEntityId(dep.edificio) ??
        dep.ubicacion?.edificioId ??
        getEntityId(dep.ubicacion?.edificio);
      if (depEdificioId != null && depEdificioId !== "") {
        return String(depEdificioId) === String(effectiveEdificioId);
      }
      const depUbicacionId =
        dep.ubicacionId ?? dep.ubicacion_id ?? getEntityId(dep.ubicacion);
      if (
        ubicacionMap.size > 0 &&
        depUbicacionId != null &&
        depUbicacionId !== ""
      ) {
        return ubicacionMap.has(String(depUbicacionId));
      }
      return true;
    });

    const ubicacionesCubiertasPorEntidad = new Set();
    const espacios = [];

    for (const ofi of oficinasFiltradas) {
      const ofiId = String(getEntityId(ofi));
      const ubId = String(
        ofi.ubicacionId ?? ofi.ubicacion_id ?? getEntityId(ofi.ubicacion) ?? "",
      );
      if (ubId) ubicacionesCubiertasPorEntidad.add(ubId);
      const ubObj = ofi.ubicacion || (ubId ? ubicacionMap.get(ubId) : null);
      const pisoValue = ofi.piso ?? ubObj?.piso ?? "";
      const dirId = String(
        ofi.direccionId ?? ofi.direccion_id ?? getEntityId(ofi.direccion) ?? "",
      );
      const dirObj = ofi.direccion?.nombre
        ? ofi.direccion
        : dirId
          ? direccionMap.get(dirId) || null
          : null;
      const ofiEnriched =
        dirObj && !ofi.direccion?.nombre ? { ...ofi, direccion: dirObj } : ofi;

      espacios.push({
        key: `ofi-${ofiId}`,
        kind: "OFICINA",
        kindLabel: "Oficina",
        icon: "bi-door-open",
        oficinaId: ofiId,
        depositoId: "",
        ubicacionId: ubId,
        nombre: ofi.nombre || ubObj?.nombre || `Oficina #${ofiId}`,
        piso: pisoValue ? `Piso ${pisoValue}` : "",
        sublabel: [
          pisoValue ? `Piso ${pisoValue}` : "",
          ofi.codigo ? `Cód. ${ofi.codigo}` : "",
          dirObj?.nombre || "",
          ubObj?.nombre && ubObj.nombre !== ofi.nombre ? ubObj.nombre : "",
        ]
          .filter(Boolean)
          .join(" · "),
        oficina: ofiEnriched,
        deposito: null,
        ubicacion: ubObj,
      });
    }

    for (const dep of depositosFiltrados) {
      const depId = String(getEntityId(dep));
      const ubId = String(
        dep.ubicacionId ?? dep.ubicacion_id ?? getEntityId(dep.ubicacion) ?? "",
      );
      if (ubId) ubicacionesCubiertasPorEntidad.add(ubId);
      const ubObj = dep.ubicacion || (ubId ? ubicacionMap.get(ubId) : null);

      espacios.push({
        key: `dep-${depId}`,
        kind: "DEPOSITO",
        kindLabel: "Depósito",
        icon: "bi-archive",
        oficinaId: "",
        depositoId: depId,
        ubicacionId: ubId,
        nombre: dep.nombre || ubObj?.nombre || `Depósito #${depId}`,
        piso: ubObj?.piso ? `Piso ${ubObj.piso}` : "",
        sublabel: [
          dep.codigo ? `Cód. ${dep.codigo}` : "",
          ubObj?.piso ? `Piso ${ubObj.piso}` : "",
          dep.descripcion || "",
        ]
          .filter(Boolean)
          .join(" · "),
        oficina: null,
        deposito: dep,
        ubicacion: ubObj,
      });
    }

    for (const ub of ubicacionesFiltradas) {
      const ubId = String(getEntityId(ub));
      if (!ubId || ubicacionesCubiertasPorEntidad.has(ubId)) continue;
      const tipo = String(ub.tipo || "EDIFICIO").toUpperCase();
      const isDeposito = tipo === "DEPOSITO";
      const isEspacioComun = tipo === "EDIFICIO";

      espacios.push({
        key: `ub-${ubId}`,
        kind: isDeposito ? "DEPOSITO" : "UBICACION",
        kindLabel: isDeposito
          ? "Depósito"
          : isEspacioComun
            ? "Espacio común"
            : "Espacio",
        icon: isDeposito ? "bi-archive" : "bi-geo-alt",
        oficinaId: "",
        depositoId: "",
        ubicacionId: ubId,
        nombre: ub.nombre || `Espacio #${ubId}`,
        piso: ub.piso ? `Piso ${ub.piso}` : "",
        sublabel: [
          ub.piso ? `Piso ${ub.piso}` : "",
          ub.sector ? `Sector ${ub.sector}` : "",
          ub.codigo ? `Cód. ${ub.codigo}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        oficina: null,
        deposito: null,
        ubicacion: ub,
      });
    }

    espacios.sort((a, b) =>
      String(a.nombre).localeCompare(String(b.nombre), "es"),
    );

    return {
      ubicacionesSede: ubicacionesFiltradas,
      oficinasSede: oficinasFiltradas,
      espaciosSede: espacios,
    };
  }, [
    canVerUbicacion,
    canVerOficina,
    canVerDeposito,
    ubicacionesEdificioQuery.data,
    oficinasEdificioQuery.data,
    depositosEdificioQuery.data,
    estructuraFallbackQuery.data,
    effectiveEdificioId,
    direccionMap,
  ]);

  const espaciosFiltrados = useMemo(() => {
    const q = espacioFilter.trim().toLowerCase();
    return espaciosSede.filter((esp) => {
      if (tipoEspacioFilter === "OFICINAS" && esp.kind !== "OFICINA") {
        return false;
      }
      if (tipoEspacioFilter === "OTROS" && esp.kind === "OFICINA") {
        return false;
      }
      if (!q) return true;
      const text = [esp.nombre, esp.sublabel, esp.kindLabel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(q);
    });
  }, [espaciosSede, espacioFilter, tipoEspacioFilter]);

  const selectedOficina = useMemo(() => {
    if (paramOficinaId) {
      return (
        oficinasSede.find(
          (ofi) => String(getEntityId(ofi)) === String(paramOficinaId),
        ) ||
        (deepOficina &&
        String(getEntityId(deepOficina)) === String(paramOficinaId)
          ? deepOficina
          : null)
      );
    }
    if (paramUbicacionId) {
      return (
        oficinasSede.find(
          (ofi) =>
            String(
              ofi.ubicacionId ??
                ofi.ubicacion_id ??
                getEntityId(ofi.ubicacion) ??
                "",
            ) === String(paramUbicacionId),
        ) ?? null
      );
    }
    return null;
  }, [paramOficinaId, paramUbicacionId, oficinasSede, deepOficina]);

  const effectiveOficinaId = selectedOficina
    ? String(getEntityId(selectedOficina))
    : paramOficinaId;

  const effectiveUbicacionId =
    paramUbicacionId ||
    String(
      selectedOficina?.ubicacionId ??
        selectedOficina?.ubicacion_id ??
        getEntityId(selectedOficina?.ubicacion) ??
        "",
    );

  const selectedUbicacion = useMemo(() => {
    if (!effectiveUbicacionId) return null;
    return (
      ubicacionesSede.find(
        (u) => String(getEntityId(u)) === String(effectiveUbicacionId),
      ) ||
      selectedOficina?.ubicacion ||
      null
    );
  }, [effectiveUbicacionId, ubicacionesSede, selectedOficina]);

  const isOficinaSelected = Boolean(effectiveOficinaId);
  const hasSelectedSpace = Boolean(effectiveOficinaId || effectiveUbicacionId);

  const categoriasQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean(hasSelectedSpace && canVerBien && canVerCategoria),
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

  // Paso 3A: Responsable vigente de la oficina (Jefatura / Firma institucional).
  const responsabilidadesQuery = useQuery({
    queryKey: queryKeys.custom(
      "responsabilidadoficina",
      "por-oficina",
      String(effectiveOficinaId),
    ),
    queryFn: ({ signal }) =>
      responsabilidadOficinaService.getPorOficina(effectiveOficinaId, {
        signal,
      }),
    enabled: Boolean(effectiveOficinaId && canVerResponsabilidad),
  });

  const responsablesVigentes = useMemo(() => {
    const { items } = normalizeCollection(responsabilidadesQuery.data);
    return items.filter((item) => isVigenteRecord(item));
  }, [responsabilidadesQuery.data]);

  const missingRespEmpIds = useMemo(() => {
    if (!canVerEmpleado) return [];
    const ids = new Set();
    for (const resp of responsablesVigentes) {
      if (resp?.empleado?.nombre || resp?.empleado?.apellido) continue;
      const empId =
        resp?.empleadoId ?? resp?.empleado_id ?? getEntityId(resp?.empleado);
      const strId = empId !== "" && empId != null ? String(empId) : "";
      if (strId) ids.add(strId);
    }
    return Array.from(ids);
  }, [responsablesVigentes, canVerEmpleado]);

  const hydratedRespEmpQueries = useQueries({
    queries: missingRespEmpIds.map((empId) => ({
      queryKey: queryKeys.detail("empleado", empId),
      queryFn: ({ signal }) => empleadoService.getById(empId, { signal }),
      enabled: Boolean(empId && canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const respEmpLookup = useMemo(() => {
    const map = new Map();
    missingRespEmpIds.forEach((empId, index) => {
      const entity = unwrapEntity(hydratedRespEmpQueries[index]?.data);
      if (entity) map.set(empId, entity);
    });
    return map;
  }, [missingRespEmpIds, hydratedRespEmpQueries]);

  const loadingRespEmpIds = useMemo(() => {
    const set = new Set();
    missingRespEmpIds.forEach((empId, index) => {
      if (hydratedRespEmpQueries[index]?.isLoading) {
        set.add(empId);
      }
    });
    return set;
  }, [missingRespEmpIds, hydratedRespEmpQueries]);

  const responsablesVigentesHidratados = useMemo(
    () =>
      responsablesVigentes.map((resp) => {
        if (resp?.empleado?.nombre || resp?.empleado?.apellido) return resp;
        const empId =
          resp?.empleadoId ?? resp?.empleado_id ?? getEntityId(resp?.empleado);
        const empIdStr = empId !== "" && empId != null ? String(empId) : "";
        const hydratedEmp = empIdStr ? respEmpLookup.get(empIdStr) : null;
        return hydratedEmp ? { ...resp, empleado: hydratedEmp } : resp;
      }),
    [responsablesVigentes, respEmpLookup],
  );

  const responsableHidratado = responsablesVigentesHidratados[0] ?? null;

  // Fallback institucional: preferir responsableEfectivo del backend cuando viene poblado;
  // si no está poblado, consultar adscripciones vigentes de la Dirección como respaldo.
  const oficinaDireccionId = useMemo(() => {
    const raw =
      selectedOficina?.direccionId ??
      selectedOficina?.direccion_id ??
      getEntityId(selectedOficina?.direccion);
    return raw !== "" && raw != null ? String(raw) : "";
  }, [selectedOficina]);

  const backendResponsableEfectivo = useMemo(
    () => resolveResponsableEfectivoOficina(selectedOficina),
    [selectedOficina],
  );

  const hasBackendResponsableEfectivo = Boolean(backendResponsableEfectivo);

  const shouldFetchDireccionReferente = Boolean(
    isOficinaSelected &&
      oficinaDireccionId &&
      canVerResponsabilidad &&
      canVerAdscripcion &&
      !hasBackendResponsableEfectivo &&
      !responsabilidadesQuery.isLoading &&
      !responsabilidadesQuery.error &&
      responsablesVigentes.length === 0,
  );

  const adscriptosDireccionQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "vigentes", {
      direccionId: oficinaDireccionId,
    }),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(
        { direccionId: oficinaDireccionId },
        { signal },
      ),
    enabled: shouldFetchDireccionReferente,
    staleTime: 1000 * 60 * 2,
  });

  const referenteDireccion = useMemo(() => {
    if (
      responsablesVigentes.length === 0 &&
      backendResponsableEfectivo?.origen === "DIRECCION" &&
      backendResponsableEfectivo.empleado
    ) {
      return {
        id: backendResponsableEfectivo.adscripcionDirectorId,
        empleadoId: backendResponsableEfectivo.empleadoId,
        empleado: backendResponsableEfectivo.empleado,
        cargo: backendResponsableEfectivo.cargoResponsabilidad || "Director/a",
        direccion: selectedOficina?.direccion ?? null,
      };
    }
    if (!shouldFetchDireccionReferente) return null;
    const { items } = normalizeCollection(adscriptosDireccionQuery.data);
    return selectReferenteDireccion(items, oficinaDireccionId);
  }, [
    responsablesVigentes.length,
    backendResponsableEfectivo,
    selectedOficina,
    shouldFetchDireccionReferente,
    adscriptosDireccionQuery.data,
    oficinaDireccionId,
  ]);

  const refDirEmpId = referenteDireccion
    ? (referenteDireccion.empleadoId ??
        referenteDireccion.empleado_id ??
        getEntityId(referenteDireccion.empleado))
    : null;
  const refDirEmpIdStr =
    refDirEmpId !== "" && refDirEmpId != null ? String(refDirEmpId) : "";
  const needsRefDirEmpHydration = Boolean(
    refDirEmpIdStr &&
      canVerEmpleado &&
      !(
        referenteDireccion?.empleado?.nombre ||
        referenteDireccion?.empleado?.apellido
      ),
  );

  const referenteDireccionEmpleadoQuery = useQuery({
    queryKey: queryKeys.detail("empleado", refDirEmpIdStr),
    queryFn: ({ signal }) =>
      empleadoService.getById(refDirEmpIdStr, { signal }),
    enabled: needsRefDirEmpHydration,
    staleTime: 1000 * 60 * 5,
  });

  const referenteDireccionHidratado = useMemo(() => {
    if (!referenteDireccion) return null;
    const hydratedEmp = unwrapEntity(referenteDireccionEmpleadoQuery.data);
    if (
      hydratedEmp &&
      !(
        referenteDireccion.empleado?.nombre ||
        referenteDireccion.empleado?.apellido
      )
    ) {
      return { ...referenteDireccion, empleado: hydratedEmp };
    }
    return referenteDireccion;
  }, [referenteDireccion, referenteDireccionEmpleadoQuery.data]);

  // Paso 3B (Oficina): Asignaciones vigentes con custodia institucional de la oficina.
  const asignacionesOficinaParams = useMemo(
    () => ({
      oficinaId: effectiveOficinaId,
      noPagination: true,
    }),
    [effectiveOficinaId],
  );

  const asignacionesOficinaQuery = useQuery({
    queryKey: queryKeys.list("asignacion", asignacionesOficinaParams),
    queryFn: ({ signal }) =>
      asignacionService.getAll(asignacionesOficinaParams, { signal }),
    enabled: Boolean(effectiveOficinaId && canVerAsignacion),
  });

  const asignacionesOficinaVigentes = useMemo(() => {
    const { items } = normalizeCollection(asignacionesOficinaQuery.data);
    return items.filter((item) => {
      if (!isVigenteRecord(item)) return false;
      const targetOfiId =
        item.oficinaId ?? item.oficina_id ?? getEntityId(item.oficina);
      return String(targetOfiId ?? "") === String(effectiveOficinaId);
    });
  }, [asignacionesOficinaQuery.data, effectiveOficinaId]);

  const missingOficinaBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const asig of asignacionesOficinaVigentes) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      const strId = bId !== "" && bId != null ? String(bId) : "";
      if (strId) ids.add(strId);
    }
    return Array.from(ids);
  }, [asignacionesOficinaVigentes, canVerBien]);

  const hydratedOficinaBienesQueries = useQueries({
    queries: missingOficinaBienIds.map((bId) => ({
      queryKey: queryKeys.detail("bien", bId),
      queryFn: ({ signal }) => bienService.getById(bId, { signal }),
      enabled: Boolean(bId && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const oficinaBienesLookup = useMemo(() => {
    const map = new Map();
    missingOficinaBienIds.forEach((bId, index) => {
      const entity = unwrapEntity(hydratedOficinaBienesQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingOficinaBienIds, hydratedOficinaBienesQueries]);

  const asignacionesOficinaEnriquecidas = useMemo(
    () =>
      asignacionesOficinaVigentes.map((asig) => {
        const bienId =
          asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
        const bienIdStr =
          bienId !== "" && bienId != null ? String(bienId) : "";
        const bienObj =
          (bienIdStr && oficinaBienesLookup.get(bienIdStr)) ||
          asig.bien || {
            id: bienId,
            estado: "ASIGNADO",
          };
        return { asig, bienIdStr, bienObj };
      }),
    [asignacionesOficinaVigentes, oficinaBienesLookup],
  );

  const asignacionesOficinaFiltradas = useMemo(() => {
    const q = bienesSearchInput.trim().toLowerCase();
    const filtered = asignacionesOficinaEnriquecidas.filter(({ bienObj }) => {
      const catId =
        bienObj?.categoriaBienId ??
        bienObj?.categoria_bien_id ??
        getEntityId(bienObj?.categoriaBien) ??
        getEntityId(bienObj?.categoria);
      if (
        !matchesCategoriaFilter(catId, bienesCategoriaFilter, categoriasList)
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        bienObj?.mtEquipo ?? bienObj?.mt_equipo,
        bienObj?.numeroPatrimonio ?? bienObj?.numero_patrimonio,
        bienObj?.numeroSerie ?? bienObj?.numero_serie,
        bienObj?.descripcion ?? bienObj?.nombre,
        bienObj?.marca?.nombre ??
          (typeof bienObj?.marca === "string" ? bienObj.marca : ""),
        bienObj?.modelo?.nombre ??
          (typeof bienObj?.modelo === "string" ? bienObj.modelo : ""),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return sortBienesClientSide(filtered, {
      order: bienesOrder,
      direction: bienesDirection,
      getBien: (entry) => entry.bienObj,
    });
  }, [
    asignacionesOficinaEnriquecidas,
    bienesSearchInput,
    bienesCategoriaFilter,
    categoriasList,
    bienesOrder,
    bienesDirection,
  ]);

  // Paso 3C (Oficina): Personal adscripto vigente en esta oficina.
  const adscripcionesOficinaParams = useMemo(
    () => ({
      oficinaId: effectiveOficinaId,
      noPagination: true,
    }),
    [effectiveOficinaId],
  );

  const adscripcionesOficinaQuery = useQuery({
    queryKey: queryKeys.list("adscripcionempleado", adscripcionesOficinaParams),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getAll(adscripcionesOficinaParams, { signal }),
    enabled: Boolean(effectiveOficinaId && canVerAdscripcion),
  });

  const adscripcionesOficinaVigentes = useMemo(() => {
    const { items } = normalizeCollection(adscripcionesOficinaQuery.data);
    return items.filter((a) => {
      if (!isVigenteRecord(a)) return false;
      const targetOfiId = a.oficinaId ?? a.oficina_id ?? getEntityId(a.oficina);
      return String(targetOfiId ?? "") === String(effectiveOficinaId);
    });
  }, [adscripcionesOficinaQuery.data, effectiveOficinaId]);

  const missingAdscriptoEmpIds = useMemo(() => {
    if (!canVerEmpleado) return [];
    const ids = new Set();
    for (const ads of adscripcionesOficinaVigentes) {
      if (ids.size >= MAX_HYDRATED_ADSCRIPTOS) break;
      if (ads.empleado?.nombre || ads.empleado?.apellido) continue;
      const empId =
        ads.empleadoId ?? ads.empleado_id ?? getEntityId(ads.empleado);
      const strId = empId !== "" && empId != null ? String(empId) : "";
      if (strId) ids.add(strId);
    }
    return Array.from(ids);
  }, [adscripcionesOficinaVigentes, canVerEmpleado]);

  const hydratedAdscriptoEmpQueries = useQueries({
    queries: missingAdscriptoEmpIds.map((empId) => ({
      queryKey: queryKeys.detail("empleado", empId),
      queryFn: ({ signal }) => empleadoService.getById(empId, { signal }),
      enabled: Boolean(empId && canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const adscriptoEmpLookup = useMemo(() => {
    const map = new Map();
    missingAdscriptoEmpIds.forEach((empId, index) => {
      const entity = unwrapEntity(hydratedAdscriptoEmpQueries[index]?.data);
      if (entity) map.set(empId, entity);
    });
    return map;
  }, [missingAdscriptoEmpIds, hydratedAdscriptoEmpQueries]);

  const loadingAdscriptoEmpIds = useMemo(() => {
    const set = new Set();
    missingAdscriptoEmpIds.forEach((empId, index) => {
      if (hydratedAdscriptoEmpQueries[index]?.isLoading) {
        set.add(empId);
      }
    });
    return set;
  }, [missingAdscriptoEmpIds, hydratedAdscriptoEmpQueries]);

  // Paso 3 (Depósito/Ubicación directo):
  // Bienes físicamente ubicados en esta ubicación (paginado limit: 15).
  const bienesFisicosParams = useMemo(
    () => ({
      ubicacionId: effectiveUbicacionId,
      page: bienesPage,
      limit: 15,
      order: bienesOrder,
      direction: bienesDirection,
      ...buildCategoriaFilterParams(bienesCategoriaFilter, categoriasList),
      ...(debouncedBienesSearch
        ? {
            numeroPatrimonio__contains: debouncedBienesSearch,
            mtEquipo__contains: debouncedBienesSearch,
            numeroSerie__contains: debouncedBienesSearch,
            descripcion__contains: debouncedBienesSearch,
          }
        : {}),
    }),
    [
      effectiveUbicacionId,
      bienesPage,
      bienesOrder,
      bienesDirection,
      bienesCategoriaFilter,
      categoriasList,
      debouncedBienesSearch,
    ],
  );

  const shouldFetchBienesFisicos = Boolean(
    effectiveUbicacionId && canVerBien && !isOficinaSelected,
  );

  const bienesFisicosQuery = useQuery({
    queryKey: queryKeys.list("bien", bienesFisicosParams, "getAll"),
    queryFn: ({ signal }) =>
      bienService.getAll(bienesFisicosParams, { signal }),
    enabled: shouldFetchBienesFisicos,
    placeholderData: keepPreviousData,
  });

  const bienesFisicosResult = useMemo(
    () => normalizeCollection(bienesFisicosQuery.data),
    [bienesFisicosQuery.data],
  );

  function resetBienesFilters() {
    setBienesSearchInput("");
    setDebouncedBienesSearch("");
    setBienesCategoriaFilter({ categoriaId: "", subcategoriaId: "" });
  }

  function handleSelectEdificio(edId) {
    setEspacioFilter("");
    setEspacioPage(1);
    resetBienesFilters();
    setSearchParams({ edificioId: String(edId) });
  }

  function handleSelectEspacio(esp) {
    const next = {};
    if (effectiveEdificioId) next.edificioId = String(effectiveEdificioId);
    if (esp.ubicacionId) next.ubicacionId = String(esp.ubicacionId);
    if (esp.oficinaId) next.oficinaId = String(esp.oficinaId);
    resetBienesFilters();
    setSpaceSelectTick((prev) => prev + 1);
    setSearchParams(next);
  }

  function handleBienesPageChange(nextPage) {
    const next = {};
    if (effectiveEdificioId) next.edificioId = String(effectiveEdificioId);
    if (effectiveUbicacionId) next.ubicacionId = String(effectiveUbicacionId);
    if (effectiveOficinaId) next.oficinaId = String(effectiveOficinaId);
    if (nextPage > 1) next.page = String(nextPage);
    setSearchParams(next);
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

  const loadingInterior =
    ubicacionesEdificioQuery.isLoading ||
    oficinasEdificioQuery.isLoading ||
    depositosEdificioQuery.isLoading ||
    estructuraFallbackQuery.isLoading;

  async function handleDeleteEdificio(ed, event) {
    event.stopPropagation();
    const edId = String(getEntityId(ed) ?? "");
    if (!edId || deletingKey) return;

    const ok = await confirmDelete(`el edificio "${ed.nombre || `#${edId}`}"`);
    if (!ok) return;

    setDeletingKey(`ed-${edId}`);
    try {
      await edificioService.remove(edId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.all("edificio") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("oficina") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("deposito") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("ubicacion") }),
      ]);
      if (String(effectiveEdificioId) === edId) {
        setSearchParams({});
      }
      showSuccess("Edificio eliminado");
    } catch (err) {
      showError("No se pudo eliminar el edificio", extractErrorMessage(err));
    } finally {
      setDeletingKey("");
    }
  }

  async function handleDeleteEspacio(esp, event) {
    event.stopPropagation();
    if (deletingKey) return;

    const isOficina = esp.kind === "OFICINA" && Boolean(esp.oficinaId);
    const isDeposito = esp.kind === "DEPOSITO" && Boolean(esp.depositoId);
    const isEspacioComun = esp.kind === "UBICACION" && Boolean(esp.ubicacionId);
    if (!isOficina && !isDeposito && !isEspacioComun) return;

    const entityLabel = isOficina
      ? `la oficina "${esp.nombre}"`
      : isDeposito
        ? `el depósito "${esp.nombre}"`
        : `el espacio común "${esp.nombre}"`;

    const ok = await confirmDelete(entityLabel);
    if (!ok) return;

    setDeletingKey(esp.key);
    try {
      if (isOficina) {
        await oficinaService.remove(esp.oficinaId);
      } else if (isDeposito) {
        await depositoService.remove(esp.depositoId);
      } else {
        await ubicacionService.remove(esp.ubicacionId);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.all("oficina") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("deposito") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("ubicacion") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("edificio") }),
      ]);

      const wasSelected =
        (esp.oficinaId && String(esp.oficinaId) === String(effectiveOficinaId)) ||
        (esp.ubicacionId &&
          String(esp.ubicacionId) === String(effectiveUbicacionId));
      if (wasSelected && effectiveEdificioId) {
        setSearchParams({ edificioId: String(effectiveEdificioId) });
      }

      showSuccess(
        isOficina
          ? "Oficina eliminada"
          : isDeposito
            ? "Depósito eliminado"
            : "Espacio común eliminado",
      );
    } catch (err) {
      showError("No se pudo eliminar el espacio", extractErrorMessage(err));
    } finally {
      setDeletingKey("");
    }
  }

  const tituloEspacioSeleccionado =
    selectedOficina?.nombre ||
    selectedUbicacion?.nombre ||
    (effectiveOficinaId
      ? `Oficina #${effectiveOficinaId}`
      : `Ubicación #${effectiveUbicacionId}`);

  const effectiveOficina =
    selectedOficina ||
    (effectiveOficinaId
      ? { id: effectiveOficinaId, nombre: tituloEspacioSeleccionado }
      : null);

  const espacioTotalPages = Math.max(
    1,
    Math.ceil(espaciosFiltrados.length / espacioLimit),
  );
  const safeEspacioPage = Math.min(espacioPage, espacioTotalPages);
  const espaciosPaginados = useMemo(() => {
    const start = (safeEspacioPage - 1) * espacioLimit;
    return espaciosFiltrados.slice(start, start + espacioLimit);
  }, [espaciosFiltrados, safeEspacioPage, espacioLimit]);

  const step3FocusKey = hasSelectedSpace
    ? `${effectiveOficinaId || ""}:${effectiveUbicacionId || ""}:${spaceSelectTick}`
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil · Exploración guiada"
        title="Edificios y oficinas"
        description="Seleccioná una sede y luego una oficina o depósito para consultar su responsable vigente, personal adscripto y bienes bajo custodia."
        backTo="/facil"
        backLabel="Volver al inicio fácil"
        actions={
          effectiveEdificioId && canVerEdificio ? (
            <Link
              to={`/infraestructura/edificios/${effectiveEdificioId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <i className="bi bi-gear" aria-hidden="true" />
              <span>Administrar estructura del edificio (Modo Clásico)</span>
            </Link>
          ) : null
        }
      />

      {/* Paso 1: Edificios a ancho completo */}
      <SectionCard
        title="1. Elegí un edificio (sede)"
        subtitle="Sedes institucionales activas."
        actions={
          canCrearEdificio ? (
            <button
              type="button"
              onClick={() =>
                setInfraModalState({
                  entityType: "EDIFICIO",
                  mode: "create",
                  initialData: null,
                })
              }
              className="inline-flex h-8 items-center gap-1 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
            >
              <i className="bi bi-plus-lg" aria-hidden="true" />
              <span>Nuevo edificio</span>
            </button>
          ) : null
        }
      >
        {!canVerEdificio && !effectiveEdificioId ? (
          <p className="text-xs text-on-surface-variant">
            Tu cuenta no posee permiso de listado de edificios. Podés abrir una
            oficina directamente desde el buscador de inicio.
          </p>
        ) : (
          <div className="space-y-3">
            {canVerEdificio && (
              <input
                type="search"
                value={edificioFilter}
                onChange={(e) => setEdificioFilter(e.target.value)}
                placeholder="Filtrar sede por nombre, domicilio o localidad..."
                aria-label="Filtrar edificios"
                className="h-9 w-full max-w-md rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
              />
            )}

            {edificiosQuery.isLoading && (
              <GridCardsSkeleton
                count={6}
                label="Cargando sedes y edificios..."
              />
            )}

            {edificiosQuery.error && (
              <ErrorMessage
                message={extractErrorMessage(edificiosQuery.error)}
              />
            )}

            {!edificiosQuery.isLoading &&
              canVerEdificio &&
              edificiosList.length === 0 && (
                <p className="text-xs text-on-surface-variant">
                  No hay edificios activos que coincidan con el filtro.
                </p>
              )}

            {!edificiosQuery.isLoading && edificiosList.length > 0 && (
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {edificiosList.map((ed) => {
                  const edId = String(getEntityId(ed));
                  const isSelected = edId === String(effectiveEdificioId);
                  const direccionText = [
                    ed.domicilio || ed.direccion || ed.calle,
                    ed.localidad,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  const isDeletingEd = deletingKey === `ed-${edId}`;

                  return (
                    <li key={edId}>
                      <div
                        className={`flex h-full items-stretch rounded border transition-colors ${
                          isSelected
                            ? "border-primary bg-primary-container text-primary"
                            : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectEdificio(edId)}
                          className="flex min-w-0 flex-1 items-center gap-3.5 rounded-l p-3 text-left focus-ring"
                        >
                          <span
                            aria-hidden="true"
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl transition-colors ${
                              isSelected
                                ? "bg-primary text-on-primary"
                                : "bg-surface-container text-primary"
                            }`}
                          >
                            <i className="bi bi-building" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs font-semibold wrap-break-words">
                              {ed.nombre || `Edificio #${edId}`}
                            </p>
                            {direccionText && (
                              <p className="text-[11px] text-on-surface-variant wrap-break-words">
                                {direccionText}
                              </p>
                            )}
                          </div>
                          <span
                            aria-hidden="true"
                            className={`bi ${
                              isSelected
                                ? "bi-check-circle-fill"
                                : "bi-chevron-right"
                            } shrink-0 text-xs`}
                          />
                        </button>

                        {(canEditarEdificio || canBorrarEdificio) && (
                          <div className="flex shrink-0 flex-col justify-center gap-1 border-l border-outline-variant/60 px-1.5 py-2">
                            {canEditarEdificio && (
                              <button
                                type="button"
                                disabled={Boolean(deletingKey)}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setInfraModalState({
                                    entityType: "EDIFICIO",
                                    mode: "edit",
                                    initialData: ed,
                                  });
                                }}
                                aria-label={`Editar edificio ${ed.nombre || `#${edId}`}`}
                                title="Editar edificio"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-xs text-on-surface-variant hover:border-outline hover:bg-surface hover:text-on-surface focus-ring disabled:opacity-50"
                              >
                                <i className="bi bi-pencil" aria-hidden="true" />
                              </button>
                            )}
                            {canBorrarEdificio && (
                              <button
                                type="button"
                                disabled={Boolean(deletingKey)}
                                onClick={(event) =>
                                  handleDeleteEdificio(ed, event)
                                }
                                aria-label={`Eliminar edificio ${ed.nombre || `#${edId}`}`}
                                title="Eliminar edificio"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-xs text-on-surface-variant hover:border-error/40 hover:bg-error-container hover:text-error focus-ring disabled:opacity-50"
                              >
                                <i
                                  className={`bi ${isDeletingEd ? "bi-hourglass-split" : "bi-trash"}`}
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </SectionCard>

      {/* Paso 2: Oficinas y espacios a ancho completo */}
      <SectionCard
        title={
          selectedEdificio
            ? `2. Oficinas y espacios en ${selectedEdificio.nombre}`
            : "2. Oficinas y ubicaciones del edificio"
        }
        subtitle={
          effectiveEdificioId
            ? "Hacé clic en una oficina o depósito para inspeccionar su responsable, personal y bienes."
            : "Primero seleccioná un edificio en el paso anterior."
        }
        actions={
          effectiveEdificioId &&
          (canCrearOficina || canCrearDeposito || canCrearUbicacion) ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {canCrearOficina && (
                <button
                  type="button"
                  onClick={() =>
                    setInfraModalState({
                      entityType: "OFICINA",
                      mode: "create",
                      initialData: null,
                    })
                  }
                  className="inline-flex h-8 items-center gap-1 rounded bg-primary px-2.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                  <span>Nueva oficina</span>
                </button>
              )}
              {canCrearDeposito && (
                <button
                  type="button"
                  onClick={() =>
                    setInfraModalState({
                      entityType: "DEPOSITO",
                      mode: "create",
                      initialData: null,
                    })
                  }
                  className="inline-flex h-8 items-center gap-1 rounded border border-primary bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-primary-container focus-ring"
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                  <span>Nuevo depósito</span>
                </button>
              )}
              {canCrearUbicacion && (
                <button
                  type="button"
                  onClick={() =>
                    setInfraModalState({
                      entityType: "ESPACIO_COMUN",
                      mode: "create",
                      initialData: null,
                    })
                  }
                  className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                  <span>Espacio común</span>
                </button>
              )}
            </div>
          ) : null
        }
      >
        {!effectiveEdificioId ? (
          <div className="rounded border border-dashed border-outline bg-surface-container-low px-4 py-8 text-center text-xs text-on-surface-variant">
            Ningún edificio seleccionado todavía. Elegí una sede arriba para
            cargar sus pisos, oficinas y depósitos bajo demanda.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="search"
                value={espacioFilter}
                onChange={(e) => {
                  setEspacioFilter(e.target.value);
                  setEspacioPage(1);
                }}
                placeholder="Filtrar oficina, piso o depósito..."
                aria-label="Filtrar oficinas y ubicaciones"
                className="h-9 min-w-[220px] flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring sm:max-w-md"
              />

              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: "TODOS", label: "Todos" },
                  { id: "OFICINAS", label: "Oficinas" },
                  { id: "OTROS", label: "Depósitos / Otros" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setTipoEspacioFilter(tab.id);
                      setEspacioPage(1);
                    }}
                    className={`h-8 rounded border px-2.5 text-xs font-medium focus-ring ${
                      tipoEspacioFilter === tab.id
                        ? "border-primary bg-primary-container font-semibold text-primary"
                        : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingInterior && (
              <GridCardsSkeleton
                count={6}
                label="Cargando oficinas y ubicaciones..."
              />
            )}

            {(ubicacionesEdificioQuery.error ||
              oficinasEdificioQuery.error ||
              depositosEdificioQuery.error ||
              estructuraFallbackQuery.error) && (
              <ErrorMessage
                message={extractErrorMessage(
                  ubicacionesEdificioQuery.error ||
                    oficinasEdificioQuery.error ||
                    depositosEdificioQuery.error ||
                    estructuraFallbackQuery.error,
                )}
              />
            )}

            {!loadingInterior && espaciosFiltrados.length === 0 && (
              <p className="rounded border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
                No se encontraron oficinas ni ubicaciones activas en esta sede
                con el filtro actual.
              </p>
            )}

            {!loadingInterior && espaciosFiltrados.length > 0 && (
              <>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {espaciosPaginados.map((esp) => {
                    const isActive =
                      (esp.oficinaId &&
                        String(esp.oficinaId) === String(effectiveOficinaId)) ||
                      (!esp.oficinaId &&
                        esp.ubicacionId &&
                        !effectiveOficinaId &&
                        String(esp.ubicacionId) ===
                          String(effectiveUbicacionId));

                    const canEditSpace =
                      (esp.kind === "OFICINA" &&
                        canEditarOficina &&
                        Boolean(esp.oficina)) ||
                      (esp.kind === "DEPOSITO" &&
                        canEditarDeposito &&
                        Boolean(esp.deposito)) ||
                      (esp.kind === "UBICACION" &&
                        canEditarUbicacion &&
                        Boolean(esp.ubicacion));
                    const canDeleteSpace =
                      (esp.kind === "OFICINA" &&
                        canBorrarOficina &&
                        Boolean(esp.oficinaId)) ||
                      (esp.kind === "DEPOSITO" &&
                        canBorrarDeposito &&
                        Boolean(esp.depositoId)) ||
                      (esp.kind === "UBICACION" &&
                        canBorrarUbicacion &&
                        Boolean(esp.ubicacionId));
                    const isDeletingSpace = deletingKey === esp.key;

                    return (
                      <div
                        key={esp.key}
                        className={`flex h-full items-stretch rounded border transition-colors ${
                          isActive
                            ? "border-primary bg-primary-container text-primary"
                            : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectEspacio(esp)}
                          className="flex min-w-0 flex-1 items-start gap-2.5 rounded-l p-3 text-left focus-ring"
                        >
                          <span
                            aria-hidden="true"
                            className={`bi ${esp.icon} mt-0.5 shrink-0 text-sm text-primary`}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-start justify-between gap-1.5">
                              <p className="text-xs font-semibold wrap-break-words">
                                {esp.nombre}
                              </p>
                              <span className="shrink-0 rounded border border-outline bg-surface px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                                {esp.kindLabel}
                              </span>
                            </div>
                            {esp.sublabel && (
                              <p className="text-[11px] text-on-surface-variant wrap-break-words">
                                {esp.sublabel}
                              </p>
                            )}
                          </div>
                        </button>

                        {(canEditSpace || canDeleteSpace) && (
                          <div className="flex shrink-0 flex-col justify-center gap-1 border-l border-outline-variant/60 px-1.5 py-2">
                            {canEditSpace && (
                              <button
                                type="button"
                                disabled={Boolean(deletingKey)}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setInfraModalState({
                                    entityType:
                                      esp.kind === "OFICINA"
                                        ? "OFICINA"
                                        : esp.kind === "DEPOSITO"
                                          ? "DEPOSITO"
                                          : "ESPACIO_COMUN",
                                    mode: "edit",
                                    initialData:
                                      esp.kind === "OFICINA"
                                        ? esp.oficina
                                        : esp.kind === "DEPOSITO"
                                          ? esp.deposito
                                          : esp.ubicacion,
                                  });
                                }}
                                aria-label={`Editar ${esp.kindLabel.toLowerCase()} ${esp.nombre}`}
                                title={`Editar ${esp.kindLabel.toLowerCase()}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-xs text-on-surface-variant hover:border-outline hover:bg-surface hover:text-on-surface focus-ring disabled:opacity-50"
                              >
                                <i className="bi bi-pencil" aria-hidden="true" />
                              </button>
                            )}
                            {canDeleteSpace && (
                              <button
                                type="button"
                                disabled={Boolean(deletingKey)}
                                onClick={(event) =>
                                  handleDeleteEspacio(esp, event)
                                }
                                aria-label={`Eliminar ${esp.kindLabel.toLowerCase()} ${esp.nombre}`}
                                title={`Eliminar ${esp.kindLabel.toLowerCase()}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-xs text-on-surface-variant hover:border-error/40 hover:bg-error-container hover:text-error focus-ring disabled:opacity-50"
                              >
                                <i
                                  className={`bi ${isDeletingSpace ? "bi-hourglass-split" : "bi-trash"}`}
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <Pagination
                  pagination={{
                    total: espaciosFiltrados.length,
                    pages: espacioTotalPages,
                    current: safeEspacioPage,
                    limit: espacioLimit,
                  }}
                  limitOptions={[9, 18, 36]}
                  onPageChange={setEspacioPage}
                  onLimitChange={(nextLimit) => {
                    setEspacioLimit(nextLimit);
                    setEspacioPage(1);
                  }}
                  hideIfSinglePage
                />
              </>
            )}
          </div>
        )}
      </SectionCard>

      {/* Paso 3: Detalle bajo demanda de la oficina o ubicación seleccionada */}
      {hasSelectedSpace && (
        <SectionCard
          focusKey={step3FocusKey}
          title={`3. Detalle del espacio: ${tituloEspacioSeleccionado}`}
          subtitle={
            isOficinaSelected
              ? "Jefatura responsable, custodia institucional de la oficina y personal que trabaja aquí con sus bienes a cargo."
              : "Inventario de bienes radicados físicamente en este depósito o ubicación."
          }
          actions={
            selectedOficina && canCrearAsignacion ? (
              <button
                type="button"
                onClick={() =>
                  setEntregaModalState({
                    oficinaPreseleccionada: selectedOficina,
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <span aria-hidden="true" className="bi bi-plus-circle" />
                <span>Entregar bien a esta oficina</span>
              </button>
            ) : null
          }
        >
          {isOficinaSelected ? (
            <div className="space-y-5">
              <p className="flex items-start gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-[11px] text-on-surface-variant">
                <i
                  className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Aquí se distingue <strong>dónde está físicamente</strong> cada
                  bien de <strong>quién tiene su custodia</strong>: arriba los
                  bienes asignados a la oficina y abajo los bienes a cargo de
                  cada empleado que trabaja aquí.
                </span>
              </p>

              {/* 3A: Responsable de la oficina (Jefatura / Firma) */}
              <div className="rounded border border-outline bg-surface-container-low p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                      <i className="bi bi-person-workspace" aria-hidden="true" />
                      <span>Responsable de la oficina (Jefatura / Firma)</span>
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Autoridad firmante por la oficina (distinto de la custodia
                      individual por empleado)
                    </p>
                  </div>
                  {effectiveOficina && canTraspasarResponsabilidad && (
                    <button
                      type="button"
                      onClick={() => setTraspasoModalOpen(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-primary bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-primary-container focus-ring"
                    >
                      <i
                        className="bi bi-person-lines-fill"
                        aria-hidden="true"
                      />
                      <span>Traspasar responsabilidad</span>
                    </button>
                  )}
                </div>

                {!canVerResponsabilidad ? (
                  <p className="mt-2 text-xs text-on-surface-variant">
                    Tu perfil no incluye permiso para consultar designaciones de
                    responsabilidad de oficina.
                  </p>
                ) : responsabilidadesQuery.isLoading ? (
                  <div
                    role="status"
                    aria-label="Verificando responsable vigente de la oficina..."
                    className="mt-2 space-y-1.5 animate-pulse"
                  >
                    <div className="h-4 w-44 rounded bg-surface-container-highest" />
                    <div className="h-3 w-28 rounded bg-surface-container-high" />
                  </div>
                ) : responsabilidadesQuery.error ? (
                  <div className="mt-2">
                    <ErrorMessage
                      message={extractErrorMessage(
                        responsabilidadesQuery.error,
                      )}
                    />
                  </div>
                ) : responsablesVigentes.length === 0 ? (
                  shouldFetchDireccionReferente &&
                  adscriptosDireccionQuery.isLoading ? (
                    <div
                      role="status"
                      aria-label="Verificando referente vigente de la Dirección..."
                      className="mt-2 space-y-1.5 animate-pulse"
                    >
                      <div className="h-4 w-44 rounded bg-surface-container-highest" />
                      <div className="h-3 w-28 rounded bg-surface-container-high" />
                    </div>
                  ) : referenteDireccionHidratado ? (
                    (() => {
                      const refDisplay = formatEmpleadoDisplay(
                        referenteDireccionHidratado.empleado,
                        refDirEmpIdStr,
                      );
                      const isLoadingRefEmp =
                        needsRefDirEmpHydration &&
                        referenteDireccionEmpleadoQuery.isLoading;
                      const refCargo =
                        referenteDireccionHidratado.cargo ||
                        referenteDireccionHidratado.funcion ||
                        referenteDireccionHidratado.empleado?.cargo ||
                        "Responsable de Dirección";
                      const dirNombre =
                        selectedOficina?.direccion?.nombre ||
                        referenteDireccionHidratado.direccion?.nombre ||
                        "";

                      return (
                        <div className="mt-2 rounded border border-outline-variant bg-surface p-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-on-surface">
                              {isLoadingRefEmp ? (
                                <InlineTextSkeleton
                                  widthClass="w-40"
                                  className="block h-4"
                                />
                              ) : (
                                refDisplay.title
                              )}
                            </p>
                            <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-primary">
                              <i
                                className="bi bi-diagram-3"
                                aria-hidden="true"
                              />
                              <span>Responsable de Dirección</span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-on-surface-variant">
                            {[refCargo, refDisplay.subtitle]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-1 text-[11px] text-on-surface-variant">
                            Sin responsable propio designado en la oficina;
                            hereda la responsabilidad de su Dirección
                            {dirNombre ? ` (${dirNombre})` : ""}.
                          </p>
                        </div>
                      );
                    })()
                  ) : (
                    <p className="mt-2 text-xs text-on-surface-variant">
                      No hay un responsable de oficina vigente designado en este
                      momento.
                    </p>
                  )
                ) : (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {responsablesVigentesHidratados.map((respEfectivo) => {
                      const respId = getEntityId(respEfectivo);
                      const empId =
                        respEfectivo.empleadoId ??
                        respEfectivo.empleado_id ??
                        getEntityId(respEfectivo.empleado);
                      const empIdStr =
                        empId !== "" && empId != null ? String(empId) : "";
                      const isLoadingRespEmp =
                        Boolean(empIdStr) && loadingRespEmpIds.has(empIdStr);
                      const empDisplay = formatEmpleadoDisplay(
                        respEfectivo.empleado,
                        empIdStr,
                      );

                      return (
                        <li
                          key={respId || empIdStr}
                          className="rounded border border-outline-variant bg-surface p-2.5 text-xs"
                        >
                          <p className="font-semibold text-on-surface">
                            {isLoadingRespEmp ? (
                              <InlineTextSkeleton
                                widthClass="w-40"
                                className="block h-4"
                              />
                            ) : (
                              empDisplay.title
                            )}
                          </p>
                          <p className="text-on-surface-variant">
                            {[
                              respEfectivo.cargoResponsabilidad ||
                                respEfectivo.cargo ||
                                "Responsable designado",
                              empDisplay.subtitle,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-0.5 text-[11px] text-on-surface-variant tabular-nums">
                            Desde:{" "}
                            {formatDateValue(
                              respEfectivo.fechaDesde ??
                                respEfectivo.fecha_desde ??
                                respEfectivo.createdAt,
                            )}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Bloque 1: Bienes asignados institucionalmente a esta oficina */}
              <div className="space-y-2.5">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <i
                      className="bi bi-shield-check text-primary"
                      aria-hidden="true"
                    />
                    <span>Bienes asignados institucionalmente a esta oficina</span>
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Activos cuya custodia patrimonial vigente pertenece
                    directamente a esta oficina.
                  </p>
                </div>

                {!canVerAsignacion ? (
                  <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                    No tenés permiso para consultar asignaciones patrimoniales.
                  </p>
                ) : asignacionesOficinaQuery.isLoading ? (
                  <CardListSkeleton
                    count={3}
                    variant="bien"
                    label="Consultando asignaciones vigentes de la oficina..."
                  />
                ) : asignacionesOficinaQuery.error ? (
                  <ErrorMessage
                    message={extractErrorMessage(
                      asignacionesOficinaQuery.error,
                    )}
                  />
                ) : asignacionesOficinaVigentes.length === 0 ? (
                  <p className="rounded border border-outline-variant bg-surface-container-low p-3.5 text-xs text-on-surface-variant">
                    Esta oficina no posee bienes bajo custodia institucional
                    directa en este momento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-2 rounded border border-outline-variant bg-surface-container-low p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-52 flex-1">
                          <i
                            className="bi bi-search pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-on-surface-variant"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            value={bienesSearchInput}
                            onChange={(e) =>
                              setBienesSearchInput(e.target.value)
                            }
                            placeholder="Buscar bien por MT, patrimonio, serie o descripción..."
                            aria-label="Buscar bienes asignados a la oficina"
                            className="h-8 w-full rounded border border-outline bg-surface pl-7 pr-2.5 text-xs text-on-surface placeholder:text-on-surface-variant focus-ring"
                          />
                        </div>
                        {(bienesSearchInput.trim() ||
                          bienesCategoriaFilter.categoriaId) && (
                          <button
                            type="button"
                            onClick={resetBienesFilters}
                            className="h-8 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container focus-ring"
                          >
                            Limpiar
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {canVerCategoria && (
                          <CategoriaSubcategoriaFilter
                            compact
                            categorias={categoriasList}
                            naturalezas={NATURALEZAS_BIEN}
                            categoriaId={bienesCategoriaFilter.categoriaId}
                            subcategoriaId={
                              bienesCategoriaFilter.subcategoriaId
                            }
                            onChange={setBienesCategoriaFilter}
                          />
                        )}
                        <SortControl
                          compact
                          options={BIEN_SORT_OPTIONS}
                          order={bienesOrder}
                          direction={bienesDirection}
                          onOrderChange={setBienesOrder}
                          onDirectionToggle={() =>
                            setBienesDirection((prev) =>
                              prev === "ASC" ? "DESC" : "ASC",
                            )
                          }
                        />
                      </div>
                    </div>

                    {asignacionesOficinaFiltradas.length === 0 ? (
                      <p className="rounded border border-outline-variant bg-surface-container-low p-3.5 text-xs text-on-surface-variant">
                        No se encontraron bienes que coincidan con el filtro
                        aplicado en esta oficina.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {asignacionesOficinaFiltradas.map(
                          ({ asig, bienIdStr, bienObj }) => {
                            const asigId = String(getEntityId(asig) ?? "");
                            const bienUbId = String(
                              bienObj?.ubicacionId ??
                                getEntityId(bienObj?.ubicacion) ??
                                "",
                            );
                            const ubicacionDifiere =
                              Boolean(effectiveUbicacionId && bienUbId) &&
                              bienUbId !== String(effectiveUbicacionId);

                            return (
                              <div
                                key={asigId || bienIdStr}
                                className="space-y-1.5"
                              >
                                <BienResultCard
                                  bien={bienObj}
                                  categoriaLabel={formatCategoriaLabel(
                                    bienObj,
                                    categoriaMap,
                                  )}
                                  contextBadge={
                                    <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-primary">
                                      <i
                                        className="bi bi-shield-check"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Custodia institucional de la oficina
                                      </span>
                                    </span>
                                  }
                                  custodiaText={[
                                    `Asignado desde ${formatDateValue(
                                      asig.fechaDesde ??
                                        asig.fecha_desde ??
                                        asig.createdAt,
                                    )}`,
                                    ubicacionDifiere
                                      ? "Ubicado físicamente en otro espacio"
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                  canAssign={false}
                                  canReturn={canEditarAsignacion}
                                  onReturn={() =>
                                    setDevolucionModalState({
                                      asignacion: asig,
                                      bien: bienObj,
                                    })
                                  }
                                  onQuickView={() =>
                                    setQuickBienTarget(bienObj)
                                  }
                                />
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModalState({
                                        asignacion: asig,
                                        remitoId:
                                          asig.remitoId ??
                                          asig.remito_id ??
                                          null,
                                        bien: bienObj,
                                        tipoOperacion: "ASIGNACION",
                                      })
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                                  >
                                    <i
                                      className="bi bi-file-earmark-pdf text-error"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Ver comprobante PDF de asignación
                                    </span>
                                  </button>
                                </div>
                              </div>
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bloque 2: Personal que trabaja en esta oficina (Adscripciones vigentes) y sus bienes a cargo */}
              <div className="space-y-2.5 border-t border-outline-variant pt-4">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <i
                      className="bi bi-people text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      Personal que trabaja en esta oficina (Adscripciones
                      vigentes) y sus bienes a cargo
                    </span>
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Agentes adscriptos actualmente a esta oficina. Expandí cada
                    persona para ver sus bienes asignados a cargo sin mezclarlos
                    con el sector físico.
                  </p>
                </div>

                {!canVerAdscripcion ? (
                  <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                    Tu cuenta no posee permiso para consultar adscripciones de
                    personal.
                  </p>
                ) : adscripcionesOficinaQuery.isLoading ? (
                  <CardListSkeleton
                    count={3}
                    variant="compact"
                    label="Consultando personal adscripto a esta oficina..."
                  />
                ) : adscripcionesOficinaQuery.error ? (
                  <ErrorMessage
                    message={extractErrorMessage(
                      adscripcionesOficinaQuery.error,
                    )}
                  />
                ) : adscripcionesOficinaVigentes.length === 0 ? (
                  <p className="rounded border border-outline-variant bg-surface-container-low p-3.5 text-xs text-on-surface-variant">
                    No se registran empleados con adscripción vigente en esta
                    oficina.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {adscripcionesOficinaVigentes.map((ads) => {
                      const adsId = String(getEntityId(ads) ?? "");
                      const empId =
                        ads.empleadoId ??
                        ads.empleado_id ??
                        getEntityId(ads.empleado);
                      const empIdStr =
                        empId !== "" && empId != null ? String(empId) : "";
                      const hydratedEmp =
                        (empIdStr && adscriptoEmpLookup.get(empIdStr)) ||
                        ads.empleado ||
                        null;
                      const isLoadingEmp = Boolean(
                        empIdStr &&
                          !hydratedEmp?.nombre &&
                          !hydratedEmp?.apellido &&
                          loadingAdscriptoEmpIds.has(empIdStr),
                      );

                      return (
                        <EmpleadoAdscriptoCard
                          key={adsId || empIdStr}
                          adscripcion={ads}
                          empleado={hydratedEmp}
                          empleadoIdStr={empIdStr}
                          isLoadingEmpleado={isLoadingEmp}
                          categoriaMap={categoriaMap}
                          canVerAsignacion={canVerAsignacion}
                          canVerBien={canVerBien}
                          canCrearAsignacion={canCrearAsignacion}
                          canEditarAsignacion={canEditarAsignacion}
                          onOpenEmpleadoDetail={(target) =>
                            setQuickEmpleadoTarget(target)
                          }
                          onAssignToEmpleado={(target) =>
                            setEntregaModalState({
                              empleadoPreseleccionado: target,
                            })
                          }
                          onReturnAsignacion={(payload) =>
                            setDevolucionModalState(payload)
                          }
                          onQuickViewBien={(bien) => setQuickBienTarget(bien)}
                          onOpenPdf={(payload) => setPdfModalState(payload)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Depósito o ubicación física independiente (sin oficinaId) */
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <i
                      className="bi bi-archive text-primary"
                      aria-hidden="true"
                    />
                    <span>Bienes físicamente en este depósito / espacio</span>
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Activos radicados físicamente en este espacio.
                  </p>
                </div>
                {bienesFisicosQuery.isFetching &&
                  !bienesFisicosQuery.isLoading && <FetchingBadge />}
              </div>

              {canVerBien && (
                <div className="space-y-2 rounded border border-outline-variant bg-surface-container-low p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-52 flex-1">
                      <i
                        className="bi bi-search pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={bienesSearchInput}
                        onChange={(e) => {
                          setBienesSearchInput(e.target.value);
                          if (bienesPage > 1) handleBienesPageChange(1);
                        }}
                        placeholder="Buscar bien por MT, patrimonio, serie o descripción..."
                        aria-label="Buscar bienes en este depósito o espacio"
                        className="h-8 w-full rounded border border-outline bg-surface pl-7 pr-2.5 text-xs text-on-surface placeholder:text-on-surface-variant focus-ring"
                      />
                    </div>
                    {(bienesSearchInput.trim() ||
                      bienesCategoriaFilter.categoriaId) && (
                      <button
                        type="button"
                        onClick={() => {
                          resetBienesFilters();
                          if (bienesPage > 1) handleBienesPageChange(1);
                        }}
                        className="h-8 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container focus-ring"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {canVerCategoria && (
                      <CategoriaSubcategoriaFilter
                        compact
                        categorias={categoriasList}
                        naturalezas={NATURALEZAS_BIEN}
                        categoriaId={bienesCategoriaFilter.categoriaId}
                        subcategoriaId={bienesCategoriaFilter.subcategoriaId}
                        onChange={(next) => {
                          setBienesCategoriaFilter(next);
                          if (bienesPage > 1) handleBienesPageChange(1);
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
                        if (bienesPage > 1) handleBienesPageChange(1);
                      }}
                      onDirectionToggle={() => {
                        setBienesDirection((prev) =>
                          prev === "ASC" ? "DESC" : "ASC",
                        );
                        if (bienesPage > 1) handleBienesPageChange(1);
                      }}
                    />
                  </div>
                </div>
              )}

              {!canVerBien ? (
                <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                  No tenés permiso para listar bienes patrimoniales.
                </p>
              ) : bienesFisicosQuery.isLoading ? (
                <CardListSkeleton
                  count={3}
                  variant="bien"
                  label="Consultando bienes radicados en este depósito / espacio..."
                />
              ) : bienesFisicosQuery.error ? (
                <ErrorMessage
                  message={extractErrorMessage(bienesFisicosQuery.error)}
                />
              ) : bienesFisicosResult.items.length === 0 ? (
                <p className="rounded border border-outline-variant bg-surface-container-low p-3.5 text-xs text-on-surface-variant">
                  {debouncedBienesSearch || bienesCategoriaFilter.categoriaId
                    ? "No se encontraron bienes que coincidan con el filtro aplicado en este espacio."
                    : "No se registran bienes ubicados físicamente en este espacio."}
                </p>
              ) : (
                <>
                  <div
                    className={`space-y-2 transition-opacity ${
                      bienesFisicosQuery.isFetching ? "opacity-60" : ""
                    }`}
                  >
                    {bienesFisicosResult.items.map((bien) => {
                      const bId = String(getEntityId(bien));
                      return (
                        <BienResultCard
                          key={bId}
                          bien={bien}
                          categoriaLabel={formatCategoriaLabel(
                            bien,
                            categoriaMap,
                          )}
                          contextBadge={
                            <span className="inline-flex items-center gap-1 rounded border border-outline bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface">
                              <i
                                className="bi bi-geo-alt text-primary"
                                aria-hidden="true"
                              />
                              <span>Ubicado físicamente aquí</span>
                            </span>
                          }
                          canAssign={canCrearAsignacion}
                          canReturn={canEditarAsignacion}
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
                    pagination={bienesFisicosResult.pagination}
                    onPageChange={handleBienesPageChange}
                    loading={bienesFisicosQuery.isFetching}
                    hideIfSinglePage
                  />
                </>
              )}
            </div>
          )}

          <EspacioInsumosSection
            ubicacionId={effectiveUbicacionId}
            oficinaId={isOficinaSelected ? effectiveOficinaId : ""}
            isDeposito={!isOficinaSelected}
            espacioNombre={tituloEspacioSeleccionado}
          />
        </SectionCard>
      )}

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
        onReturnAsignacion={({ asignacion, bien }) => {
          setQuickEmpleadoTarget(null);
          setDevolucionModalState({ asignacion, bien });
        }}
        onOpenPdf={(payload) => {
          setQuickEmpleadoTarget(null);
          setPdfModalState(payload);
        }}
        onQuickViewBien={(bien) => {
          setQuickEmpleadoTarget(null);
          setQuickBienTarget(bien);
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

      <ModalTraspasoResponsable
        open={traspasoModalOpen && Boolean(effectiveOficina)}
        onClose={() => setTraspasoModalOpen(false)}
        oficina={effectiveOficina}
        responsableActual={responsableHidratado}
        bienesOficinaCount={asignacionesOficinaVigentes.length}
      />

      <EasyInfraestructuraModal
        open={Boolean(infraModalState)}
        entityType={infraModalState?.entityType ?? null}
        mode={infraModalState?.mode ?? "create"}
        initialData={infraModalState?.initialData ?? null}
        edificio={
          selectedEdificio ||
          (effectiveEdificioId ? { id: effectiveEdificioId } : null)
        }
        onClose={() => setInfraModalState(null)}
        onSaved={(saved, { entityType, mode }) => {
          if (entityType === "EDIFICIO" && mode === "create") {
            const newId = getEntityId(unwrapEntity(saved));
            if (newId != null && newId !== "") {
              handleSelectEdificio(newId);
            }
          }
        }}
      />
    </div>
  );
}
