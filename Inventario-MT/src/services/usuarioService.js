// Servicio de usuario: hereda CRUD genérico y agrega la consulta del perfil de la sesión actual.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

// La ruta del perfil identifica al usuario desde la cookie, por eso no recibe un id del navegador.
export const usuarioService = {
  ...createCrudService("/usuario"),
  getPerfil: (options) => api.get("/usuario/perfil", options),
};
