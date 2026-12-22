// Detecta respuestas con las que gzapi indica que la sesión ya no sirve.
//
// Estados reales de la API (verificados):
// - 400 "SESSION_NO_VALIDA": verifyToken lanza ante token vencido, firma inválida o
//   token malformado, y checkJwt responde desde su catch. Es el estado normal
//   cuando el JWT vence.
// - 403 "TOKEN_NO_VALIDO_O_SIN_PERMISOS" / "USUARIO_NO_ACTIVO": checkPermission.
// - 401: checkJwt. Hoy no se alcanza (verifyToken no atrapa), pero se mantiene por
//   si el middleware cambia.
// - 403 "PERMISO_NO_ENCONTRADO" es una negación legítima: NO cierra la sesión.
//
// El login queda excluido: usa 401/403 para credenciales o usuario inactivo y la
// pantalla de Login necesita ese error para mostrarlo.
const INVALID_SESSION_BODIES = [
  'SESSION_NO_VALIDA',
  'TOKEN_NO_VALIDO_O_SIN_PERMISOS',
  'USUARIO_NO_ACTIVO'
];

const isLoginRequest = (url) => String(url || '').includes('/auth/login');

const isSessionInvalidatedResponse = (error) => {
  const response = error?.response;
  if (!response) {
    // Sin respuesta no hay sesión invalidada: es red, timeout o cancelación.
    return false;
  }

  if (isLoginRequest(error?.config?.url)) {
    return false;
  }

  if (response.status === 401) {
    return true;
  }

  return INVALID_SESSION_BODIES.includes(response.data);
};

export { INVALID_SESSION_BODIES, isSessionInvalidatedResponse };

export default isSessionInvalidatedResponse;
