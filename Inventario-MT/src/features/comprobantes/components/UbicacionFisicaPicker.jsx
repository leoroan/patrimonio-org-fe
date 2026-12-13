// Selector bajo demanda de ubicación física destino (Oficina o Depósito) respaldado por TanStack Query.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import { oficinaService } from "@/services/infraestructura/oficinaService";
import { depositoService } from "@/services/infraestructura/depositoService";
import { ubicacionService } from "@/services/infraestructura/ubicacionService";

function extractItems(raw) {
  const payload = raw?.payload ?? raw;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

function resolveUbicacionId(entity, spaceType) {
  if (!entity) return "";
  if (spaceType === "UBICACION") {
    const uId = getEntityId(entity);
    return uId !== "" && uId != null ? String(uId) : "";
  }
  const uId =
    entity.ubicacionId ?? entity.ubicacion_id ?? getEntityId(entity.ubicacion);
  return uId !== "" && uId != null ? String(uId) : "";
}

function buildSelectedMeta(entity, spaceType) {
  const ubicacionId = resolveUbicacionId(entity, spaceType);
  const ubicacion =
    spaceType === "UBICACION"
      ? entity
      : entity.ubicacion ||
        (ubicacionId
          ? {
              id: ubicacionId,
              nombre: entity.nombre || `Ubicación #${ubicacionId}`,
              tipo: spaceType,
            }
          : null);

  const badge =
    spaceType === "OFICINA"
      ? "Oficina"
      : spaceType === "DEPOSITO"
        ? "Depósito"
        : entity.tipo || "Ubicación";

  const title = entity.nombre || `${badge} #${getEntityId(entity)}`;
  const sublabel = [
    entity.edificio?.nombre || entity.ubicacion?.edificio?.nombre,
    entity.piso
      ? `Piso ${entity.piso}`
      : entity.ubicacion?.piso
        ? `Piso ${entity.ubicacion.piso}`
        : "",
    spaceType !== "UBICACION" &&
    entity.ubicacion?.nombre &&
    entity.ubicacion.nombre !== entity.nombre
      ? entity.ubicacion.nombre
      : "",
    spaceType === "OFICINA" && entity.direccion?.nombre
      ? entity.direccion.nombre
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    ubicacionId,
    ubicacion,
    badge,
    title,
    sublabel,
    spaceType,
  };
}

export default function UbicacionFisicaPicker({
  value = "",
  onChange,
  required = false,
  defaultTipo = "OFICINA",
  label = "Ubicación física destino",
  optionalSummary = "Automática (se toma de la oficina o adscripción vigente)",
  toggleOpenLabel = "Elegir otra oficina o depósito",
  warningMessage = "",
}) {
  const { can } = useAuth();

  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canVerDeposito = can(permiso(ACCIONES.VER, RECURSOS.DEPOSITO));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));

  const availableTabs = useMemo(() => {
    const tabs = [];
    if (canVerOficina) {
      tabs.push({ id: "OFICINA", label: "Oficina", icon: "bi-door-open" });
    }
    if (canVerDeposito) {
      tabs.push({ id: "DEPOSITO", label: "Depósito", icon: "bi-archive" });
    }
    if (canVerUbicacion && (!canVerOficina || !canVerDeposito)) {
      tabs.push({
        id: "UBICACION",
        label: "Otra ubicación",
        icon: "bi-geo-alt",
      });
    }
    return tabs;
  }, [canVerOficina, canVerDeposito, canVerUbicacion]);

  const [manualOpen, setManualOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState(() => defaultTipo);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showFirst15, setShowFirst15] = useState(false);
  const [selectedMeta, setSelectedMeta] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const isExpanded = required || manualOpen || Boolean(value);

  const activeTab = useMemo(() => {
    if (availableTabs.some((t) => t.id === selectedTab)) return selectedTab;
    return availableTabs[0]?.id ?? "";
  }, [availableTabs, selectedTab]);

  const hasQuery = debouncedQuery.length >= 2;
  const shouldFetch = Boolean(
    isExpanded && activeTab && (hasQuery || showFirst15),
  );

  const queryParams = useMemo(
    () => ({
      activo: true,
      page: 1,
      limit: 15,
      ...(hasQuery ? { nombre__contains: debouncedQuery } : {}),
    }),
    [hasQuery, debouncedQuery],
  );

  const resourceName =
    activeTab === "OFICINA"
      ? "oficina"
      : activeTab === "DEPOSITO"
        ? "deposito"
        : "ubicacion";

  const resultsQuery = useQuery({
    queryKey: queryKeys.list(resourceName, queryParams, "getAll"),
    queryFn: ({ signal }) => {
      if (activeTab === "OFICINA") {
        return oficinaService.getAll(queryParams, { signal });
      }
      if (activeTab === "DEPOSITO") {
        return depositoService.getAll(queryParams, { signal });
      }
      return ubicacionService.getAll(queryParams, { signal });
    },
    enabled: shouldFetch,
  });

  const results = useMemo(() => {
    const items = extractItems(resultsQuery.data);
    return items.filter((item) => Boolean(resolveUbicacionId(item, activeTab)));
  }, [resultsQuery.data, activeTab]);

  const activeSelectedMeta =
    value && selectedMeta?.ubicacionId === String(value) ? selectedMeta : null;

  function handleSelect(entity) {
    const meta = buildSelectedMeta(entity, activeTab);
    if (!meta.ubicacionId) return;
    setSelectedMeta(meta);
    onChange?.(meta.ubicacionId, meta.ubicacion);
  }

  function handleClear() {
    setSelectedMeta(null);
    onChange?.("", null);
    if (!required) {
      setManualOpen(false);
    }
  }

  function handleTabChange(nextTab) {
    setSelectedTab(nextTab);
    setShowFirst15(false);
  }

  return (
    <div
      className={`space-y-2 text-xs ${
        warningMessage
          ? "rounded border border-warning bg-warning-container/60 p-2.5"
          : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-on-surface-variant">
          {label} {required ? "*" : ""}
        </span>
        {!required && availableTabs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (isExpanded && !value) {
                setManualOpen(false);
              } else if (isExpanded && value) {
                handleClear();
              } else {
                setManualOpen(true);
              }
            }}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            {isExpanded
              ? value
                ? "Usar ubicación automática"
                : "Ocultar selector"
              : toggleOpenLabel}
          </button>
        )}
      </div>

      {warningMessage && (
        <p className="text-[11px] font-medium text-on-warning-container">
          {warningMessage}
        </p>
      )}

      {!isExpanded ? (
        <div className="flex h-9 items-center gap-2 rounded border border-outline bg-surface-container px-2.5 text-xs text-on-surface-variant">
          <i className="bi bi-geo-alt text-primary" aria-hidden="true" />
          <span className="truncate">{optionalSummary}</span>
        </div>
      ) : availableTabs.length === 0 ? (
        <p className="rounded border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface-variant">
          Tu cuenta no tiene permisos para consultar oficinas ni depósitos.
        </p>
      ) : (
        <div className="space-y-2 rounded border border-outline bg-surface p-2.5">
          {value && (
            <div className="flex items-center justify-between gap-2 rounded border border-primary/30 bg-primary-container px-2.5 py-1.5 text-xs text-on-primary-container">
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {activeSelectedMeta
                    ? `${activeSelectedMeta.badge}: ${activeSelectedMeta.title}`
                    : `Ubicación seleccionada #${value}`}
                </p>
                {activeSelectedMeta?.sublabel && (
                  <p className="truncate text-[11px] opacity-85">
                    {activeSelectedMeta.sublabel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleClear}
                className="shrink-0 rounded border border-primary/40 bg-surface px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-surface-container"
              >
                Quitar
              </button>
            </div>
          )}

          {/* Tipo de destino: Oficina o Depósito */}
          <div className="flex flex-wrap items-center gap-1.5">
            {availableTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-[11px] font-medium transition-colors focus-ring ${
                    isActive
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline bg-surface-container-low text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <i className={`bi ${tab.icon}`} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (showFirst15) setShowFirst15(false);
              }}
              placeholder={
                activeTab === "OFICINA"
                  ? "Buscar oficina por nombre (mín. 2 caracteres)..."
                  : activeTab === "DEPOSITO"
                    ? "Buscar depósito por nombre (mín. 2 caracteres)..."
                    : "Buscar ubicación por nombre (mín. 2 caracteres)..."
              }
              className="h-8 min-w-0 flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
            />
            {!hasQuery && (
              <button
                type="button"
                onClick={() => setShowFirst15((prev) => !prev)}
                className="h-8 shrink-0 rounded border border-outline bg-surface px-2.5 text-[11px] font-medium text-on-surface hover:bg-surface-container"
              >
                {showFirst15 ? "Ocultar lista" : "Ver primeros 15"}
              </button>
            )}
          </div>

          {!shouldFetch ? (
            <p className="text-[11px] text-on-surface-variant">
              Escribí al menos 2 caracteres para buscar{" "}
              {activeTab === "OFICINA"
                ? "una oficina"
                : activeTab === "DEPOSITO"
                  ? "un depósito"
                  : "una ubicación"}{" "}
              o tocá &ldquo;Ver primeros 15&rdquo;.
            </p>
          ) : (
            <div className="max-h-36 overflow-y-auto rounded border border-outline-variant bg-surface-container-low">
              {resultsQuery.isLoading || resultsQuery.isFetching ? (
                <p className="px-2.5 py-2 text-[11px] text-on-surface-variant">
                  Consultando...
                </p>
              ) : resultsQuery.error ? (
                <p className="px-2.5 py-2 text-[11px] text-error">
                  {extractErrorMessage(resultsQuery.error)}
                </p>
              ) : results.length === 0 ? (
                <p className="px-2.5 py-2 text-[11px] text-on-surface-variant">
                  No se encontraron resultados activos con ese criterio.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {results.map((item) => {
                    const meta = buildSelectedMeta(item, activeTab);
                    const isSelected =
                      Boolean(value) && String(value) === meta.ubicacionId;
                    return (
                      <li key={`${activeTab}-${getEntityId(item)}`}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item)}
                          className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors ${
                            isSelected
                              ? "bg-primary-container font-semibold text-primary"
                              : "bg-surface text-on-surface hover:bg-surface-container-low"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs">{meta.title}</p>
                            {meta.sublabel && (
                              <p className="truncate text-[11px] text-on-surface-variant">
                                {meta.sublabel}
                              </p>
                            )}
                          </div>
                          {isSelected && (
                            <i
                              className="bi bi-check-lg shrink-0 text-primary"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
