# Ticket — Mejora de inputs y formularios

## Ficha

- **Tipo**: ticket de diseño + plan de implementación
- **Estado**: propuesta (pendiente de aprobación)
- **Fecha**: 2026-12-31
- **Rama**: `docs/plan-mejora-inputs-formularios`
- **Base**: `fix/thermal-ticket-many-items` (`807eba8`)
- **Skills aplicadas**: `impeccable` (modo Operate, plataforma nativa adaptativa) y `design-taste-frontend` (Taste 2.6)
- **Alcance**: frontend React Native (Expo 49 / RN 0.72). Sin cambios de backend, sin dependencias nuevas.
- **Contexto de diseño**: el repo todavía no tiene `PRODUCT.md` ni `DESIGN.md`; este ticket crea `docs/DESIGN.md` como parte de F0.

---

## 1. Resumen ejecutivo

Los formularios de la app funcionan, pero cada pantalla resolvió sus inputs por su cuenta: hoy hay **70 `<TextInput>` repartidos en 36 archivos**, cada uno con su propio estilo, medidas, colores y manejo de errores. Los dos componentes de selección especial, `InputSelect` e `InputSelectAdd`, concentran los peores síntomas: campos que dejan de poder enfocarse, listas que se cierran al escribir, spinners que quedan colgados ante un error de red, dos implementaciones casi idénticas de ~300 líneas y una API de `value` que significa cosas distintas según la pantalla (ID en `NewProduct`, descripción en `EditProduct`), lo que rompe el botón "Modificar" en edición.

El plan propone una única base de campos de formulario (`FormField`, `TextField`, `SearchField`, `FormSection`, `FormActions`) con tokens de diseño reales, y un único `CatalogSelect` que reemplaza a `InputSelect` e `InputSelectAdd` con una hoja inferior (bottom sheet) buscable, estados completos y accesibilidad nativa. La migración se hace por fases: fundaciones → selects → formularios de entidad → formularios operativos → búsquedas → pulido y QA manual.

**Resultado esperado**: formularios predecibles, cómodos en celular y con teclado abierto, con un solo lenguaje visual y sin los defectos funcionales de los selects actuales.

---

## 2. Objetivo y no-objetivos

### Objetivo

1. Unificar todos los campos de formulario bajo primitivas compartidas con tokens de color, tipografía, espaciado, radios y alturas mínimas.
2. Rediseñar la selección de catálogos (`categoría`, `marca`, `proveedor`) como una experiencia móvil nativa: abrir, buscar, elegir, crear, renombrar y quitar sin pelear con el teclado ni con el scroll.
3. Corregir los defectos funcionales de `InputSelect` e `InputSelectAdd` y eliminar la duplicación.
4. Hacer consistentes etiquetas, obligatoriedad, errores inline, teclados por tipo de dato y copy en español.
5. Cumplir accesibilidad mínima: etiquetas accesibles, áreas táctiles de 48 dp, contraste AA y estados anunciados.

### No-objetivos

- Rediseño visual de toda la app fuera de los formularios.
- Tema oscuro (los tokens quedan preparados, la implementación queda para otro ticket).
- Cambios de backend, de payloads de la API o de reglas de negocio.
- Dependencias nuevas de UI: se usa `Modal` de React Native, `react-native-safe-area-context` y `react-native-vector-icons`, ya instalados.
- Automatizar el pipeline de tests/lint/typecheck: el repo no tiene scripts para eso (`AGENTS.md`); la verificación de este ticket es manual en Expo/Android.

---

## 3. Diagnóstico (evidencia verificada)

### 3.1 Inventario

- **70 `<TextInput>` en 36 archivos** de `src/` (conteo sobre el código actual).
- **9 archivos usan Formik** (`useFormik`): Login, NewClient, EditClient, NewUser, EditUser, NewProduct, EditProduct, SelectClient, UpdatePrice.
- **`InputSelect`**: 3 usos, todos en `src/components/UpdatePrice.js:76-99`.
- **`InputSelectAdd`**: 6 usos, en `src/screens/NewProduct.js:236-270` y `src/screens/EditProduct.js:209-243`.
- **Formik + Yup** solo en clientes/usuarios; productos y `UpdatePrice` validan a mano y publican un `setAlert` global.
- **Props de teclado**: `keyboardType` aparece 26 veces, `autoCapitalize` 2, `returnKeyType` 4, `accessibilityRole` 70 (en todo `src/`, no solo inputs).

### 3.2 Problemas sistémicos de los formularios

