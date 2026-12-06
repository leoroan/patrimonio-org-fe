// Ficha raíz de empresa: articula direcciones, edificios, categorías de bien, estructura y dependencias.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  useCategoriaBien,
  useDireccion,
  useEdificio,
  useEmpresa,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import JsonPreview from "@/components/base/JsonPreview";
import DetailSkeleton from "@/components/base/DetailSkeleton";

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
  const empresa = useEmpresa();
  const direcciones = useDireccion();
  const edificios = useEdificio();
  const categorias = useCategoriaBien();

  const [activeTab, setActiveTab] = useState("direcciones");
  const [dirForm, setDirForm] = useState({ nombre: "", codigo: "" });
  const [ediForm, setEdiForm] = useState({ nombre: "", direccionPostal: "" });
  const [catForm, setCatForm] = useState({ nombre: "", descripcion: "" });

  const { fetchOne, fetchEstructura, fetchDependencias } = empresa;
  const { fetchAll: fetchDirecciones } = direcciones;
  const { fetchAll: fetchEdificios } = edificios;
  const { fetchAll: fetchCategorias } = categorias;

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    fetchEstructura(id).catch(() => {});
    fetchDependencias(id).catch(() => {});
    fetchDirecciones({ empresaId: id, page: 1, limit: 10 }).catch(() => {});
    fetchEdificios({ empresaId: id, page: 1, limit: 10 }).catch(() => {});
    fetchCategorias({ empresaId: id, page: 1, limit: 10 }).catch(() => {});
  }, [
    id,
    fetchOne,
    fetchEstructura,
    fetchDependencias,
    fetchDirecciones,
    fetchEdificios,
    fetchCategorias,
  ]);

  const dirsEmpresa = direcciones.data.filter(
    (d) => !d.empresaId || String(d.empresaId) === String(id),
  );
  const edisEmpresa = edificios.data.filter(
    (e) => !e.empresaId || String(e.empresaId) === String(id),
  );
  const catsEmpresa = categorias.data.filter(
    (c) => !c.empresaId || String(c.empresaId) === String(id),
  );

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const d of direcciones.data) map.set(String(getEntityId(d)), d);
    return map;
  }, [direcciones.data]);

  const categoriaMap = useMemo(() => {
    const map = new Map();
    for (const c of categorias.data) map.set(String(getEntityId(c)), c);
    return map;
  }, [categorias.data]);

  async function handleCrearDireccion(event) {
    event.preventDefault();
    if (!dirForm.nombre.trim()) return;
    try {
      await empresa.crearDireccion(id, {
        nombre: dirForm.nombre.trim(),
        ...(dirForm.codigo.trim() ? { codigo: dirForm.codigo.trim() } : {}),
      });
      setDirForm({ nombre: "", codigo: "" });
      await direcciones.fetchAll({
        empresaId: id,
        page: 1,
        limit: direcciones.pagination?.limit ?? 10,
      });
    } catch {
      // Error reflejado por el hook.
    }
  }

  async function handleCrearEdificio(event) {
    event.preventDefault();
    if (!ediForm.nombre.trim()) return;
    try {
      await empresa.crearEdificio(id, {
        nombre: ediForm.nombre.trim(),
        ...(ediForm.direccionPostal.trim()
          ? { direccion: ediForm.direccionPostal.trim() }
          : {}),
      });
      setEdiForm({ nombre: "", direccionPostal: "" });
      await edificios.fetchAll({
        empresaId: id,
        page: 1,
        limit: edificios.pagination?.limit ?? 10,
      });
    } catch {
      // Error reflejado por el hook.
    }
  }

  async function handleCrearCategoria(event) {
    event.preventDefault();
    if (!catForm.nombre.trim()) return;
    try {
      await empresa.crearCategoriaBien(id, {
        nombre: catForm.nombre.trim(),
        ...(catForm.descripcion.trim()
          ? { descripcion: catForm.descripcion.trim() }
          : {}),
      });
      setCatForm({ nombre: "", descripcion: "" });
      await categorias.fetchAll({
        empresaId: id,
        page: 1,
        limit: categorias.pagination?.limit ?? 10,
      });
    } catch {
      // Error reflejado por el hook.
    }
  }

  const tabs = [
    {
      key: "direcciones",
      label: "Direcciones",
      count: direcciones.pagination?.total ?? dirsEmpresa.length,
    },
    {
      key: "edificios",
      label: "Edificios",
      count: edificios.pagination?.total ?? edisEmpresa.length,
    },
    {
      key: "categorias",
      label: "Categorías de bien",
      count: categorias.pagination?.total ?? catsEmpresa.length,
    },
    { key: "estructura", label: "Estructura y dependencias" },
  ];

  const registro = empresa.item;

  if (!registro && !empresa.error) {
    return <DetailSkeleton cards={2} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización · Agregado raíz"
        title={
          registro
            ? `Empresa: ${registro.nombre || registro.razonSocial || `#${id}`}`
            : `Empresa #${id}`
        }
        description="Gestión relacional directa de las direcciones organizativas, edificios y clasificador patrimonial pertenecientes a esta empresa."
        backTo="/organizacion/empresas"
        backLabel="Volver a empresas"
      />

      <ErrorMessage
        message={extractErrorMessage(
          empresa.error ||
            direcciones.error ||
            edificios.error ||
            categorias.error,
        )}
      />
      {empresa.loading && (
        <LoadingSpinner label="Cargando datos de empresa..." />
      )}

      {registro && (
        <SectionCard title="Datos institucionales">
          <dl className="grid gap-3 text-xs md:grid-cols-4">
            <div>
              <dt className="text-on-surface-variant">ID</dt>
              <dd className="font-medium">{getEntityId(registro)}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Nombre / Razón social</dt>
              <dd className="font-medium">
                {registro.nombre || registro.razonSocial || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">CUIT</dt>
              <dd className="font-medium tabular-nums">
                {registro.cuit || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Estado</dt>
              <dd className="font-medium">{formatEstadoActivo(registro)}</dd>
            </div>
          </dl>
        </SectionCard>
      )}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "direcciones" && (
        <SectionCard
          title="Direcciones de la empresa"
          subtitle="Creación anidada mediante POST /empresa/:id/direcciones"
          actions={
            <Link
              to="/organizacion/direcciones"
              className="text-xs text-primary underline"
            >
              Ir a gestión completa de direcciones
            </Link>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.DIRECCION)) && (
            <form
              onSubmit={handleCrearDireccion}
              className="flex flex-wrap gap-2"
            >
              <input
                placeholder="Nombre de la dirección *"
                value={dirForm.nombre}
                onChange={(e) =>
                  setDirForm({ ...dirForm, nombre: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
                required
              />
              <input
                placeholder="Código"
                value={dirForm.codigo}
                onChange={(e) =>
                  setDirForm({ ...dirForm, codigo: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Agregar dirección
              </button>
            </form>
          )}
          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              {
                key: "direccionPadre",
                label: "Dirección padre",
                render: (r) => {
                  if (!r.direccionPadreId && !r.direccionPadre) return "Raíz";
                  const padre =
                    r.direccionPadre ||
                    direccionMap.get(String(r.direccionPadreId ?? ""));
                  return (
                    padre?.nombre ||
                    (r.direccionPadreId
                      ? `Dirección #${r.direccionPadreId}`
                      : "Raíz")
                  );
                },
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={dirsEmpresa}
            loading={direcciones.loading}
          />
          <Pagination
            pagination={direcciones.pagination}
            onPageChange={direcciones.setPage}
            onLimitChange={direcciones.setLimit}
            loading={direcciones.loading}
          />
        </SectionCard>
      )}

      {activeTab === "edificios" && (
        <SectionCard
          title="Edificios de la empresa"
          subtitle="Creación anidada mediante POST /empresa/:id/edificios"
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.EDIFICIO)) && (
            <form
              onSubmit={handleCrearEdificio}
              className="flex flex-wrap gap-2"
            >
              <input
                placeholder="Nombre del edificio *"
                value={ediForm.nombre}
                onChange={(e) =>
                  setEdiForm({ ...ediForm, nombre: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
                required
              />
              <input
                placeholder="Domicilio"
                value={ediForm.direccionPostal}
                onChange={(e) =>
                  setEdiForm({ ...ediForm, direccionPostal: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Agregar edificio
              </button>
            </form>
          )}
          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              {
                key: "direccion",
                label: "Domicilio",
                render: (r) => r.direccion || r.domicilio || "—",
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={edisEmpresa}
            loading={edificios.loading}
            renderActions={(r) => (
              <Link
                to={`/infraestructura/edificios/${getEntityId(r)}`}
                className="rounded border border-primary px-2 py-1 text-xs text-primary"
              >
                Ver detalle
              </Link>
            )}
          />
          <Pagination
            pagination={edificios.pagination}
            onPageChange={edificios.setPage}
            onLimitChange={edificios.setLimit}
            loading={edificios.loading}
          />
        </SectionCard>
      )}

      {activeTab === "categorias" && (
        <SectionCard
          title="Categorías de bien de la empresa"
          subtitle="Creación anidada mediante POST /empresa/:id/categorias-bien"
          actions={
            <Link
              to="/inventario/categorias"
              className="text-xs text-primary underline"
            >
              Ir al clasificador de categorías
            </Link>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN)) && (
            <form
              onSubmit={handleCrearCategoria}
              className="flex flex-wrap gap-2"
            >
              <input
                placeholder="Nombre de categoría *"
                value={catForm.nombre}
                onChange={(e) =>
                  setCatForm({ ...catForm, nombre: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
                required
              />
              <input
                placeholder="Descripción"
                value={catForm.descripcion}
                onChange={(e) =>
                  setCatForm({ ...catForm, descripcion: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-sm"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Agregar categoría
              </button>
            </form>
          )}
          <DataTable
            columns={[
              { key: "nombre", label: "Nombre" },
              {
                key: "nivel",
                label: "Categoría padre",
                render: (r) => {
                  if (!r.categoriaPadreId && !r.categoriaPadre)
                    return "General";
                  const padre =
                    r.categoriaPadre ||
                    categoriaMap.get(String(r.categoriaPadreId ?? ""));
                  return (
                    padre?.nombre || `Subcategoría (#${r.categoriaPadreId})`
                  );
                },
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={catsEmpresa}
            loading={categorias.loading}
          />
          <Pagination
            pagination={categorias.pagination}
            onPageChange={categorias.setPage}
            onLimitChange={categorias.setLimit}
            loading={categorias.loading}
          />
        </SectionCard>
      )}

      {activeTab === "estructura" && (
        <SectionCard title="Estructura arbórea y control de dependencias">
          <div className="space-y-3">
            <JsonPreview
              label="Estructura organizacional (/estructura)"
              data={empresa.estructura}
              defaultOpen
            />
            <JsonPreview
              label="Dependencias activas (/dependencias)"
              data={empresa.dependencias}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
