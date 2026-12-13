// Explorador guiado en cascada bajo demanda: Edificio -> Oficinas y ubicaciones -> Responsable, personal adscripto y bienes.
import { useMemo, useState } from "react";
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
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import BienResultCard from "@/components/Explorer/BienResultCard";
import EmpleadoQuickModal from "@/components/Explorer/EmpleadoQuickModal";
import {
  CardListSkeleton,
  FetchingBadge,
  GridCardsSkeleton,
  InlineTextSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatEmpleadoDisplay,
  isVigenteRecord,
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
  const [showSharedSectorBienes, setShowSharedSectorBienes] = useState(false);

  // Estados de modales operativos bajo demanda.
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [traspasoModalOpen, setTraspasoModalOpen] = useState(false);
  const [quickBienTarget, setQuickBienTarget] = useState(null);
  const [quickEmpleadoTarget, setQuickEmpleadoTarget] = useState(null);
  const [resolvingReturnBienId, setResolvingReturnBienId] = useState("");

  const canVerEdificio = can(permiso(ACCIONES.VER, RECURSOS.EDIFICIO));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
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
        !canVerOficina,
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

    const ubicacionesCubiertasPorOficina = new Set();
    const espacios = [];

    for (const ofi of oficinasFiltradas) {
      const ofiId = String(getEntityId(ofi));
      const ubId = String(
        ofi.ubicacionId ?? ofi.ubicacion_id ?? getEntityId(ofi.ubicacion) ?? "",
      );
      if (ubId) ubicacionesCubiertasPorOficina.add(ubId);
      const ubObj = ofi.ubicacion || (ubId ? ubicacionMap.get(ubId) : null);

      espacios.push({
        key: `ofi-${ofiId}`,
        kind: "OFICINA",
        kindLabel: "Oficina",
        icon: "bi-door-open",
        oficinaId: ofiId,
        ubicacionId: ubId,
        nombre: ofi.nombre || ubObj?.nombre || `Oficina #${ofiId}`,
        piso: ubObj?.piso ? `Piso ${ubObj.piso}` : "",
        sublabel: [
          ubObj?.piso ? `Piso ${ubObj.piso}` : "",
          ofi.codigo ? `Cód. ${ofi.codigo}` : "",
          ofi.direccion?.nombre || "",
          ubObj?.nombre && ubObj.nombre !== ofi.nombre ? ubObj.nombre : "",
        ]
          .filter(Boolean)
          .join(" · "),
        oficina: ofi,
        ubicacion: ubObj,
      });
    }

    for (const ub of ubicacionesFiltradas) {
      const ubId = String(getEntityId(ub));
      if (!ubId || ubicacionesCubiertasPorOficina.has(ubId)) continue;
      const tipo = String(ub.tipo || "UBICACION").toUpperCase();
      const isDeposito = tipo === "DEPOSITO";

      espacios.push({
        key: `ub-${ubId}`,
        kind: isDeposito ? "DEPOSITO" : "UBICACION",
        kindLabel: isDeposito ? "Depósito" : "Ubicación física",
        icon: isDeposito ? "bi-archive" : "bi-geo-alt",
        oficinaId: "",
        ubicacionId: ubId,
        nombre: ub.nombre || `Ubicación #${ubId}`,
        piso: ub.piso ? `Piso ${ub.piso}` : "",
        sublabel: [
          ub.piso ? `Piso ${ub.piso}` : "",
          ub.codigo ? `Cód. ${ub.codigo}` : "",
          tipo,
        ]
          .filter(Boolean)
          .join(" · "),
        oficina: null,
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
    ubicacionesEdificioQuery.data,
    oficinasEdificioQuery.data,
    estructuraFallbackQuery.data,
    effectiveEdificioId,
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

  const responsableVigente = responsablesVigentes[0] ?? null;

  const respEmpId = responsableVigente
    ? (responsableVigente.empleadoId ??
        responsableVigente.empleado_id ??
        getEntityId(responsableVigente.empleado))
    : null;
  const respEmpIdStr =
    respEmpId !== "" && respEmpId != null ? String(respEmpId) : "";
  const needsRespEmpHydration = Boolean(
    respEmpIdStr &&
      canVerEmpleado &&
      !(
        responsableVigente?.empleado?.nombre ||
        responsableVigente?.empleado?.apellido
      ),
  );

  const responsableEmpleadoQuery = useQuery({
    queryKey: queryKeys.detail("empleado", respEmpIdStr),
    queryFn: ({ signal }) => empleadoService.getById(respEmpIdStr, { signal }),
    enabled: needsRespEmpHydration,
    staleTime: 1000 * 60 * 5,
  });

  const responsableHidratado = useMemo(() => {
    if (!responsableVigente) return null;
    const hydratedEmp = unwrapEntity(responsableEmpleadoQuery.data);
    if (
      hydratedEmp &&
      !(
        responsableVigente.empleado?.nombre ||
        responsableVigente.empleado?.apellido
      )
    ) {
      return { ...responsableVigente, empleado: hydratedEmp };
    }
    return responsableVigente;
  }, [responsableVigente, responsableEmpleadoQuery.data]);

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

  // Paso 3 (Depósito/Ubicación directo, o bajo demanda colapsable para Oficinas):
  // Bienes físicamente ubicados en esta ubicación (paginado limit: 15).
  const bienesFisicosParams = useMemo(
    () => ({
      ubicacionId: effectiveUbicacionId,
      page: bienesPage,
      limit: 15,
    }),
    [effectiveUbicacionId, bienesPage],
  );

  const shouldFetchBienesFisicos = Boolean(
    effectiveUbicacionId &&
      canVerBien &&
      (!isOficinaSelected || showSharedSectorBienes),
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

  function handleSelectEdificio(edId) {
    setEspacioFilter("");
    setEspacioPage(1);
    setShowSharedSectorBienes(false);
    setSearchParams({ edificioId: String(edId) });
  }

  function handleSelectEspacio(esp) {
    const next = {};
    if (effectiveEdificioId) next.edificioId = String(effectiveEdificioId);
    if (esp.ubicacionId) next.ubicacionId = String(esp.ubicacionId);
    if (esp.oficinaId) next.oficinaId = String(esp.oficinaId);
    setShowSharedSectorBienes(false);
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
    estructuraFallbackQuery.isLoading;

  const tituloEspacioSeleccionado =
    selectedOficina?.nombre ||
    selectedUbicacion?.nombre ||
    (effectiveOficinaId
      ? `Oficina #${effectiveOficinaId}`
      : `Ubicación #${effectiveUbicacionId}`);

  const nombreSectorFisico =
    selectedUbicacion?.nombre || `Ubicación #${effectiveUbicacionId}`;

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

                  return (
                    <li key={edId}>
                      <button
                        type="button"
                        onClick={() => handleSelectEdificio(edId)}
                        className={`flex h-full w-full items-start justify-between gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                          isSelected
                            ? "border-primary bg-primary-container text-primary"
                            : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                        }`}
                      >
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
                            isSelected ? "bi-check-circle-fill" : "bi-chevron-right"
                          } mt-0.5 shrink-0 text-xs`}
                        />
                      </button>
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
              estructuraFallbackQuery.error) && (
              <ErrorMessage
                message={extractErrorMessage(
                  ubicacionesEdificioQuery.error ||
                    oficinasEdificioQuery.error ||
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

                    return (
                      <button
                        key={esp.key}
                        type="button"
                        onClick={() => handleSelectEspacio(esp)}
                        className={`flex h-full items-start gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                          isActive
                            ? "border-primary bg-primary-container text-primary"
                            : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                        }`}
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
                  <p className="mt-2 text-xs text-on-surface-variant">
                    No hay un responsable de oficina vigente designado en este
                    momento.
                  </p>
                ) : (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {responsablesVigentes.map((resp, idx) => {
                      const respId = getEntityId(resp);
                      const empId =
                        resp.empleadoId ??
                        resp.empleado_id ??
                        getEntityId(resp.empleado);
                      const empIdStr =
                        empId !== "" && empId != null ? String(empId) : "";
                      const respEfectivo =
                        idx === 0 && responsableHidratado
                          ? responsableHidratado
                          : resp;
                      const isLoadingRespEmp =
                        idx === 0 &&
                        needsRespEmpHydration &&
                        responsableEmpleadoQuery.isLoading;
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
                  <div className="space-y-2">
                    {asignacionesOficinaVigentes.map((asig) => {
                      const asigId = String(getEntityId(asig) ?? "");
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
                            contextBadge={
                              <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-primary">
                                <i
                                  className="bi bi-shield-check"
                                  aria-hidden="true"
                                />
                                <span>Custodia institucional de la oficina</span>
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
                            onQuickView={() => setQuickBienTarget(bienObj)}
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setPdfModalState({
                                  asignacion: asig,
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

              {/* Bloque 3: Sección colapsable opcional para el sector físico compartido */}
              {effectiveUbicacionId && canVerBien && (
                <div className="space-y-3 border-t border-outline-variant pt-4">
                  <button
                    type="button"
                    aria-expanded={showSharedSectorBienes}
                    onClick={() => setShowSharedSectorBienes((prev) => !prev)}
                    className="inline-flex w-full items-center justify-between gap-2 rounded border border-outline bg-surface-container-low px-3.5 py-2.5 text-left text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                  >
                    <span className="flex items-center gap-2">
                      <i
                        className="bi bi-geo-alt text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Ver otros bienes registrados en el sector físico
                        compartido ({nombreSectorFisico})
                      </span>
                    </span>
                    <i
                      className={`bi ${
                        showSharedSectorBienes
                          ? "bi-chevron-up"
                          : "bi-chevron-down"
                      } shrink-0`}
                      aria-hidden="true"
                    />
                  </button>

                  {showSharedSectorBienes && (
                    <div className="space-y-2.5 rounded border border-outline-variant bg-surface p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-on-surface-variant">
                          Activos cuyo campo de ubicación física apunta al
                          sector <strong>{nombreSectorFisico}</strong> (este
                          sector físico puede ser compartido por varias oficinas
                          o incluir bienes disponibles).
                        </p>
                        {bienesFisicosQuery.isFetching &&
                          !bienesFisicosQuery.isLoading && <FetchingBadge />}
                      </div>

                      {bienesFisicosQuery.isLoading ? (
                        <CardListSkeleton
                          count={3}
                          variant="bien"
                          label="Consultando bienes del sector físico compartido..."
                        />
                      ) : bienesFisicosQuery.error ? (
                        <ErrorMessage
                          message={extractErrorMessage(
                            bienesFisicosQuery.error,
                          )}
                        />
                      ) : bienesFisicosResult.items.length === 0 ? (
                        <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                          No se registran bienes ubicados físicamente en este
                          sector.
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
                                  contextBadge={
                                    <span className="inline-flex items-center gap-1 rounded border border-outline bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface">
                                      <i
                                        className="bi bi-geo-alt text-primary"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Sector físico: {nombreSectorFisico}
                                      </span>
                                    </span>
                                  }
                                  canAssign={canCrearAsignacion}
                                  canReturn={canEditarAsignacion}
                                  resolvingReturn={
                                    resolvingReturnBienId === bId
                                  }
                                  onAssign={(target) =>
                                    setEntregaModalState({
                                      bienPreseleccionado: target,
                                    })
                                  }
                                  onReturn={handleRequestReturnFromBien}
                                  onQuickView={(target) =>
                                    setQuickBienTarget(target)
                                  }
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
                </div>
              )}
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
                  No se registran bienes ubicados físicamente en este espacio.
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
    </div>
  );
}