1. **Estilos duplicados y divergentes.** Cada pantalla redefine `styles.input` y `styles.fieldLabel` con variaciones: borde `#D9D9D9` vs `#e5e7eb`, padding `10` vs `paddingHorizontal: 15 / paddingVertical: 5`, texto `#7F8487`. Ejemplos: `src/screens/NewProduct.js:372-382`, `src/screens/NewClient.js:327-334`, `src/components/InputSelect.js:135-145`, `src/components/UpdatePrice.js:173-183`.
2. **Alturas por debajo del mínimo táctil.** Los inputs de producto usan `paddingVertical: 5` con `fontSize: 14` (~31 dp reales). El botón de agregar teléfono mide 40×40 (`src/components/PhoneEditor.js:107-115`). El chevron de los selects no tiene `hitSlop` (`InputSelect.js:100-102`).
3. **Contraste insuficiente.** `#7F8487` sobre blanco = **3.78:1** (falla AA para texto normal; se usa en valor de input, labels y acciones). `#9CA3AF` sobre blanco = **2.54:1**; `#EF4444` (texto de error 12 px) = **3.76:1**; bordes `#D9D9D9` = **1.41:1** y `#e5e7eb` = **1.24:1** (WCAG 1.4.11 pide 3:1 para controles). El azul de marca `#2366CB` con blanco = 5.48:1, correcto.
4. **Validación sin campo.** `NewProduct.js:89-105` y `EditProduct.js:68-84` validan en `onSubmit` y avisan con `dispatch(setAlert(...))`; el usuario no sabe qué campo falta. En cambio `NewClient.js:163-172` y `NewUser.js:142-173` sí muestran error inline con Yup. Dos experiencias para el mismo problema.
5. **Etiquetas que desaparecen.** `Login.js:115-133` usa solo `placeholder` como etiqueta; en el resto hay `<Text>` de etiqueta, pero sin asociación accesible (`accessibilityLabel`/`labelledBy`) y con marcadores de obligatoriedad mezclados: `*` en productos y usuarios, `(Obligatorio)` en `NewClient.js:159`, `(Opcional)` en varios.
6. **Numéricos frágiles.** `NewProduct.js:160-166` filtra con `!isNaN(text)` (que acepta `''` y espacios), inicializa `stock`, `precioBulto`, `precioCompra`, etc. en `0` (`NewProduct.js:73-87`), por lo que el campo muestra "0" y obliga a borrar antes de escribir; usa `keyboardType="numeric"` sin separador decimal en precios. `EditProduct.js:146-165` ni siquiera filtra.
7. **Teclado sin manejo.** Las pantallas de producto (`NewProduct.js:135`, `EditProduct.js:124`) no usan `KeyboardAvoidingView` ni `keyboardShouldPersistTaps`; el botón de guardar puede quedar tapado. No hay cadena de foco (`returnKeyType`/`onSubmitEditing`) ni scroll al campo enfocado.
8. **Sin tokens.** En `src/` hay 144 usos de `#2563EB`, 85 de `#7F8487`, 43 de `#E5E7EB`, 26 de `#2366CB`… dos azules primarios conviven (`#2563eb` en headers, `#2366CB` en botones) y los colores de estado varían por pantalla.

### 3.3 `InputSelect` — defectos concretos

| # | Hallazgo | Evidencia |
|---|---|---|
| 1 | **El campo deja de poder enfocarse** en Android tras el primer blur: `focusable={isFocused}` y `handleInputBlur` pone `isFocused` en `false`. | `src/components/InputSelect.js:94`, `59-62`, `72-81` |
| 2 | **Escribir cierra la lista y no filtra**: no hay búsqueda ni coincidencia; el listado se abre solo con el chevron. | `InputSelect.js:83-87`, `99-102`, `122-126` |
| 3 | **Loading colgado ante error**: el `catch` solo hace `console.log(e)` y nunca hace `setLoading(false)`. | `InputSelect.js:24-37` |
| 4 | **Dropdown frágil**: `View` absoluta con `maxHeight: 150`, `zIndex: 2`, sin sombra, sin overlay, sin flip ni manejo de teclado; depende del `zIndex: 100` del contenedor de cada pantalla (`NewProduct.js:448-452`). | `InputSelect.js:113-129` |
| 5 | **El texto del valor puede superponerse con la acción "Quitar"**: el input no reserva padding derecho. | `InputSelect.js:91-112` |
| 6 | **Copy con errores**: "Lista Vacias". | `InputSelect.js:120` |
| 7 | **Acciones como texto plano** ("Quitar") sin `accessibilityRole`, sin área táctil de 48 dp, con `#7F8487` (3.78:1). | `InputSelect.js:108-110` |
| 8 | **Importaciones y estado muertos**: `FlatList`, `io`, `setAlert`, `dispatch`, `loading2` (nunca cambia) e `isActive` sin uso real. | `InputSelect.js:5-9`, `21`, `22` |
| 9 | **Header de autorización duplicado** en cada `getData` en vez de usar el `apiClient` compartido. | `InputSelect.js:26-31` |

### 3.4 `InputSelectAdd` — defectos concretos

| # | Hallazgo | Evidencia |
|---|---|---|
| 1 | **Duplica casi todo `InputSelect`** (~330 líneas) con variantes mínimas (Modal medido en vez de dropdown inline). | `src/components/InputSelectAdd.js` completo |
| 2 | **Mismo bloqueo de foco** (`focusable={isFocused}`) y **mismo loading colgado** en `getData`. | `InputSelectAdd.js:205`, `60-68`, `30-43` |
| 3 | **La API de `value` es ambigua y rompe "Modificar"**: en `NewProduct` se pasa el ID (`NewProduct.js:237`) y en `EditProduct` la descripción (`EditProduct.js:210`), pero `patchValue` usa `value` como URL y como `_id`. En edición, "Modificar" hace `PATCH /categorie/<descripción>` y además, si tiene éxito, llama `onChange('', '')`, borrando la categoría del producto. | `InputSelectAdd.js:104-122`; `NewProduct.js:236-244`; `EditProduct.js:209-217` |
| 4 | **Una conexión socket por cambio de datos**: el `useEffect` de socket depende de `[data]`; cada `setData` desconecta y reconecta. | `InputSelectAdd.js:151-167` |
| 5 | **La lista se cierra al escribir** (`inputValue !== '' → setOpen(false)`) y no hay filtrado; para crear hay que escribir y tocar "Agregar", pero para ver opciones hay que borrar todo. | `InputSelectAdd.js:169-173`, `210-240` |
| 6 | **Modal sin teclado ni flip**: se posiciona con `pageY` medido y `maxHeight: 200`; si el campo está cerca del borde inferior o el teclado está abierto, la lista queda tapada. | `InputSelectAdd.js:176-195`, `242-281`, `302-316` |
| 7 | **Estados incompletos**: ante error de red no muestra error ni reintento; "Lista Vacía" y "Cargando..." aparecen como texto del mismo color que una opción. | `InputSelectAdd.js:38-43`, `263-277` |
| 8 | **Copy con género incorrecto**: `${name} creada correctamente` produce "Proveedor creada correctamente"; faltan tildes en mensajes ("modificada" sí, "Categoria" no). | `InputSelectAdd.js:86`, `118` |
| 9 | **Código muerto**: `Dimensions.get('window')` sin uso. | `InputSelectAdd.js:14` |

### 3.5 Otros hallazgos de copy y consistencia

