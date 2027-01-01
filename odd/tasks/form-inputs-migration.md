# Form inputs migration

Feature: replace inputs across the app's forms with the approved primitives (TextField, CatalogSelect, SearchField, tokens) while preserving behavior and payloads. Branch `docs/plan-mejora-inputs-formularios`, base `97827b2`. Verification: Babel parse of every changed file + `npx expo export --platform android` + emulator smoke test; the repo has no lint/test/typecheck scripts (`AGENTS.md`).

## Specs

- **S1 — Productos y precios**: `NewProduct`, `EditProduct` y `UpdatePrice` reemplazan sus campos por `TextField` (variantes numeric/currency/text) y sus selects por `CatalogSelect`. `EditProduct` pasa `value` (id) y `label` (descripción); los selects de producto son `creatable` + `renamable`; el de `UpdatePrice` es solo lectura. Validación por campo inline (sin `setAlert` para campos faltantes), mensajes en voseo. Payloads, endpoints y flujo de duplicados intactos.
- **S2 — Clientes**: `NewClient`, `EditClient`, `SelectClient` (formulario embebido) y `PhoneEditor` usan `TextField`/`SearchField`/`FormField` o estilos tokenizados; conservan Yup, errores inline, `PhoneEditor`, selector de ubicación y flujos de alta/edición.
- **S3 — Usuarios, roles y login**: `NewUser`, `EditUser`, `NewRole`, `EditRole` y `Login` usan `TextField` (contraseña con variante `password`), `ChoiceChips` para roles; `Login` con etiquetas persistentes, `autoCapitalize="none"`/`autoCorrect={false}` en usuario; mismas llamadas y validaciones.
- **S4 — Formularios operativos**: `RegisterPayment`, `DeliveryForm`, `WhatsappGroupForm`, `WhatsappServiceConfig`, `ImportOrderScreen`, `UserSalarySheet`, `PrintProduct`, `Product`, `PendingSales`, `CurrentAccounts` migran sus inputs a `TextField`/`SearchField`; la lógica de negocio no cambia.
- **S5 — Búsquedas y editores inline**: `Search.js` y los inputs de búsqueda/edición inline de `Sale`, `NewSale`, `EditSale`, `Client`, `Users`, `Roles`, `WhatsappGroupClients`, `AddProduct`, `CartSale`, `ClienteLocationPicker`, `FullScreenMapModal` usan `SearchField` o estilos tokenizados; filtros y comportamiento intactos.
- **S6 — Retiro y verificación**: no quedan `<TextInput>` crudos en formularios migrados salvo primitivas, `PhoneEditor` y composites tokenizados justificados; `InputSelect.js` e `InputSelectAdd.js` eliminados; Babel OK en todos los archivos tocados; `npx expo export --platform android` exitoso; smoke manual en emulador de los flujos críticos.
- **S7 — Documentación**: ticket actualizado (registro y anexo), `docs/DESIGN.md` creado con tokens y anatomía de campo/selector.

## Tasks

| ID | Spec | Route | Status |
|---|---|---|---|
| T1 | S1 | delegated (writer A) | done — `9c86c0e` |
| T2 | S2 | delegated (writer B) | done — `10fc439` |
| T3 | S3 | delegated (writer B) | done — `10fc439` |
| T4 | S4 | delegated (writer C) | done — `558d087` |
| T5 | S5 | delegated (writer D) | done — `37f32d8` |
| T6 | S6 | inline | done — Babel 43/43, export Android OK, smoke emulador |
| T7 | S7 | inline | done — ticket L7, `docs/DESIGN.md` |

## Log

- **L1 (2026-12-31)**: pedido del usuario: «Quedo perfecto, reemplaza los inputs de los formularios». La vista previa (`InputShowcase`, rama `docs/plan-mejora-inputs-formularios`, commits `85198f6`, `200349d`, `97827b2`) quedó aprobada. Se inicia la migración F2–F4 del ticket.
- **L2 (2026-12-31)**: migración S1–S5 completada en 4 unidades paralelas (writers A–D) + revisión inline. Ajustes del padre: `UpdatePrice` excluye las claves `Name*` del `PATCH /product`; los handlers de catálogo en Formik usan `formik.setValues` único (evita error pegado por revalidación con snapshot viejo, reproducido y corregido en emulador); toggle de contraseña de `TextField` a 48×48. `InputSelect.js` e `InputSelectAdd.js` eliminados. Excepciones tokenizadas: `PhoneEditor`, búsqueda de `Sale.js` (necesita `onSubmitEditing`). Verificación S6: Babel OK en 43/43 archivos; `npx expo export --platform android` exitoso; smoke en `emulator-5554` de Productos, Nuevo Producto (validación inline + `CatalogSelect` real con selección limpiando error) y Nuevo Cliente. Sin tests automatizados (repo sin runner, `AGENTS.md`). Commits: `688b55e`, `9c86c0e`, `10fc439`, `558d087`, `37f32d8`.
