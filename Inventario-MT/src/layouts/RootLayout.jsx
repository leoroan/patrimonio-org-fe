import { NavLink, Outlet, useNavigation } from "react-router";

export default function RootLayout() {
  const navigation = useNavigation();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <nav className="mx-auto flex max-w-5xl gap-4 p-4">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              isActive ? "font-bold text-brand" : ""
            }
          >
            Inicio
          </NavLink>
          <NavLink
            to="/about"
            className={({ isActive }) =>
              isActive ? "font-bold text-brand" : ""
            }
          >
            About
          </NavLink>
        </nav>
      </header>

      <main
        className={`mx-auto max-w-5xl p-4 ${navigation.state === "loading" ? "opacity-60" : ""}`}
      >
        <Outlet />
      </main>
    </div>
  );
}