- `UpdatePrice.js:100`: placeholder `Procentaje` (typo) y un campo de porcentaje sin `keyboardType` ni validación de formato.
- `NewProduct.js:92`: `Falta descripcion o stock o precio unitario` (sin tildes, tono interno).
- Registro mezclado: conviven voseo ("Elegí el cliente", "Escribí uno y tocá Guardar") y usted ("Ingrese el nombre completo", "Seleccione un Rol") en 53 coincidencias en `src/`.
- Botones de acción reimplementados inline en cada pantalla (`NewProduct.js:305-366`, `UpdatePrice.js:104-167`, `NewClient.js:216-233`), ignorando el `Button` existente (`src/components/Button.js`, también fuera de tokens).
- Ya existen piezas reutilizables que conviene aprovechar: `MyBottomSheet` (`src/components/MyBottomSheet.js`), `react-native-safe-area-context`, `Button`, `PhoneEditor`.

---

## 4. Dirección de diseño (`impeccable` + `design-taste-frontend`)

**Modo de la superficie**: Operate — el operador completa tareas en terreno, muchas veces con una mano, con teclado abierto y a veces sin conexión. La ambición se pone en precisión y claridad, no en decoración.

**Concepto rector: "Operación clara"**

1. **El campo es la interfaz.** Etiqueta persistente arriba; placeholder como ejemplo, nunca como etiqueta. Valor en tinta oscura, ayuda solo cuando evita un error.
2. **Un solo lenguaje de campo.** Misma altura mínima (48 dp, 52 dp cómodo), mismo radio, mismo borde, mismo foco y mismo error en toda la app. Se define una vez en tokens y se consume desde las primitivas.
3. **El color comunica estado, no decora.** Un solo acento (azul de marca) para acción primaria y foco; rojo/verde/ámbar solo para error/éxito/alerta, con variantes que cumplan contraste. Se retiran los chips de ícono multicolor por sección y las sombras duplicadas; las tarjetas de sección comparten un único componente.
4. **Seleccionar no es escribir.** Los catálogos se eligen en una hoja inferior con búsqueda; el teclado aparece cuando el usuario busca o crea, nunca para "abrir" la lista, y nunca tapa las opciones.
5. **Cada estado tiene nombre y salida.** Cargando, vacío, sin resultados, error con reintento, guardando, éxito, sin conexión. Nada de "Cargando..." infinito ni listas vacías ambiguas.
6. **Voz única.** Un solo registro (voseo por defecto; ver decisión D3), verbos concretos ("Guardar producto", "Crear categoría"), errores que dicen qué pasó y cómo corregir, sin códigos internos.

**Referencias de las skills**: `impeccable` modo Operate (`reference/operate.md`), adaptación nativa Android/iOS (`reference/adapt.native.md`, `reference/android.md`, `reference/ios.md`) y claridad de copy (`reference/clarify.md`); `design-taste-frontend` Taste 2.6 (jerarquía, lenguaje plano, una idea visual dominante, verificación en dispositivo real, sin decoración de relleno).

### 4.1 Tokens propuestos (`src/theme/tokens.js`)

| Token | Valor propuesto | Uso / verificación |
|---|---|---|
| `color.bg` | `#F5F5F5` | Fondo de pantalla |
| `color.surface` | `#FFFFFF` | Tarjetas, inputs, hojas |
| `color.ink` | `#0F172A` | Texto de valor (17.85:1 sobre blanco) |
| `color.inkSecondary` | `#334155` | Títulos de sección (10.35:1) |
| `color.inkMuted` | `#64748B` | Labels, ayuda, placeholder (4.76:1 sobre blanco; no usar sobre `bg`) |
| `color.border` | `#7C8AA0` | Borde de control (3.50:1 sobre blanco, 3.21:1 sobre `bg`) |
| `color.borderFocus` | `#2366CB` | Foco (borde 2 px) |
| `color.primary` | `#2366CB` | Acción primaria, selección; blanco sobre él = 5.48:1 |
| `color.primarySoft` | `#EFF6FF` | Fila seleccionada, fondo de foco |
| `color.danger` | `#B91C1C` | Error de texto/borde (6.47:1) |
| `color.success` | `#047857` | Éxito (5.48:1) |
| `color.warning` | `#B45309` | Advertencia (5.02:1) |
| `color.scrim` | `rgba(15, 23, 42, 0.35)` | Fondo de hoja/modal |
| `radius.sm / md / lg` | `8 / 12 / 20` | Chips / inputs y botones / tarjetas y hojas |
| `space.1..6` | `4 / 8 / 12 / 16 / 20 / 24` | Ritmo vertical y horizontal |
| `control.minHeight` | `48` | Inputs, filas de opción, botones (52 recomendado en inputs) |
| `control.hitSlop` | `8` | Para íconos visualmente menores a 48 dp |
| `type.input` | Cairo-Regular 16 | Texto de input y placeholder |
| `type.label` | Cairo-Bold 14 | Etiqueta persistente |
| `type.section` | Cairo-Bold 16 | Título de sección |
| `type.helper` | Cairo-Regular 13 | Ayuda y error (12 px es demasiado chico y falla contraste) |
| `font.family` | `Cairo-Regular` / `Cairo-Bold` | Ya cargadas en `App.js:34-37` |

> Los contrastes se calcularon con la fórmula WCAG 2.1. Cualquier ajuste de valores debe re-verificarse antes de cerrar F0.

### 4.2 Anatomía de un campo (especificación)

```
[Etiqueta persistente]  (*)           ← FormField, 14 Cairo-Bold, inkSecondary
┌───────────────────────────────────┐
│ [$]  valor o placeholder      [👁] │ ← TextField, 52 dp, radio 12, borde 1 px
└───────────────────────────────────┘
Ayuda o error (13 px, debajo)         ← error en danger, con ícono + texto
```

