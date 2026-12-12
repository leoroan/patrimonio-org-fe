// Explorador guiado en cascada bajo demanda: Edificio -> Oficinas y ubicaciones -> Responsable y bienes.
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
  asignacionService,
  bienService,
  edificioService,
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
import {
  CardListSkeleton,
  FetchingBadge,
  GridCardsSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatEmpleadoDisplay,
  isVigenteRecord,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";

const EDIFICIOS_INIT_PARAMS = Object.freeze({ page: 1, limit: 50 });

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

  // Estados de modales operativos bajo demanda.
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [traspasoModalOpen, setTraspasoModalOpen] = useState(false);
  const [quickBienTarget, setQuickBienTarget] = useState(null);
  const [resolvingReturnBienId, setResolvingReturnBienId] = useState("");

  const canVerEdificio = can(permiso(ACCIONES.VER, RECURSOS.EDIFICIO));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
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

  // Paso 3B: Bienes físicamente ubicados en esta ubicación (paginado limit: 15).
  const bienesFisicosParams = useMemo(
    () => ({
      ubicacionId: effectiveUbicacionId,
      page: bienesPage,
      limit: 15,
    }),
    [effectiveUbicacionId, bienesPage],
  );

  const bienesFisicosQuery = useQuery({
    queryKey: queryKeys.list("bien", bienesFisicosParams, "getAll"),
    queryFn: ({ signal }) =>
      bienService.getAll(bienesFisicosParams, { signal }),
    enabled: Boolean(effectiveUbicacionId && canVerBien),
    placeholderData: keepPreviousData,
  });

  const bienesFisicosResult = useMemo(
    () => normalizeCollection(bienesFisicosQuery.data),
    [bienesFisicosQuery.data],
  );

  // Paso 3C: Asignaciones vigentes con custodia institucional de la oficina.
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
    const fisicosMap = new Set(
      bienesFisicosResult.items.map((b) => String(getEntityId(b))),
    );
    const ids = new Set();
    for (const asig of asignacionesOficinaVigentes) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      const strId = bId !== "" && bId != null ? String(bId) : "";
      if (strId && !fisicosMap.has(strId)) {
        ids.add(strId);
      }
    }
    return Array.from(ids);
  }, [asignacionesOficinaVigentes, bienesFisicosResult.items, canVerBien]);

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
    for (const b of bienesFisicosResult.items) {
      const id = String(getEntityId(b));
      if (id) map.set(id, b);
    }
    missingOficinaBienIds.forEach((bId, index) => {
      const entity = unwrapEntity(hydratedOficinaBienesQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [
    bienesFisicosResult.items,
    missingOficinaBienIds,
    hydratedOficinaBienesQueries,
  ]);

  function handleSelectEdificio(edId) {
    setEspacioFilter("");
    setSearchParams({ edificioId: String(edId) });
  }

  function handleSelectEspacio(esp) {
    const next = {};
    if (effectiveEdificioId) next.edificioId = String(effectiveEdificioId);
    if (esp.ubicacionId) next.ubicacionId = String(esp.ubicacionId);
    if (esp.oficinaId) next.oficinaId = String(esp.oficinaId);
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

  const effectiveOficina =
    selectedOficina ||
    (effectiveOficinaId
      ? { id: effectiveOficinaId, nombre: tituloEspacioSeleccionado }
      : null);
  const responsableVigente = responsablesVigentes[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil · Exploración guiada"
        title="Edificios y oficinas"
        description="Seleccioná una sede y luego una oficina o depósito para consultar su responsable vigente, los bienes ubicados físicamente allí y la custodia asignada."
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

      {/* Paso 1 y Paso 2 en grilla adaptable */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SectionCard
            title="1. Elegí un edificio (sede)"
            subtitle="Sedes institucionales activas."
          >
            {!canVerEdificio && !effectiveEdificioId ? (
              <p className="text-xs text-on-surface-variant">
                Tu cuenta no posee permiso de listado de edificios. Podés abrir
                una oficina directamente desde el buscador de inicio.
              </p>
            ) : (
              <div className="space-y-2.5">
                {canVerEdificio && (
                  <input
                    type="search"
                    value={edificioFilter}
                    onChange={(e) => setEdificioFilter(e.target.value)}
                    placeholder="Filtrar sede por nombre, domicilio o localidad..."
                    aria-label="Filtrar edificios"
                    className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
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
                  <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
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
                            className={`flex w-full items-start justify-between gap-2 rounded border p-2.5 text-left transition-colors focus-ring ${
                              isSelected
                                ? "border-primary bg-primary-container text-primary"
                                : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold">
                                {ed.nombre || `Edificio #${edId}`}
                              </p>
                              {direccionText && (
                                <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                                  {direccionText}
                                </p>
                              )}
                            </div>
                            <span
                              aria-hidden="true"
                              className="bi bi-chevron-right mt-0.5 text-xs shrink-0"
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
        </div>

        <div className="lg:col-span-8">
          <SectionCard
            title={
              selectedEdificio
                ? `2. Oficinas y espacios en ${selectedEdificio.nombre}`
                : "2. Oficinas y ubicaciones del edificio"
            }
            subtitle={
              effectiveEdificioId
                ? "Hacé clic en una oficina o depósito para inspeccionar su responsable y bienes."
                : "Primero seleccioná un edificio en la columna izquierda."
            }
          >
            {!effectiveEdificioId ? (
              <div className="rounded border border-dashed border-outline bg-surface-container-low px-4 py-8 text-center text-xs text-on-surface-variant">
                Ningún edificio seleccionado todavía. Elegí una sede para cargar
                sus pisos, oficinas y depósitos bajo demanda.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="search"
                    value={espacioFilter}
                    onChange={(e) => setEspacioFilter(e.target.value)}
                    placeholder="Filtrar oficina, piso o depósito..."
                    aria-label="Filtrar oficinas y ubicaciones"
                    className="h-9 min-w-[220px] flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
                  />

                  <div className="flex items-center gap-1">
                    {[
                      { id: "TODOS", label: "Todos" },
                      { id: "OFICINAS", label: "Oficinas" },
                      { id: "OTROS", label: "Depósitos / Otros" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTipoEspacioFilter(tab.id)}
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
                  <CardListSkeleton
                    count={4}
                    variant="compact"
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
                    No se encontraron oficinas ni ubicaciones activas en esta
                    sede con el filtro actual.
                  </p>
                )}

                {!loadingInterior && espaciosFiltrados.length > 0 && (
                  <div className="grid max-h-80 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                    {espaciosFiltrados.map((esp) => {
                      const isActive =
                        (esp.oficinaId &&
                          String(esp.oficinaId) ===
                            String(effectiveOficinaId)) ||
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
                          className={`flex items-start gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                            isActive
                              ? "border-primary bg-primary-container text-primary"
                              : "border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`bi ${esp.icon} mt-0.5 text-sm text-primary`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <p className="truncate text-xs font-semibold">
                                {esp.nombre}
                              </p>
                              <span className="rounded border border-outline bg-surface px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                                {esp.kindLabel}
                              </span>
                            </div>
                            {esp.sublabel && (
                              <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                                {esp.sublabel}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Paso 3: Detalle bajo demanda de la oficina o ubicación seleccionada */}
      {hasSelectedSpace && (
        <SectionCard
          title={`3. Detalle del espacio: ${tituloEspacioSeleccionado}`}
          subtitle="Separación explícita entre jefatura responsable de firma, bienes físicamente ubicados aquí y custodia institucional de la oficina."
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
          <div className="space-y-5">
            {/* Dimensión 1: Responsable de la oficina (Jefatura / Firma) */}
            {effectiveOficinaId && (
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
                    {responsablesVigentes.map((resp) => {
                      const respId = getEntityId(resp);
                      const empId =
                        resp.empleadoId ??
                        resp.empleado_id ??
                        getEntityId(resp.empleado);
                      const empDisplay = formatEmpleadoDisplay(
                        resp.empleado,
                        empId,
                      );
                      return (
                        <li
                          key={respId || String(empId)}
                          className="rounded border border-outline-variant bg-surface p-2.5 text-xs"
                        >
                          <p className="font-semibold text-on-surface">
                            {empDisplay.title}
                          </p>
                          <p className="text-on-surface-variant">
                            {[
                              resp.cargoResponsabilidad ||
                                resp.cargo ||
                                "Responsable designado",
                              empDisplay.subtitle,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-0.5 text-[11px] text-on-surface-variant tabular-nums">
                            Desde:{" "}
                            {formatDateValue(
                              resp.fechaDesde ?? resp.createdAt,
                            )}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {/* Dimensión 2: Bienes físicamente radicados en esta ubicación */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <i className="bi bi-geo-alt text-primary" aria-hidden="true" />
                    <span>Bienes físicamente en esta ubicación</span>
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Activos cuyo campo de ubicación física apunta a este
                    espacio.
                  </p>
                </div>
                {bienesFisicosQuery.isFetching &&
                  !bienesFisicosQuery.isLoading && <FetchingBadge />}
              </div>

              {!effectiveUbicacionId ? (
                <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                  Esta oficina no tiene una ubicación física vinculada todavía.
                </p>
              ) : !canVerBien ? (
                <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                  No tenés permiso para listar bienes patrimoniales.
                </p>
              ) : bienesFisicosQuery.isLoading ? (
                <CardListSkeleton
                  count={3}
                  variant="bien"
                  label="Consultando bienes radicados en esta ubicación..."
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

            {/* Dimensión 3: Custodia institucional asignada a la oficina */}
            {effectiveOficinaId && canVerAsignacion && (
              <div className="space-y-2.5 border-t border-outline-variant pt-4">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <i
                      className="bi bi-shield-check text-primary"
                      aria-hidden="true"
                    />
                    <span>Bienes asignados institucionalmente a la oficina</span>
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Activos cuya custodia patrimonial vigente pertenece a esta
                    oficina (aunque se encuentren temporalmente en otra
                    ubicación física).
                  </p>
                </div>

                {asignacionesOficinaQuery.isLoading ? (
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
                    La oficina no posee bienes bajo custodia institucional
                    directa en este momento.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {asignacionesOficinaVigentes.map((asig) => {
                      const asigId = String(getEntityId(asig));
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
                          key={asigId || String(bienId)}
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
                                <span>Custodia asignada a esta oficina</span>
                              </span>
                            }
                            custodiaText={[
                              `Asignado desde ${formatDateValue(
                                asig.fechaDesde ?? asig.createdAt,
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
            )}
          </div>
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

      <ModalEntregaPatrimonial
        open={Boolean(entregaModalState)}
        onClose={() => setEntregaModalState(null)}
        bienPreseleccionado={entregaModalState?.bienPreseleccionado ?? null}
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
        responsableActual={responsableVigente}
        bienesOficinaCount={asignacionesOficinaVigentes.length}
      />
    </div>
  );
}
