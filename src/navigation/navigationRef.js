import { createNavigationContainerRef } from '@react-navigation/native';

// Referencia de navegación accesible fuera de React (por ejemplo, desde los
// interceptores de Axios en src/utils/client.js cuando la sesión vence).
// Vive en su propio módulo para no crear un ciclo client -> NavigationStack -> screens -> client.
export const navigationRef = createNavigationContainerRef();

export default navigationRef;