- Estados: `default`, `focused` (borde 2 px azul), `error` (borde danger + mensaje debajo), `disabled` (fondo `#F1F5F9`, texto muted), `readOnly`.
- El error se muestra debajo del campo, con `accessibilityLiveRegion="polite"` (Android) y `accessibilityRole="alert"` cuando corresponde; el campo expone `accessibilityState={{ disabled }}` y `accessibilityLabel` igual a la etiqueta visible.
- Placeholder = ejemplo real del dominio ("Ej: Coca Cola 350 ml", "Ej: 3816041154"), no instrucción.
- Lo obligatorio se marca siempre con `*` y se aclara una vez por sección o en la ayuda ("Los campos con * son obligatorios").
- Al enviar con errores: se resaltan todos los campos inválidos y el foco/scroll va al primero.

### 4.3 Anatomía del selector de catálogo (`CatalogSelect`)

Reemplaza a `InputSelect` (sin creación) y a `InputSelectAdd` (con creación y renombre).

**Disparador (en el formulario)**
- Se ve como un `TextField` no editable: etiqueta persistente (desde `FormField`), valor o placeholder ("Elegí una categoría"), chevron a la derecha.
- Toda la caja es un `Pressable` con altura mínima 48 dp, `accessibilityRole="button"`, `accessibilityState={{ expanded }}`, `accessibilityLabel` = "Categoría, Bebidas" o "Categoría, sin selección", `accessibilityHint="Abre la lista de opciones"`.
- Cuando hay valor, aparece un botón de quitar separado (48×48 con `hitSlop`), `accessibilityLabel="Quitar categoría"`; el texto del valor reserva padding derecho para no superponerse. Quitar llama `onChange('', null)` y devuelve el campo a su placeholder.
- Ya no hay acciones de texto "Agregar"/"Modificar"/"Quitar" encimadas al input.

**Hoja de selección (bottom sheet)**
- `Modal` transparente con `onRequestClose` (botón atrás de Android cierra), scrim `color.scrim`, panel inferior con radio superior 20 y `maxHeight: 85%`, respetando `useSafeAreaInsets().bottom`.
- Cabecera: título ("Elegir categoría") + botón cerrar 48×48. Debajo, campo de búsqueda (`TextField variant="search"`) que filtra las opciones localmente (case- y acento-insensible).
- Lista: filas de mínimo 48 dp (56 cómodo), texto 16 `ink`, separador `#E2E8F0`; la opción seleccionada muestra tilde y fondo `primarySoft`. Tocar una fila selecciona (`onChange(id, item)`), cierra la hoja y oculta el teclado.
- **Crear** (solo `creatable`): la hoja muestra siempre una acción fija "Agregar {nombre}" debajo del buscador (paridad visible con `InputSelectAdd`); además, cuando la búsqueda no coincide exactamente con ninguna opción, aparece la fila "Crear «X»" con el texto precargado. Cualquiera de las dos abre un formulario inline dentro de la hoja con botones "Crear" / "Cancelar", estado guardando (botón deshabilitado + spinner) y error inline. Éxito: selecciona el ítem nuevo y cierra. Duplicado: se mantiene el flujo `confirmDuplicate` existente (`src/utils/duplicateAlert.js`) con `allowDuplicate: true`.
- **Renombrar** (solo `renamable`): acción secundaria visible sobre la opción seleccionada ("Renombrar"), con confirmación que explica la consecuencia ("Se actualizará el nombre en todos los productos que usan esta categoría"). Éxito: mantiene la selección y actualiza la etiqueta; nunca envía la descripción como ID. Si el backend rechaza, muestra error inline sin cerrar.
- **Estados de la lista**: cargando (spinner + "Buscando categorías…" en el área de la lista, nunca en el campo), vacío ("Todavía no hay categorías." + CTA crear si aplica), sin resultados ("No hay resultados para «X»."), error ("No pudimos cargar las categorías." + "Reintentar"), sin conexión ("Sin conexión. Reintentá cuando vuelvas a estar online.").
- La hoja no se cierra al tocar el buscador ni al escribir; solo al elegir, cerrar explícitamente, tocar el scrim o volver atrás.

**Contrato del componente**

```jsx
<CatalogSelect
  value={formik.values.categoria}        // id seleccionado (string vacío si no hay)
  label={formik.values.NameCategoria}    // descripción visible; resuelve el caso de edición
  onChange={(id, item) => { ... }}       // item === null al quitar
  name="Categoría"                       // se usa para títulos, copy y accesibilidad
  path="categorie"                       // endpoint del catálogo
  creatable={false}                      // InputSelectAdd → true
  renamable={false}                      // InputSelectAdd → true
  placeholder="Elegí una categoría"
/>
```

Reglas de datos:
- Usa el `apiClient` compartido (ya inyecta el token; se elimina el header manual repetido).
- `useCatalogOptions(path)` centraliza `data`, `loading`, `error`, `retry`, con cancelación al desmontar.
- Socket: una sola suscripción por montaje dependiente de `[path]`, no de `[data]`.
- No se agregan dependencias ni se cambia el contrato del backend (`POST /:path`, `PATCH /:path/:id`, `GET /:path`).

---

## 5. Arquitectura propuesta

```
src/theme/tokens.js                 → colores, tipografía, espaciado, radios, alturas
src/utils/inputFormat.js            → sanitizar entero/decimal, normalizar búsqueda, parsear monto
src/hooks/useCatalogOptions.js      → carga/error/reintento/socket de un catálogo
src/components/form/FormField.js    → etiqueta, obligatorio, ayuda, error, accesibilidad
src/components/form/TextField.js    → input base (texto, numérico, moneda, password, multilínea)
src/components/form/SearchField.js  → preset de búsqueda (ícono, limpiar, altura 48)
src/components/form/FormSection.js  → tarjeta de sección única (reemplaza copias por pantalla)
src/components/form/FormActions.js  → barra Cancelar / Guardar reutilizable (usa Button o lo absorbe)
src/components/form/CatalogSelect.js→ selector de catálogo con hoja inferior
src/components/form/ChoiceChips.js  → opciones únicas/múltiples (roles, días, métodos)
```

`src/components/InputSelect.js` y `src/components/InputSelectAdd.js` se eliminan al terminar F1. No quedan "shims" de compatibilidad: solo tienen 9 usos en total y se migran en la misma fase.

**API de `TextField` (borrador)**

