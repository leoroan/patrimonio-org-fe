// Campos reutilizables del formulario de insumos con alta inline de marca y modelo.
import { useId, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_IMPRESION_OPTIONS,
  TIPO_INSUMO_OPTIONS,
  UNIDAD_MEDIDA_OPTIONS,
} from "@/domain";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { showSuccess } from "@/utils/alerts";
import {
  extractCreatedEntityId,
  inferTipoInsumoFromCategoria,
} from "@/components/insumos/insumoFormUtils";

const EMPTY_LIST = [];

export default function InsumoFormFields({
  form,
  setForm,
  categorias,
  marcas,
  modelos,
  disabled = false,
  showActivo = true,
  showObservacionesCompatibilidad = false,
}) {
  const { can } = useAuth();
  const fieldId = useId();

  const [showInlineMarca, setShowInlineMarca] = useState(false);
  const [nuevaMarcaNombre, setNuevaMarcaNombre] = useState("");
  const [nuevaMarcaError, setNuevaMarcaError] = useState("");

  const [showInlineModelo, setShowInlineModelo] = useState(false);
  const [nuevoModeloNombre, setNuevoModeloNombre] = useState("");
  const [nuevoModeloError, setNuevoModeloError] = useState("");

  const canCreateMarca = can(permiso(ACCIONES.CREAR, RECURSOS.MARCA));
  const canCreateModelo = can(permiso(ACCIONES.CREAR, RECURSOS.MODELO));

  const esToner = form.tipoInsumo === "TONER_CARTUCHO";
  const requiereColorToner =
    esToner &&
    (form.tipoImpresion === "COLOR" || form.tipoImpresion === "AMBOS");

  const categoriasData = Array.isArray(categorias?.data)
    ? categorias.data
    : EMPTY_LIST;
  const marcasData = Array.isArray(marcas?.data) ? marcas.data : EMPTY_LIST;
  const modelosData = Array.isArray(modelos?.data) ? modelos.data : EMPTY_LIST;

  const categoriasOptions = useMemo(() => {
    const hasNaturaleza = categoriasData.some((c) => Boolean(c.naturaleza));
    const filtered = hasNaturaleza
      ? categoriasData.filter(
          (c) =>
            c.naturaleza === "CONSUMIBLE" ||
            c.naturaleza === "MIXTA" ||
            (form.categoriaBienId &&
              String(getEntityId(c)) === String(form.categoriaBienId)),
        )
      : categoriasData;
    return filtered.map((c) => ({
      value: String(getEntityId(c)),
      label: c.nombre || `Categoría #${getEntityId(c)}`,
    }));
  }, [categoriasData, form.categoriaBienId]);

  const unidadesMedidaOptions = useMemo(() => {
    const current = String(form.unidadMedida ?? "").trim();
    if (
      current &&
      !UNIDAD_MEDIDA_OPTIONS.some((opt) => opt.value === current)
    ) {
      return [...UNIDAD_MEDIDA_OPTIONS, { value: current, label: current }];
    }
    return UNIDAD_MEDIDA_OPTIONS;
  }, [form.unidadMedida]);

  const marcasOptions = useMemo(
    () =>
      marcasData.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcasData],
  );

  const modelosFiltradosOptions = useMemo(() => {
    const filtered = form.marcaId
      ? modelosData.filter(
          (m) =>
            String(m.marcaId ?? m.marca?.id ?? "") === String(form.marcaId),
        )
      : modelosData;
    return filtered.map((m) => ({
      value: String(getEntityId(m)),
      label: m.nombre || `Modelo #${getEntityId(m)}`,
    }));
  }, [modelosData, form.marcaId]);

  function resetInlineMarca() {
    setShowInlineMarca(false);
    setNuevaMarcaNombre("");
    setNuevaMarcaError("");
  }

  function resetInlineModelo() {
    setShowInlineModelo(false);
    setNuevoModeloNombre("");
    setNuevoModeloError("");
  }

  function handleCategoriaChange(categoriaBienId) {
    const cat = categoriasData.find(
      (c) => String(getEntityId(c)) === String(categoriaBienId),
    );
    const inferredTipo = inferTipoInsumoFromCategoria(cat?.nombre);
    setForm((prev) => {
      const nextTipo = inferredTipo || prev.tipoInsumo;
      return {
        ...prev,
        categoriaBienId,
        tipoInsumo: nextTipo,
        ...(nextTipo !== "TONER_CARTUCHO"
          ? { tipoImpresion: "", colorToner: "" }
          : {}),
      };
    });
    if (nuevoModeloError) setNuevoModeloError("");
  }

  function handleMarcaChange(marcaId) {
    resetInlineModelo();
    setForm((prev) => {
      const modeloActual = modelosData.find(
        (m) => String(getEntityId(m)) === String(prev.modeloId),
      );
      const pertenece =
        !marcaId ||
        !modeloActual ||
        String(modeloActual.marcaId ?? modeloActual.marca?.id ?? "") ===
          String(marcaId);
      return {
        ...prev,
        marcaId,
        modeloId: pertenece ? prev.modeloId : "",
      };
    });
  }

  function handleTipoInsumoChange(tipoInsumo) {
    setForm((prev) => ({
      ...prev,
      tipoInsumo,
      ...(tipoInsumo !== "TONER_CARTUCHO"
        ? { tipoImpresion: "", colorToner: "" }
        : {}),
    }));
  }

  function handleTipoImpresionChange(tipoImpresion) {
    setForm((prev) => ({
      ...prev,
      tipoImpresion,
      ...(tipoImpresion !== "COLOR" && tipoImpresion !== "AMBOS"
        ? { colorToner: "" }
        : {}),
    }));
  }

  async function handleCrearMarcaInline() {
    setNuevaMarcaError("");
    const nombre = nuevaMarcaNombre.trim();
    if (!nombre) {
      setNuevaMarcaError("Ingresá un nombre para la marca.");
      return;
    }

    try {
      const res = await marcas.create({
        nombre,
        descripcion: null,
        activo: true,
      });
      const createdId = extractCreatedEntityId(res);
      if (createdId) {
        handleMarcaChange(String(createdId));
      }
      showSuccess("Marca creada correctamente");
      resetInlineMarca();
    } catch (err) {
      setNuevaMarcaError(extractErrorMessage(err));
    }
  }

  async function handleCrearModeloInline() {
    setNuevoModeloError("");
    const nombre = nuevoModeloNombre.trim();
    if (!nombre) {
      setNuevoModeloError("Ingresá un nombre para el modelo.");
      return;
    }
    if (!form.marcaId) {
      setNuevoModeloError("Seleccioná una marca primero.");
      return;
    }
    if (!form.categoriaBienId) {
      setNuevoModeloError(
        "Seleccioná primero una categoría del bien para crear el modelo.",
      );
      return;
    }

    const payload = {
      marcaId: Number(form.marcaId) || form.marcaId,
      categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
      nombre,
      activo: true,
    };

    try {
      const res = await modelos.create(payload);
      const createdId = extractCreatedEntityId(res);
      if (createdId) {
        setForm((prev) => ({ ...prev, modeloId: String(createdId) }));
      }
      showSuccess("Modelo creado correctamente");
      resetInlineModelo();
    } catch (err) {
      setNuevoModeloError(extractErrorMessage(err));
    }
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${fieldId}-codigo`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Código *
        </label>
        <input
          id={`${fieldId}-codigo`}
          placeholder="Ej: TON-HP-85A"
          value={form.codigo}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              codigo: e.target.value.toUpperCase(),
            }))
          }
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs uppercase disabled:opacity-50"
          required
        />
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${fieldId}-nombre`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Nombre *
        </label>
        <input
          id={`${fieldId}-nombre`}
          placeholder="Ej: Tóner HP 85A Negro"
          value={form.nombre}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, nombre: e.target.value }))
          }
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
          required
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-on-surface-variant">
          Categoría del bien *
        </label>
        <SearchableSelect
          value={form.categoriaBienId}
          onChange={(val) => handleCategoriaChange(val)}
          options={categoriasOptions}
          placeholder="Seleccionar categoría..."
          emptyMessage="Sin categorías coincidentes"
          disabled={disabled}
          required
        />
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${fieldId}-tipo`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Tipo de insumo *
        </label>
        <select
          id={`${fieldId}-tipo`}
          value={form.tipoInsumo}
          onChange={(e) => handleTipoInsumoChange(e.target.value)}
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
          required
        >
          {TIPO_INSUMO_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-on-surface-variant">
            Marca
          </label>
          {canCreateMarca && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setShowInlineMarca((prev) => !prev);
                setNuevaMarcaNombre("");
                setNuevaMarcaError("");
              }}
              className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
            >
              {showInlineMarca ? "Cancelar" : "+ Nueva marca"}
            </button>
          )}
        </div>
        <SearchableSelect
          value={form.marcaId}
          onChange={(val) => handleMarcaChange(val)}
          options={marcasOptions}
          placeholder="Seleccionar marca (opcional)"
          emptyMessage="Sin marcas coincidentes"
          disabled={disabled}
        />
        {showInlineMarca && (
          <div className="mt-1 space-y-1.5 rounded border border-outline-variant bg-surface-container-low p-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={nuevaMarcaNombre}
                onChange={(e) => setNuevaMarcaNombre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCrearMarcaInline();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    resetInlineMarca();
                  }
                }}
                placeholder="Nombre de la nueva marca..."
                disabled={disabled || marcas?.mutating}
                className="h-8 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                autoFocus
              />
              <button
                type="button"
                onClick={handleCrearMarcaInline}
                disabled={disabled || marcas?.mutating}
                className="inline-flex h-8 items-center gap-1 rounded bg-primary px-2.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {marcas?.mutating && <ButtonSpinner />}
                <span>Crear</span>
              </button>
              <button
                type="button"
                onClick={resetInlineMarca}
                disabled={disabled || marcas?.mutating}
                className="h-8 rounded border border-outline bg-surface px-2 text-xs"
              >
                Cancelar
              </button>
            </div>
            {nuevaMarcaError && (
              <p className="text-[11px] text-error">{nuevaMarcaError}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-on-surface-variant">
            Modelo
          </label>
          {canCreateModelo &&
            (form.marcaId ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setShowInlineModelo((prev) => !prev);
                  setNuevoModeloNombre("");
                  setNuevoModeloError("");
                }}
                className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
              >
                {showInlineModelo ? "Cancelar" : "+ Nuevo modelo"}
              </button>
            ) : (
              <span className="text-[11px] text-on-surface-variant/80">
                Elegí marca para crear
              </span>
            ))}
        </div>
        <SearchableSelect
          value={form.modeloId}
          onChange={(val) => setForm((prev) => ({ ...prev, modeloId: val }))}
          options={modelosFiltradosOptions}
          placeholder="Seleccionar modelo (opcional)"
          emptyMessage="Sin modelos coincidentes"
          disabled={disabled}
        />
        {showInlineModelo && form.marcaId && (
          <div className="mt-1 space-y-1.5 rounded border border-outline-variant bg-surface-container-low p-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={nuevoModeloNombre}
                onChange={(e) => setNuevoModeloNombre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCrearModeloInline();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    resetInlineModelo();
                  }
                }}
                placeholder="Nombre del nuevo modelo..."
                disabled={disabled || modelos?.mutating}
                className="h-8 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                autoFocus
              />
              <button
                type="button"
                onClick={handleCrearModeloInline}
                disabled={disabled || modelos?.mutating}
                className="inline-flex h-8 items-center gap-1 rounded bg-primary px-2.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {modelos?.mutating && <ButtonSpinner />}
                <span>Crear</span>
              </button>
              <button
                type="button"
                onClick={resetInlineModelo}
                disabled={disabled || modelos?.mutating}
                className="h-8 rounded border border-outline bg-surface px-2 text-xs"
              >
                Cancelar
              </button>
            </div>
            {nuevoModeloError && (
              <p className="text-[11px] text-error">{nuevoModeloError}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${fieldId}-unidad`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Unidad de medida *
        </label>
        <select
          id={`${fieldId}-unidad`}
          value={form.unidadMedida}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, unidadMedida: e.target.value }))
          }
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
          required
        >
          {unidadesMedidaOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${fieldId}-stock-minimo`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Stock mínimo (alerta)
        </label>
        <input
          id={`${fieldId}-stock-minimo`}
          type="number"
          min={0}
          placeholder="Ej: 5"
          value={form.stockMinimo}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, stockMinimo: e.target.value }))
          }
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
        />
        <span className="text-[11px] text-on-surface-variant">
          Cantidad mínima antes de alertar reposición
        </span>
      </div>

      {esToner && (
        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${fieldId}-tipo-impresion`}
            className="text-xs font-medium text-on-surface-variant"
          >
            Tipo de impresión *
          </label>
          <select
            id={`${fieldId}-tipo-impresion`}
            value={form.tipoImpresion}
            onChange={(e) => handleTipoImpresionChange(e.target.value)}
            disabled={disabled}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
            required
          >
            <option value="">Seleccionar...</option>
            {TIPO_IMPRESION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {requiereColorToner && (
        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${fieldId}-color-toner`}
            className="text-xs font-medium text-on-surface-variant"
          >
            Color de tóner
          </label>
          <input
            id={`${fieldId}-color-toner`}
            placeholder="Ej: Cian, Magenta, Amarillo, Negro"
            value={form.colorToner}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, colorToner: e.target.value }))
            }
            disabled={disabled}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
          />
        </div>
      )}

      <div className="flex flex-col gap-1 md:col-span-2">
        <label
          htmlFor={`${fieldId}-descripcion`}
          className="text-xs font-medium text-on-surface-variant"
        >
          Descripción
        </label>
        <input
          id={`${fieldId}-descripcion`}
          placeholder="Detalle opcional del insumo"
          value={form.descripcion}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, descripcion: e.target.value }))
          }
          disabled={disabled}
          className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
        />
      </div>

      {showObservacionesCompatibilidad && (
        <div className="flex flex-col gap-1 md:col-span-2">
          <label
            htmlFor={`${fieldId}-obs-compat`}
            className="text-xs font-medium text-on-surface-variant"
          >
            Observaciones de compatibilidad (opcional)
          </label>
          <input
            id={`${fieldId}-obs-compat`}
            placeholder="Ej: Compatible solo con versión dúplex"
            value={form.observacionesCompatibilidad ?? ""}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                observacionesCompatibilidad: e.target.value,
              }))
            }
            disabled={disabled}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs disabled:opacity-50"
          />
        </div>
      )}

      <div className="flex items-end">
        <label className="flex h-9 w-full items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
          <input
            type="checkbox"
            checked={Boolean(form.esGenerico)}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, esGenerico: e.target.checked }))
            }
            disabled={disabled}
          />
          Es genérico
        </label>
      </div>

      {showActivo && (
        <div className="flex items-end">
          <label className="flex h-9 w-full items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={Boolean(form.activo)}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, activo: e.target.checked }))
              }
              disabled={disabled}
            />
            Activo
          </label>
        </div>
      )}
    </>
  );
}
