# Golozur Mobile — Sistema de diseño de formularios

Fuente de verdad para los campos de formulario migrados en `docs/ticket-mejora-inputs-formularios.md`. Los tokens viven en `src/theme/tokens.js`.

## Principios (modo Operate)

- **El campo es la interfaz**: etiqueta persistente arriba, placeholder como ejemplo, ayuda solo cuando evita un error.
- **Un solo lenguaje de campo**: altura mínima 48 dp (52 dp en inputs), radio 12, borde 1 px `#7C8AA0`, foco con borde 2 px azul, error con borde rojo y mensaje debajo.
- **El color comunica estado**: un solo acento (`#2366CB`) para acción primaria y foco; rojo/verde/ámbar solo para error/éxito/alerta.
- **Seleccionar no es escribir**: los catálogos se eligen en una hoja inferior con búsqueda; el teclado aparece solo al buscar o crear y la hoja se mantiene por encima de él.
- **Cada estado tiene nombre y salida**: cargando, vacío, sin resultados, error con reintento, guardando, éxito.
- **Voz única**: voseo en mensajes nuevos ("Ingresá…", "Elegí…"), verbos concretos y errores que explican cómo corregir.

## Tokens (`src/theme/tokens.js`)

| Grupo | Valores |
|---|---|
| Color | `bg #F5F5F5`, `surface #FFFFFF`, `surfaceMuted #F1F5F9`, `ink #0F172A` (17.85:1), `inkSecondary #334155` (10.35:1), `inkMuted #64748B` (4.76:1), `border #7C8AA0` (3.50:1), `borderSoft #E2E8F0`, `primary #2366CB` (5.48:1 con blanco), `primarySoft #EFF6FF`, `danger #B91C1C` (6.47:1), `success #047857` (5.48:1), `warning #B45309` (5.02:1), `scrim rgba(15,23,42,0.45)` |
| Tipografía | Input 16 `Cairo-Regular`, etiqueta 14 `Cairo-Bold`, ayuda/error 13 `Cairo-Regular`, título de sección 16 `Cairo-Bold` |
| Espaciado | `4 / 8 / 12 / 16 / 20 / 24` |
| Radios | `sm 8`, `md 12`, `lg 20`, `full 999` |
| Controles | `minHeight 48`, `inputHeight 52`, `hitSlop 8` |

## Primitivas (`src/components/form/`)

| Componente | Uso |
|---|---|
| `FormField` | Etiqueta persistente, `*` de obligatorio, ayuda o error inline con icono y `accessibilityRole="alert"`. Único lugar que dibuja el mensaje de error. |
| `TextField` | Input base. Variantes: `text`, `numeric` (solo dígitos), `currency` (`decimal-pad`, prefijo `$`, acepta coma o punto y normaliza a punto, máximo 2 decimales), `password` (toggle mostrar/ocultar 48×48), `multiline` (alto mínimo 112), `search`. Props: `label`, `required`, `helper`, `error`, `value`, `onChangeText`, `variant`, `prefix`, `placeholder`, `disabled`, `editable`, `returnKeyType`, `onSubmitEditing`, y el resto de props de `TextInput`. |
| `SearchField` | Preset de búsqueda con icono, altura 48 y botón de limpiar accesible. No reenvía props extra al `TextInput`. |
| `ChoiceChips` | Opciones únicas (`value` escalar, rol `radio`) o múltiples (`multiple`, `value` array, rol `checkbox`); cada chip mide 48 dp. |
| `FormSection` | Tarjeta única de sección (título + subtítulo opcional). |
| `FormActions` | Barra de acciones secundaria/primaria con estado `saving`/`disabled` y `accessibilityState`. |
| `CatalogSelect` | Selector de catálogo con hoja inferior, búsqueda local y estados completos. Ver contrato abajo. |

### Contrato de `CatalogSelect`

```jsx
<CatalogSelect
  name="Categoría"                              // etiqueta visible y copy
  path="categorie"                              // endpoint del catálogo
  value={formik.values.categoria}               // id seleccionado ('')
  label={formik.values.NameCategoria}           // descripción visible (nunca el id)
  onChange={(id, item) => ...}                  // item === null al quitar
  creatable                                     // muestra "Agregar …" y fila "Crear «X»"
  renamable                                     // acción "Renombrar" sobre la selección
  required helper error placeholder disabled    // estados del campo
/>
```

- Sin `client`, usa `createCatalogClient(path)` sobre el `apiClient` compartido y escucha el socket una vez por montaje. `client` + `realtime={false}` permiten inyectar un catálogo simulado (vista previa `InputShowcase`).
- Al abrir: `Keyboard.dismiss()`, carga fresca de la lista y hoja por encima del teclado (altura reportada por `Keyboard`, con presupuesto de `maxHeight` para hoja, lista y formulario interno).
- Crear: acción fija "Agregar {nombre}" debajo del buscador + fila "Crear «texto»" cuando la búsqueda no coincide; duplicados vía `confirmDuplicate` (`allowDuplicate: true`). Éxito: selecciona y cierra.
- Renombrar: confirma la consecuencia, usa el id en `PATCH /:path/:id` y conserva la selección.
- Para Formik: actualizar id y etiqueta en **un solo** `formik.setValues((prev) => ({ ...prev, campo: id, NameCampo: descripcion }))`; dos `setFieldValue` seguidos revalidan con el snapshot viejo y pueden dejar el error del campo pegado.

## Excepciones tokenizadas

No quedan `<TextInput>` crudos en formularios migrados salvo:

- Las propias primitivas (`TextField`, `SearchField`).
- `src/components/PhoneEditor.js`: composite con etiqueta y botón inline; input y botón con tokens y 48 dp.
- `src/screens/Sale.js`: barra de búsqueda con envío por Enter (`onSubmitEditing`) que `SearchField` no reenvía; input tokenizado.
- `src/screens/WhatsappGroupForm.js`: el cuerpo del mensaje conserva su encabezado con el botón "Insertar {{nombre}}" y usa `TextField variant="multiline"` sin `label` (sí `accessibilityLabel`).

## Vista previa

`src/screens/InputShowcase.js` (accesible desde Home → "VISTA PREVIA INPUTS", flag `INPUT_SHOWCASE_ENABLED` en `src/config/features.js`) muestra todos los estados con catálogos simulados.

## Verificación

El repo no tiene scripts de lint, test, format ni typecheck (`AGENTS.md`). Verificación usada: parseo Babel de cada archivo tocado, `npx expo export --platform android` y smoke manual en emulador Android (login, productos, clientes, formularios y selectores).