```jsx
<TextField
  label="Precio unitario"
  required
  value={formik.values.precioUnitario}
  onChangeText={(text) => formik.setFieldValue('precioUnitario', sanitizeDecimal(text))}
  variant="currency"          // text | numeric | currency | password | multiline | search
  prefix="$"
  keyboardType="decimal-pad"
  returnKeyType="next"
  onSubmitEditing={focusNext}
  error={touched.precioUnitario && errors.precioUnitario}
  helper="Se permite hasta un separador decimal"
/>
```

`FormField` es el único lugar que dibuja etiqueta, `*`, ayuda y error; `TextField` es el único que dibuja el control. Los dos reciben todo desde tokens.

---

## 6. Plan por fases

Cada tarea se considera terminada solo con sus criterios de aceptación cumplidos y verificados manualmente en dispositivo/emulador (ver sección 7).

### F0 — Fundaciones (sin cambio visible)

| ID | Tarea | Archivos clave | Criterios de aceptación |
|---|---|---|---|
| F0-T1 | Definir tokens y `docs/DESIGN.md` | `src/theme/tokens.js`, `docs/DESIGN.md` | Tokens con valores y contrastes calculados; `DESIGN.md` documenta paleta, tipografía, espaciado, radios, alturas, estados y anatomía de campo/hoja. |
| F0-T2 | Utilidades de entrada | `src/utils/inputFormat.js` | `sanitizeInteger` (solo dígitos), `sanitizeDecimal` (un separador, acepta coma o punto, convierte a formato API), `normalizeSearchText` (minúsculas, sin acentos), `parseAmount`. Casos: vacío, pegado, negativo, múltiples separadores. |
| F0-T3 | Primitivas de formulario | `src/components/form/FormField.js`, `TextField.js`, `SearchField.js`, `FormSection.js`, `FormActions.js`, `ChoiceChips.js` | Default/foco/error/disabled/ayuda/prefijo/secure/multilínea funcionando; altura ≥48 dp; etiqueta y error accesibles; cero colores hardcodeados; `FormActions` con área mínima 48 y estado deshabilitado. |

### F1 — Selects de catálogo (`InputSelect` + `InputSelectAdd`)

| ID | Tarea | Archivos clave | Criterios de aceptación |
|---|---|---|---|
| F1-T1 | Hook de catálogo | `src/hooks/useCatalogOptions.js` | `loading`, `error`, `retry`, `data`; error de red no deja `loading` en `true`; una sola conexión socket por montaje (`[path]`); usa `apiClient`. |
| F1-T2 | `CatalogSelect` modo lectura | `src/components/form/CatalogSelect.js` | Hoja inferior con búsqueda y filtrado; estados cargando/vacío/sin resultados/error con reintento; fila seleccionada con tilde; quitar con botón 48 dp; cierre por scrim/atrás; no se cierra al tipear en el buscador. |
| F1-T3 | Modos crear y renombrar | `CatalogSelect.js`, integración con `confirmDuplicate` | Crear con formulario inline, estado guardando, error inline, duplicado con confirmación; renombrar con confirmación de consecuencia, mantiene selección y usa el ID en `PATCH`; nunca envía la descripción como ID ni borra la selección tras renombrar. |
| F1-T4 | Migrar consumidores y retirar componentes viejos | `NewProduct.js`, `EditProduct.js`, `UpdatePrice.js`; borrar `InputSelect.js`, `InputSelectAdd.js` | NewProduct crea categoría/marca/proveedor y las deja seleccionadas; EditProduct muestra las etiquetas cargadas, permite crear/renombrar/quitar y conserva `categoria`/`marca`/`proveedor` en Formik; UpdatePrice usa `value`/`label` y limpia `NameCategoria`/`NameMarca`/`NameProveedor` como campos declarados; cero referencias a los componentes viejos. |

### F2 — Formularios de entidad (Formik)

| ID | Tarea | Archivos clave | Criterios de aceptación |
|---|---|---|---|
| F2-T1 | Productos | `NewProduct.js`, `EditProduct.js` | 14 inputs migrados a `TextField`; precios con variante `currency` (`decimal-pad`, prefijo `$`, sanitización); stock con `numeric`; validación inline por campo con foco/scroll al primero inválido; sin `setAlert` para campos faltantes; payload idéntico al actual (salvo coerción de strings numéricos); teclado no tapa el campo ni los botones. |
| F2-T2 | Clientes | `NewClient.js`, `EditClient.js`, `SelectClient.js` (formulario embebido), `PhoneEditor.js` | Inputs y `PhoneEditor` con tokens y altura 48; errores inline; botón agregar teléfono ≥48; alta de cliente desde el selector mantiene su comportamiento. |
| F2-T3 | Usuarios y roles | `NewUser.js`, `EditUser.js`, `NewRole.js`, `EditRole.js` | `TextField` con variante password y botón mostrar/ocultar reutilizable (como Login); chips de rol con `ChoiceChips` (48 dp, `accessibilityRole` y estado seleccionado); validación inline. |
| F2-T4 | Login | `Login.js` | Etiquetas persistentes (o `accessibilityLabel` + label visible), `autoCapitalize="none"`, `autoCorrect={false}` en usuario, toggle de contraseña con área 48 y label accesible, tokens de input. |

### F3 — Formularios operativos

| ID | Tarea | Archivos clave | Criterios de aceptación |
|---|---|---|---|
| F3-T1 | Registro de pago | `RegisterPayment.js` | Los 3 inputs usan `TextField` / variante moneda; errores inline con anuncio accesible; desglose efectivo/transferencia mantiene validaciones y cálculo. |
| F3-T2 | Reparto y WhatsApp | `DeliveryForm.js`, `WhatsappGroupForm.js`, `WhatsappServiceConfig.js` | Inputs migrados; multilínea con altura y scroll correctos; ayuda y contadores legibles; sin cambios de lógica. |
| F3-T3 | Importar pedido | `ImportOrderScreen.js` | Inputs migrados a `TextField`/`SearchField`; el flujo de pegar/analizar pedido conserva comportamiento y errores. |
| F3-T4 | Restantes de formulario | `UserSalarySheet.js`, `PrintProduct.js`, `Product.js` (edición de stock), `PendingSales.js`, `CurrentAccounts.js` | Inputs de formulario migrados; los de búsqueda quedan para F4. |

