import { createBrowserRouter } from "react-router";
import RootLayout from "@/layouts/RootLayout";
import NotFound from "@/pages/NotFound";

const router = createBrowserRouter([
  {
    path: "/",
    Component: RootLayout,
    ErrorBoundary: NotFound,
    children: [
      { index: true, lazy: () => import("@/pages/Home") },
      { path: "about", lazy: () => import("@/pages/About") },
    ],
  },
]);

export default router;
