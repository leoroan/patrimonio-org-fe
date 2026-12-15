// Modal reutilizable de alta rápida de catálogos (Marca, Modelo, Categoría general y Subcategoría).
import { useEffect, useId, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import {
  categoriaBienService,
  marcaService,
  modeloService,
} from "@/services";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import ErrorMessage from "@/components/ErrorMessage";
import { unwrapEntity } from "@/components/Explorer/explorerUtils";
import { showSuccess } from "@/utils/alerts";

const MODE_CONFIG = Object.freeze({
  marca: {
    title: "Nueva marca",
    subtitle: "Registrá un fabricante para seleccionarlo inmediatamente.",
    badge: "Catálogo · Marca",
    nameLabel: "Nombre de la marca *",
    namePlaceholder: "Ej. Lenovo, HP, Dell",
    submitLabel: "Crear marca",
    successMessage: "Marca creada correctamente",
    queryResource: "marca",
  },
  modelo: {
    title: "Nuevo modelo",
    subtitle: "Registrá un modelo asociado a la marca seleccionada.",
    badge: "Catálogo · Modelo",
    nameLabel: "Nombre del modelo *",
    namePlaceholder: "Ej. ThinkPad E14 Gen 5",
    submitLabel: "Crear modelo",
    successMessage: "Modelo creado correctamente",
    queryResource: "modelo",
  },
  categoriaGeneral: {
    title: "Nueva categoría general",
    subtitle: "Creá una categoría raíz para clasificar bienes patrimoniales.",
    badge: "Catálogo · Categoría",
    nameLabel: "Nombre de la categoría *",
    namePlaceholder: "Ej. Informática, Mobiliario",
    submitLabel: "Crear categoría",
    successMessage: "Categoría creada correctamente",
    queryResource: "categoriabien",
  },
  subcategoria: {
    title: "Nueva subcategoría",
    subtitle: "Creá una subcategoría dependiente de la categoría general seleccionada.",
    badge: "Catálogo · Subcategoría",
    nameLabel: "Nombre de la subcategoría *",
    namePlaceholder: "Ej. Notebooks, Monitores",
    submitLabel: "Crear subcategoría",
    successMessage: "Subcategoría creada correctamente",
    queryResource: "categoriabien",
  },
});

const INITIAL_FIELDS = Object.freeze({
  nombre: "",
  codigo: "",
  codigoFabricante: "",
  descripcion: "",
  categoriaBienId: "",
});

export default function QuickCatalogCreateModal({
  open = false,
  mode = null,
  onClose,
  onCreated,
  parentMarca = null,
  parentCategoriaGeneral = null,
  defaultCategoriaBienId = "",
  categorias = [],
}) {
  const queryClient = useQueryClient();
  const formId = useId();
  const [fields, setFields] = useState(() => ({ ...INITIAL_FIELDS }));
  const [formError, setFormError] = useState("");

  const config = mode ? MODE_CONFIG[mode] : null;

  useEffect(() => {
    if (!open) return;
    setFields({
      ...INITIAL_FIELDS,
      categoriaBienId:
        mode === "modelo" && defaultCategoriaBienId
          ? String(defaultCategoriaBienId)
          : "",
    });
    setFormError("");
  }, [open, mode, defaultCategoriaBienId]);

  const categoriaOptions = useMemo(() => {
    if (mode !== "modelo" || !Array.isArray(categorias)) return [];
    const byId = new Map(
      categorias.map((c) => [String(getEntityId(c)), c]),
    );
    return categorias.map((c) => {
      const id = String(getEntityId(c));
      const parent = c.categoriaPadreId
        ? byId.get(String(c.categoriaPadreId))
        : null;
      return {
        value: id,
        label: c.nombre || `Categoría #${id}`,
        sublabel: parent ? `En ${parent.nombre}` : "Categoría general",
      };
    });
  }, [mode, categorias]);

  const mutation = useMutation({
    mutationFn: async (payload) => {
      if (mode === "marca") {
        return marcaService.create(payload);
      }
      if (mode === "modelo") {
        return modeloService.create(payload);
      }
      if (mode === "categoriaGeneral" || mode === "subcategoria") {
        return categoriaBienService.create(payload);
      }
      throw new Error("Modo de creación de catálogo no soportado.");
    },
    onSuccess: async (response) => {
      const created = unwrapEntity(response);
      if (config?.queryResource) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.all(config.queryResource),
        });
      }
      showSuccess(config?.successMessage || "Registro creado correctamente");
      onCreated?.(created, mode);
      onClose?.();
    },
    onError: (err) => {
      setFormError(extractErrorMessage(err));
    },
  });

  if (!open || !config) return null;

  const isBusy = mutation.isPending;

  function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const nombre = fields.nombre.trim();
    if (!nombre) {
      setFormError("El nombre es obligatorio.");
      return;
    }

    if (mode === "marca") {
      mutation.mutate({
        nombre,
        descripcion: fields.descripcion.trim() || null,
        activo: true,
      });
      return;
    }

    if (mode === "modelo") {
      if (!parentMarca?.id) {
        setFormError("Seleccioná una marca antes de crear un modelo.");
        return;
      }
      const catId = fields.categoriaBienId;
      if (!catId) {
        setFormError("Seleccioná la categoría asociada al modelo.");
        return;
      }
      mutation.mutate({
        marcaId: Number(parentMarca.id) || parentMarca.id,
        categoriaBienId: Number(catId) || catId,
        nombre,
        ...(fields.codigoFabricante.trim()
          ? { codigoFabricante: fields.codigoFabricante.trim() }
          : {}),
        ...(fields.descripcion.trim()
          ? { descripcion: fields.descripcion.trim() }
          : {}),
        activo: true,
      });
      return;
    }

    if (mode === "categoriaGeneral") {
      mutation.mutate({
        nombre,
        naturaleza: "PATRIMONIAL",
        ...(fields.codigo.trim() ? { codigo: fields.codigo.trim() } : {}),
        ...(fields.descripcion.trim()
          ? { descripcion: fields.descripcion.trim() }
          : {}),
        categoriaPadreId: null,
      });
      return;
    }

    if (mode === "subcategoria") {
      if (!parentCategoriaGeneral?.id) {
        setFormError(
          "Seleccioná una categoría general antes de crear una subcategoría.",
        );
        return;
      }
      mutation.mutate({
        nombre,
        naturaleza: parentCategoriaGeneral.naturaleza || "PATRIMONIAL",
        ...(fields.codigo.trim() ? { codigo: fields.codigo.trim() } : {}),
        ...(fields.descripcion.trim()
          ? { descripcion: fields.descripcion.trim() }
          : {}),
        categoriaPadreId:
          Number(parentCategoriaGeneral.id) || parentCategoriaGeneral.id,
      });
    }
  }

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      busy={isBusy}
      maxWidthClass="max-w-lg"
      title={config.title}
      subtitle={config.subtitle}
      badge={
        <span className="inline-flex rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-medium text-primary">
          {config.badge}
        </span>
      }
      footer={
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onClose?.()}
            className="inline-flex h-9 items-center rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isBusy}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
          >
            {isBusy ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-plus-circle" aria-hidden="true" />
            )}
            <span>{config.submitLabel}</span>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {formError && <ErrorMessage message={formError} />}

        {mode === "modelo" && parentMarca && (
          <div className="flex items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs">
            <span className="text-on-surface-variant">Marca seleccionada</span>
            <span className="font-semibold text-on-surface">
              {parentMarca.nombre}
            </span>
          </div>
        )}

        {mode === "subcategoria" && parentCategoriaGeneral && (
          <div className="flex items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs">
            <span className="text-on-surface-variant">Categoría general</span>
            <span className="font-semibold text-on-surface">
              {parentCategoriaGeneral.nombre}
            </span>
          </div>
        )}

        <div className="space-y-1">
          <label
            htmlFor={`${formId}-nombre`}
            className="block text-xs font-medium text-on-surface-variant"
          >
            {config.nameLabel}
          </label>
          <input
            id={`${formId}-nombre`}
            type="text"
            required
            autoFocus
            disabled={isBusy}
            value={fields.nombre}
            onChange={(e) => setFields({ ...fields, nombre: e.target.value })}
            placeholder={config.namePlaceholder}
            className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
          />
        </div>

        {mode === "modelo" && (
          <>
            <div className="space-y-1">
              <span className="block text-xs font-medium text-on-surface-variant">
                Categoría del bien *
              </span>
              <SearchableSelect
                value={fields.categoriaBienId}
                onChange={(val) =>
                  setFields({ ...fields, categoriaBienId: val })
                }
                options={categoriaOptions}
                disabled={isBusy}
                required
                placeholder="Seleccionar categoría..."
                emptyMessage="Sin categorías disponibles"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`${formId}-codfab`}
                className="block text-xs font-medium text-on-surface-variant"
              >
                Código de fabricante (opcional)
              </label>
              <input
                id={`${formId}-codfab`}
                type="text"
                disabled={isBusy}
                value={fields.codigoFabricante}
                onChange={(e) =>
                  setFields({ ...fields, codigoFabricante: e.target.value })
                }
                placeholder="Ej. 21JK0012AR"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
              />
            </div>
          </>
        )}

        {(mode === "categoriaGeneral" || mode === "subcategoria") && (
          <div className="space-y-1">
            <label
              htmlFor={`${formId}-codigo`}
              className="block text-xs font-medium text-on-surface-variant"
            >
              Código (opcional)
            </label>
            <input
              id={`${formId}-codigo`}
              type="text"
              disabled={isBusy}
              value={fields.codigo}
              onChange={(e) => setFields({ ...fields, codigo: e.target.value })}
              placeholder="Ej. INF-NB"
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
            />
          </div>
        )}

        <div className="space-y-1">
          <label
            htmlFor={`${formId}-descripcion`}
            className="block text-xs font-medium text-on-surface-variant"
          >
            Descripción (opcional)
          </label>
          <textarea
            id={`${formId}-descripcion`}
            rows={2}
            disabled={isBusy}
            value={fields.descripcion}
            onChange={(e) =>
              setFields({ ...fields, descripcion: e.target.value })
            }
            placeholder="Breve detalle adicional..."
            className="w-full rounded border border-outline bg-surface px-2.5 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
          />
        </div>
      </form>
    </ModalBase>
  );
}