### F4 — Búsquedas y editores inline

| ID | Tarea | Archivos clave | Criterios de aceptación |
|---|---|---|---|
| F4-T1 | Estandarizar búsquedas | `Search.js`, `Sale.js`, `NewSale.js`, `EditSale.js`, `Product.js`, `Client.js`, `Users.js`, `Roles.js`, `CurrentAccounts.js`, `PendingSales.js`, `WhatsappGroupClients.js`, `AddProduct.js`, `CartSale.js`, `SelectClient.js`, `ClienteLocationPicker.js`, `FullScreenMapModal.js` | Todos los inputs de búsqueda comparten `SearchField` (altura 48, ícono, limpiar accesible) o, como mínimo, los tokens nuevos; sin cambios de comportamiento ni de filtros. |

### F5 — Pulido, QA y cierre

| ID | Tarea | Criterios de aceptación |
|---|---|---|
| F5-T1 | Matriz QA manual en Android | Ejecutar la matriz de la sección 7 en dispositivo real y emulador chico; registrar evidencia. |
| F5-T2 | Limpieza y documentación | Importaciones muertas eliminadas; `DESIGN.md` actualizado con decisiones finales; ticket cerrado con registro de evidencia. |
| F5-T3 | Pasada final de diseño | Revisión `impeccable` de consistencia (tokens, copy, foco, estados) y verificación de que no quedaron inputs fuera de las primitivas en los formularios migrados. |

---

## 7. Verificación manual (sin pipeline automático)

`AGENTS.md` es explícito: no hay scripts de lint, test, format ni typecheck; la verificación es manual en Expo/Android. El ticket no inventa un pipeline. Comandos de apoyo: `npm start` / `npm run dev` (Expo Go) o `npm run android` (run nativo local). El test existente `tests/thermal-printing.test.cjs` cubre impresión térmica y no se toca en este ticket; si se ejecuta, debe seguir verde.

### Matriz mínima por flujo

