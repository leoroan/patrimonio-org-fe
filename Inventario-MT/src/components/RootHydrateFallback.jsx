// Fallback visual mostrado durante la hidratación inicial del loader raíz.
import LoadingSpinner from "@/components/LoadingSpinner";

export default function RootHydrateFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-on-surface">
      <LoadingSpinner label="Cargando aplicación" />
    </div>
  );
}
