// Creador inline de Orden de Compra con alta inline de Proveedor para no salir del flujo de remitos.
import { useMemo, useState } from "react";
import { useEmpresa, useOrdenCompra, useProveedor } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { extractCreatedEntityId } from "@/components/insumos/insumoFormUtils";
import { getTodayIsoDate } from "@/pages/explorer/insumos/insumosEasyUtils";
import { showSuccess } from "@/utils/alerts";

const INITIAL_PROVEEDOR_FORM = {
  razonSocial: "",
  nombreFantasia: "",
  cuit: "",
  telefono: "",
  email: "",
};

export default function InlineOrdenCompraCreator({ onCreated, onCancel }) {
  const { can } = useAuth();
  const canVerEmpresa = can(PERMISOS.EMPRESA.VER);
  const canVerProveedor = can(PERMISOS.PROVEEDOR.VER);
  const canCreateProveedor = can(PERMISOS.PROVEEDOR.CREAR);

  const empresas = useEmpresa({
    autoFetch: canVerEmpresa,
    initialParams: { noPagination: true },
  });
  const proveedores = useProveedor({
    autoFetch: canVerProveedor,
    initialParams: { activo: true, noPagination: true },
  });
  const ordenesCompra = useOrdenCompra({ autoFetch: false });

  const [ocForm, setOcForm] = useState(() => ({
    empresaId: "",
    proveedorId: "",
    numero: "",
    fecha: getTodayIsoDate(),
    expediente: "",
    descripcion: "",
  }));
  const [ocError, setOcError] = useState("");

  const [showNewProveedor, setShowNewProveedor] = useState(false);
  const [provForm, setProvForm] = useState(INITIAL_PROVEEDOR_FORM);
  const [provError, setProvError] = useState("");

  const singleEmpresaId =
    empresas.data.length === 1 ? String(getEntityId(empresas.data[0])) : "";
  const effectiveEmpresaId = ocForm.empresaId || singleEmpresaId;

  const empresasOptions = useMemo(
    () =>
      empresas.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: emp.nombre || emp.razonSocial || `Empresa #${eId}`,
        };
      }),
    [empresas.data],
  );

  const proveedoresOptions = useMemo(
    () =>
      proveedores.data.map((prov) => {
        const pId = getEntityId(prov);
        return {
          value: String(pId),
          label: prov.razonSocial || prov.nombreFantasia || `Proveedor #${pId}`,
          sublabel: prov.cuit ? `CUIT ${prov.cuit}` : undefined,
        };
      }),
    [proveedores.data],
  );

  async function handleCrearProveedor() {
    setProvError("");
    const razonSocial = provForm.razonSocial.trim();
    if (!razonSocial) {
      setProvError("La razón social del proveedor es obligatoria.");
      return;
    }

    const payload = {
      razonSocial,
      ...(provForm.nombreFantasia.trim()
        ? { nombreFantasia: provForm.nombreFantasia.trim() }
        : {}),
      ...(provForm.cuit.trim() ? { cuit: provForm.cuit.trim() } : {}),
      ...(provForm.telefono.trim()
        ? { telefono: provForm.telefono.trim() }
        : {}),
      ...(provForm.email.trim() ? { email: provForm.email.trim() } : {}),
      activo: true,
    };

    try {
      const res = await proveedores.create(payload);
      const createdId = extractCreatedEntityId(res);
      if (createdId) {
        setOcForm((prev) => ({ ...prev, proveedorId: String(createdId) }));
      }
      showSuccess("Proveedor creado y seleccionado");
      setProvForm(INITIAL_PROVEEDOR_FORM);
      setShowNewProveedor(false);
    } catch (err) {
      setProvError(extractErrorMessage(err));
    }
  }

  async function handleCrearOrdenCompra() {
    setOcError("");

    if (!effectiveEmpresaId) {
      setOcError("Seleccioná la empresa de la orden de compra.");
      return;
    }
    if (!ocForm.proveedorId) {
      setOcError("Seleccioná o creá un proveedor para la orden de compra.");
      return;
    }
    const numero = ocForm.numero.trim();
    if (!numero) {
      setOcError("El número de orden de compra es obligatorio.");
      return;
    }

    const payload = {
      empresaId: Number(effectiveEmpresaId) || effectiveEmpresaId,
      proveedorId: Number(ocForm.proveedorId) || ocForm.proveedorId,
      numero,
      ...(ocForm.fecha ? { fecha: ocForm.fecha } : {}),
      ...(ocForm.expediente.trim()
        ? { expediente: ocForm.expediente.trim() }
        : {}),
      ...(ocForm.descripcion.trim()
        ? { descripcion: ocForm.descripcion.trim() }
        : {}),
    };

    try {
      const res = await ordenesCompra.create(payload);
      const createdId = extractCreatedEntityId(res);
      showSuccess("Orden de compra creada y seleccionada");
      onCreated?.(createdId ? String(createdId) : "");
    } catch (err) {
      setOcError(extractErrorMessage(err));
    }
  }

  return (
    <div
      role="region"
      aria-label="Nueva orden de compra inline"
      className="space-y-3 rounded border border-primary/30 bg-surface-container-low p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <i className="bi bi-file-earmark-plus text-primary" aria-hidden="true" />
          <h4 className="text-xs font-semibold text-on-surface">
            Nueva orden de compra (sin salir del remito)
          </h4>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-outline bg-surface px-2 py-1 text-[11px] text-on-surface-variant hover:bg-surface-container"
        >
          Cancelar
        </button>
      </div>

      {ocError && (
        <p className="rounded border border-error/30 bg-error/10 px-2.5 py-1.5 text-xs text-error">
          {ocError}
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        {empresas.data.length !== 1 && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-on-surface-variant">
              Empresa *
            </label>
            <SearchableSelect
              value={effectiveEmpresaId}
              onChange={(val) =>
                setOcForm((prev) => ({ ...prev, empresaId: val }))
              }
              options={empresasOptions}
              placeholder="Seleccionar empresa..."
              emptyMessage="Sin empresas disponibles"
              disabled={empresas.loading || ordenesCompra.mutating}
            />
          </div>
        )}

        <div className="flex flex-col gap-1 md:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-on-surface-variant">
              Proveedor *
            </label>
            {canCreateProveedor && (
              <button
                type="button"
                disabled={ordenesCompra.mutating}
                onClick={() => {
                  setShowNewProveedor((prev) => !prev);
                  setProvError("");
                }}
                className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
              >
                {showNewProveedor ? "Cerrar nuevo proveedor" : "+ Nuevo proveedor"}
              </button>
            )}
          </div>
          <SearchableSelect
            value={ocForm.proveedorId}
            onChange={(val) =>
              setOcForm((prev) => ({ ...prev, proveedorId: val }))
            }
            options={proveedoresOptions}
            placeholder={
              proveedores.loading
                ? "Cargando proveedores..."
                : "Seleccionar proveedor..."
            }
            emptyMessage="Sin proveedores coincidentes"
            disabled={proveedores.loading || ordenesCompra.mutating}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-on-surface-variant">
            Número de OC *
          </label>
          <input
            type="text"
            placeholder="Ej. OC-2026-014"
            value={ocForm.numero}
            onChange={(e) =>
              setOcForm((prev) => ({ ...prev, numero: e.target.value }))
            }
            disabled={ordenesCompra.mutating}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-on-surface-variant">
            Fecha
          </label>
          <input
            type="date"
            value={ocForm.fecha}
            onChange={(e) =>
              setOcForm((prev) => ({ ...prev, fecha: e.target.value }))
            }
            disabled={ordenesCompra.mutating}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-on-surface-variant">
            Expediente (opcional)
          </label>
          <input
            type="text"
            placeholder="Ej. EXP-2026-102"
            value={ocForm.expediente}
            onChange={(e) =>
              setOcForm((prev) => ({ ...prev, expediente: e.target.value }))
            }
            disabled={ordenesCompra.mutating}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
          />
        </div>

        <div className="flex flex-col gap-1 md:col-span-3">
          <label className="text-xs font-medium text-on-surface-variant">
            Descripción (opcional)
          </label>
          <input
            type="text"
            placeholder="Ej. Compra trimestral de tóners y resmas"
            value={ocForm.descripcion}
            onChange={(e) =>
              setOcForm((prev) => ({ ...prev, descripcion: e.target.value }))
            }
            disabled={ordenesCompra.mutating}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
          />
        </div>
      </div>

      {showNewProveedor && canCreateProveedor && (
        <div className="space-y-2.5 rounded border border-outline-variant bg-surface p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface">
              Alta rápida de proveedor
            </span>
            <button
              type="button"
              onClick={() => {
                setShowNewProveedor(false);
                setProvError("");
              }}
              className="text-[11px] text-on-surface-variant hover:underline"
            >
              Cancelar
            </button>
          </div>

          {provError && <p className="text-xs text-error">{provError}</p>}

          <div className="grid gap-2 md:grid-cols-4">
            <input
              type="text"
              placeholder="Razón social *"
              value={provForm.razonSocial}
              onChange={(e) =>
                setProvForm((prev) => ({
                  ...prev,
                  razonSocial: e.target.value,
                }))
              }
              disabled={proveedores.mutating}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
            />
            <input
              type="text"
              placeholder="CUIT (opcional)"
              value={provForm.cuit}
              onChange={(e) =>
                setProvForm((prev) => ({ ...prev, cuit: e.target.value }))
              }
              disabled={proveedores.mutating}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              type="text"
              placeholder="Nombre fantasía (opcional)"
              value={provForm.nombreFantasia}
              onChange={(e) =>
                setProvForm((prev) => ({
                  ...prev,
                  nombreFantasia: e.target.value,
                }))
              }
              disabled={proveedores.mutating}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              type="text"
              placeholder="Teléfono (opcional)"
              value={provForm.telefono}
              onChange={(e) =>
                setProvForm((prev) => ({ ...prev, telefono: e.target.value }))
              }
              disabled={proveedores.mutating}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              type="email"
              placeholder="Email (opcional)"
              value={provForm.email}
              onChange={(e) =>
                setProvForm((prev) => ({ ...prev, email: e.target.value }))
              }
              disabled={proveedores.mutating}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
            />
            <button
              type="button"
              onClick={handleCrearProveedor}
              disabled={proveedores.mutating}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {proveedores.mutating && <ButtonSpinner />}
              <span>Guardar proveedor</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant pt-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={ordenesCompra.mutating}
          className="h-8 rounded border border-outline bg-surface px-3 text-xs text-on-surface hover:bg-surface-container disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleCrearOrdenCompra}
          disabled={ordenesCompra.mutating}
          className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
        >
          {ordenesCompra.mutating && <ButtonSpinner />}
          <span>Crear y seleccionar OC</span>
        </button>
      </div>
    </div>
  );
}