| Caso | Resultado esperado |
|---|---|
| Alta de producto con categoría nueva | Se crea el catálogo, queda seleccionado, el producto guarda el ID correcto |
| Alta de producto con duplicado de categoría | Aparece la confirmación de duplicado existente; continuar o cancelar funciona |
| Editar producto: abrir categoría/marca/proveedor | La hoja muestra las etiquetas actuales y la opción seleccionada con tilde |
| Editar producto: renombrar categoría | Confirma consecuencia, `PATCH` con ID, conserva la selección y el producto mantiene su categoría |
| Quitar selección | El campo vuelve al placeholder; Formik queda vacío; se puede volver a abrir |
| Buscar en la hoja (con y sin tildes, mayúsculas) | Filtra sin cerrar la hoja; "Sin resultados" con opción de crear si aplica |
| Error de red al abrir la hoja (backend caído / offline) | Mensaje de error + "Reintentar"; nunca spinner infinito |
| Lista vacía del catálogo | "Todavía no hay…" + crear si aplica |
| Botón atrás de Android con hoja abierta | Cierra solo la hoja; el formulario conserva sus valores |
| Teclado abierto en hoja y en formulario | La hoja/el campo enfocado y los botones siguen visibles; scroll alcanza todo |
| Pantalla chica (≤5.5") con nombres largos | Sin superposición de texto con íconos; truncado/ajuste razonable |
| Envío con campos vacíos en producto | Errores inline por campo, foco en el primero, sin alert global |
| Precios y stock (coma, punto, pegado, vacío) | Se sanitiza y se envía el formato que espera la API |
| Login: usuario/contraseña, mostrar/ocultar | Sin autocapitalización en usuario; toggle accesible; sesión igual que antes |
| Rotación/teclado en formularios largos | Los botones de acción no quedan tapados de forma permanente |

---

## 8. Criterios de aceptación globales (Definition of Done)

- [ ] Los formularios migrados no contienen `<TextInput>` crudos: usan `TextField` / `SearchField` / `CatalogSelect`.
- [ ] `InputSelect` e `InputSelectAdd` eliminados; una sola implementación de selección de catálogo.
- [ ] Todo control interactivo mide ≥48 dp (o tiene `hitSlop` compensatorio) y tiene nombre, rol y estado accesibles.
- [ ] Todo texto sobre su fondo cumple ≥4.5:1; bordes de control ≥3:1.
- [ ] Etiquetas persistentes, placeholder como ejemplo, obligatoriedad consistente, errores inline que indican cómo corregir.
- [ ] Teclados adecuados por tipo de dato: `decimal-pad` en moneda, `numeric` en enteros, `phone-pad` en teléfonos, `autoCapitalize="none"` en usuario.
- [ ] Estados de select completos: cargando, vacío, sin resultados, error con reintento, guardando, crear/renombrar con éxito y con error. Ningún spinner queda colgado.
- [ ] Crear y renombrar conservan la selección y envían el ID correcto; quitar limpia valor y etiqueta.
- [ ] Copy en español consistente (un solo registro), con tildes correctas y mensajes de éxito neutros en género.
- [ ] Sin regresiones de payload ni de flujos offline/duplicados verificadas en la matriz de la sección 7.

---

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Cambio de semántica de `value`/`label` en selects rompe `EditProduct` | Tratar en F1-T4 con prueba manual explícita de edición; el ID vive en `categoria` y la etiqueta en `NameCategoria` (ya existen ambos campos en `initialValues`). |
| "Renombrar" modifica el catálogo global desde el formulario de producto | Confirmación explícita con consecuencia; se mantiene la paridad actual. Si se prefiere, se mueve a administración de catálogos (decisión D2). |
| Sin tests automatizados, regresiones silenciosas | Matriz QA manual por flujo; revisar payloads antes/después en cada tarea; un solo cambio de comportamiento por tarea. |
| Teclado/scroll en pantallas chicas | Probar en emulador chico y dispositivo real; `KeyboardAvoidingView` / `keyboardShouldPersistTaps` en formularios y hoja. |
| Socket duplicado o reconexiones | Una suscripción por montaje en `useCatalogOptions`; sin dependencia de `data`. |
| Expo 49 / RN 0.72 sin librerías nuevas | Usar solo APIs de RN y paquetes ya instalados (`Modal`, `useSafeAreaInsets`, `react-native-vector-icons`). |
| Ampliación de alcance a toda la app | F4 es solo preset/tokens en búsquedas; no se rediseñan flujos fuera de lista. |

---

## 10. Decisiones abiertas (con default recomendado)

| ID | Decisión | Default recomendado |
|---|---|---|
| D1 | Patrón de selección de catálogos | Hoja inferior con búsqueda (recomendado) en lugar de dropdown anclado. |
| D2 | Dónde se renombra un catálogo | Mantener "Renombrar" dentro del selector con confirmación (paridad con el comportamiento actual). |
| D3 | Registro de copy | Voseo ("Elegí", "Escribí"), usado por los módulos más recientes; unificar las 53 variantes actuales. |
| D4 | Tema oscuro | Fuera de alcance; los tokens quedan preparados. |
| D5 | Alcance de F4 en búsquedas | Preset visual y tokens sin cambiar lógica de filtros. |

---

## 11. Anexo A — Inventario de `<TextInput>` por fase

| Fase | Archivo | Inputs | Notas |
|---|---|---|---|
| F1 | `src/components/InputSelect.js` | 1 | Se elimina (reemplazado por `CatalogSelect`) |
| F1 | `src/components/InputSelectAdd.js` | 1 | Se elimina (reemplazado por `CatalogSelect`) |
| F2 | `src/screens/NewProduct.js` | 7 | + 3 `InputSelectAdd` |
| F2 | `src/screens/EditProduct.js` | 7 | + 3 `InputSelectAdd` |
| F2 | `src/screens/NewClient.js` | 1 | + `PhoneEditor` + mapa |
| F2 | `src/screens/EditClient.js` | 1 | + `PhoneEditor` + mapa |
| F2 | `src/components/SelectClient.js` | 2 | 1 búsqueda, 1 alta embebida |
| F2 | `src/screens/NewUser.js` | 2 | + chips de rol |
| F2 | `src/screens/EditUser.js` | 2 | + chips de rol |
| F2 | `src/screens/NewRole.js` | 2 | |
| F2 | `src/screens/EditRole.js` | 2 | |
| F2 | `src/screens/Login.js` | 2 | usuario + contraseña |
| F2 | `src/components/UpdatePrice.js` | 1 | + 3 `InputSelect`; placeholder `Procentaje` |
| F2 | `src/components/PhoneEditor.js` | 1 | compartido por clientes |
| F3 | `src/screens/RegisterPayment.js` | 3 | importe + desglose |
| F3 | `src/components/DeliveryForm.js` | 3 | |
| F3 | `src/screens/WhatsappGroupForm.js` | 4 | incluye multilínea |
| F3 | `src/screens/WhatsappServiceConfig.js` | 5 | |
| F3 | `src/screens/ImportOrderScreen.js` | 5 | flujo de pedido pegado |
| F3 | `src/components/stats/UserSalarySheet.js` | 1 | |
| F3 | `src/components/PrintProduct.js` | 1 | descuento |
| F4 | `src/components/Search.js` | 1 | búsqueda compartida |
| F4 | `src/screens/Sale.js` | 1 | búsqueda |
| F4 | `src/screens/NewSale.js` | 1 | búsqueda |
| F4 | `src/screens/EditSale.js` | 1 | búsqueda |
| F4 | `src/screens/Product.js` | 1 | búsqueda |
| F4 | `src/screens/Client.js` | 1 | búsqueda |
| F4 | `src/screens/Users.js` | 1 | búsqueda |
| F4 | `src/screens/Roles.js` | 1 | búsqueda |
| F4 | `src/screens/CurrentAccounts.js` | 1 | búsqueda |
| F4 | `src/screens/PendingSales.js` | 1 | búsqueda |
| F4 | `src/screens/WhatsappGroupClients.js` | 2 | búsqueda/entrada |
| F4 | `src/components/AddProduct.js` | 1 | cantidad |
| F4 | `src/components/CartSale.js` | 1 | |
| F4 | `src/components/ClienteLocationPicker.js` | 1 | búsqueda de dirección |
| F4 | `src/components/FullScreenMapModal.js` | 1 | búsqueda de dirección |
| **Total** | **36 archivos** | **70** | |

---

## 12. Anexo B — Registro

- **L1 (pedido original, 2026-12-31)**:
  > "Ahora vamos a armar un plan para mejorar los inputs de todos los formularios de @golozurmobile\ , especialmente los inputs especiales como inputselect y input selecct add. Crea una nueva rama a partir de la ultima trabajada e crea un ticket con un plan de mejora usando las skills de impeccable y taste"
- **L2 (2026-12-31)**: rama `docs/plan-mejora-inputs-formularios` creada desde `fix/thermal-ticket-many-items` (`807eba8`). Ticket creado en `docs/ticket-mejora-inputs-formularios.md`. Estado: propuesta, sin implementación.
- **L3 (2026-12-31)**: diagnóstico basado en lectura directa del código en `807eba8`: 70 `TextInput` en 36 archivos, 9 archivos con Formik, 9 usos de `InputSelect`/`InputSelectAdd`, contrastes calculados con WCAG 2.1. `npm`/`expo` no se ejecutaron; no hubo verificación en dispositivo porque el entregable es un plan.
- **L4 (2026-12-31)**: pedido del usuario: «Primero quiero ver como seran los nuevos inputs antes de aplicarlos a todos los formularios, para aprobar primero el estilo y su funcionalidad». Se adelantó la implementación de F0 y del componente de F1 como vista previa aislada, sin migrar ningún formulario existente:
  - Primitivas: `src/theme/tokens.js`, `src/utils/inputFormat.js`, `src/utils/catalogClient.js`, `src/components/form/{FormField,TextField,SearchField,ChoiceChips,FormSection,FormActions,CatalogSelect}.js`, `src/hooks/useCatalogOptions.js`.
  - Vista previa: `src/screens/InputShowcase.js` con catálogos simulados (modos Normal / Lento / Error de red / Vacío), campos en todos sus estados, selector simple y selector con crear/renombrar, chips y acciones de formulario.
  - Acceso: tarjeta «VISTA PREVIA INPUTS» en Home, ruta `InputShowcase` en `NavigationStack` y flag temporal `INPUT_SHOWCASE_ENABLED` en `src/config/features.js` (retirar al aprobar y migrar).
  - Verificación: `npx expo export --platform android` exitoso (bundle completo con Metro); utilidades de `inputFormat.js` verificadas con Node. Pendiente: revisión visual y funcional en dispositivo/emulador por el usuario antes de continuar con F2–F4.
- **L5 (2026-12-31)**: corrección del bug visual reportado por el usuario («teclado tapa el contenido (abrí el bottom sheet del input)»). Causa verificada en emulador Android (`emulator-5554`): (a) si el teclado ya estaba abierto por otro campo del formulario, el Modal se abría con el teclado encima y el sheet quedaba detrás; (b) el Modal de Android no se redimensiona con el teclado en este entorno, por lo que al enfocar la búsqueda del sheet el teclado lo tapaba. Solución en `CatalogSelect`:
  - `Keyboard.dismiss()` al abrir la hoja para descartar un teclado heredado de otro campo.
  - Se eliminó `KeyboardAvoidingView` y se reemplazó por altura de teclado reportada (`keyboardDidShow`/`keyboardWillShow`), con `paddingBottom` en el contenedor de la hoja y presupuesto de `maxHeight` para la hoja, la lista y el formulario interno; si la plataforma redimensiona la ventana, se descuenta esa parte para no levantar dos veces la hoja.
  - La lista y los formularios internos (crear/renombrar) ahora hacen scroll acotado al alto disponible sobre el teclado.
  - Verificado con `adb` en el emulador: hoja con teclado heredado, búsqueda enfocada, filtro + fila «Crear», modo crear con teclado y modo renombrar con teclado; en los cinco casos la hoja completa (cabecera, campo y botones) queda visible sobre el teclado. Commit `fix(ui): keep catalog sheet above keyboard`.
- **L6 (2026-12-31)**: observación del usuario: «No falta el poder crear en categorizacion? lo que era input select add». La capacidad ya existía (`creatable` + fila «Crear «X»» al escribir), pero no se veía hasta tipear en la búsqueda, a diferencia del viejo `InputSelectAdd` que mostraba la acción "Agregar" en el campo. Se agregó en `CatalogSelect` una acción fija **"Agregar {nombre}"** debajo del buscador cuando `creatable` está activo; abre el formulario inline con el campo vacío (la fila «Crear «X»» sigue disponible al escribir para precargar). Los selectores sin `creatable` (como el de «Actualizar precios») no muestran la acción. El alto de la lista se ajustó para descontar esta fila (`listChromeHeight`). Verificado en emulador: hoja de Categoría muestra "Agregar categoría" → abre "Crear categoría" con teclado y botones visibles → crea "Gaseosas", la selecciona y cierra; el selector simple no muestra la acción. Commit `fix(ui): make add option visible in creatable catalog sheet`.
- **L7 (2026-12-31)**: aprobación del usuario («Quedo perfecto, reemplaza los inputs de los formularios»). Se ejecutó la migración F2–F4 según `odd/tasks/form-inputs-migration.md` (S1–S7): 34 archivos existentes modificados, `InputSelect.js` e `InputSelectAdd.js` eliminados; no quedan `<TextInput>` crudos en formularios migrados salvo las primitivas, `PhoneEditor` (composite tokenizado 48 dp) y la búsqueda de `Sale.js` (tokenizada; necesita `onSubmitEditing`, que `SearchField` no reenvía). Detalles relevantes:
  - `NewProduct`, `EditProduct` y `UpdatePrice` usan `TextField` + `CatalogSelect` (`value` = id, `label` = descripción); validación inline con `validate` de Formik y errores visibles desde el primer submit.
  - Correcciones surgidas de la verificación: `UpdatePrice` ahora excluye `NameCategoria/NameMarca/NameProveedor` del `PATCH /product` (las claves nuevas eran solo para la etiqueta); los `onChange` de catálogo en Formik usan un único `formik.setValues` (dos `setFieldValue` seguidos revalidaban con el snapshot viejo y dejaban el error del campo pegado tras seleccionar); el toggle de contraseña de `TextField` pasó a 48×48.
  - Campos con decimales que antes aceptaban coma/punto (`UserSalarySheet`, `PrintProduct`, cantidades de `ImportOrderScreen`) usan `variant="text"` + `keyboardType="numeric"` (el `variant="numeric"` de `TextField` sanitiza solo dígitos) para no perder decimales; los importes usan `variant="currency"`.
  - `docs/DESIGN.md` creado con tokens, anatomía, contrato de `CatalogSelect` y excepciones.
  - Verificación: Babel OK en 43/43 archivos tocados; `npx expo export --platform android` exitoso; smoke en emulador `emulator-5554`: login previo activo, Home → Productos (búsqueda `SearchField`), Nuevo Producto (campos `TextField`, validación inline al guardar vacío, `CatalogSelect` de Categoría con API real: lista cargada, selección "Congelados" limpia el error), Clientes (búsqueda) y Nuevo Cliente (`TextField` + `PhoneEditor` + búsqueda de ubicación). Pendiente de prueba manual completa: login/logout, usuarios/roles, Registro de pago/Entrega, Importar pedido, WhatsApp y modal «Actualizar precios».
  - Commits: `688b55e` (toggle 48), `9c86c0e` (productos y precios), `10fc439` (clientes/usuarios/roles/login), `558d087` (formularios operativos), `37f32d8` (búsquedas e inline).
