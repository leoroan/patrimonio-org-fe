// Tarjeta institucional centrada para vistas públicas de autenticación y cuenta.

const ICON_VARIANT_CLASSES = {
  primary: "bg-primary-container text-primary",
  success: "bg-success-container text-success",
  error: "bg-error-container text-error",
  warning: "bg-warning-container text-warning",
};

export default function AuthCardLayout({
  icon,
  iconVariant = "primary",
  title,
  subtitle,
  footer,
  children,
}) {
  const badgeClasses =
    ICON_VARIANT_CLASSES[iconVariant] ?? ICON_VARIANT_CLASSES.primary;

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center px-4 py-8">
      <div className="w-full overflow-hidden rounded-xl border border-outline-variant bg-surface shadow-sm">
        <div className="border-b border-outline-variant bg-surface-container-low px-6 py-6 text-center">
          <div
            className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${badgeClasses}`}
          >
            <i className={`bi ${icon} text-xl`} aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs text-on-surface-variant">{subtitle}</p>
          )}
        </div>

        <div className="space-y-5 p-6">{children}</div>

        {footer && (
          <div className="border-t border-outline-variant bg-surface-container-low px-6 py-3.5 text-center text-xs text-on-surface-variant">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
}
