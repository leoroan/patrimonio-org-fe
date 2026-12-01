// Punto de entrada: registra los estilos globales y monta el router de la SPA.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import router from "./router";
import "./index.css";

// StrictMode ayuda a detectar efectos secundarios durante el desarrollo.
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
