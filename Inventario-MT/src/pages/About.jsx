// Página pública que resume las decisiones técnicas de la aplicación.
export const About = () => {
  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-semibold text-on-surface">
        Acerca de esta aplicación
      </h1>
      <p className="max-w-2xl text-sm text-on-surface-variant">
        La base usa React Router en modo data y se comunica con la API mediante
        un cliente compartido. La autenticación se apoya en cookies protegidas
        por el backend.
      </p>
    </section>
  );
};

// React Router carga este componente de forma diferida al visitar /about.
export const Component = About;
