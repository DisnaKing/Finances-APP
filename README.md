# mny — gastos personales

App Android (Expo + React Native) para llevar el presupuesto mensual que antes vivía en una hoja de cálculo: ingresos, facturas recurrentes, gastos del día a día, metas de ahorro (con cuentas remuneradas), inversiones y deudas.

Los datos se guardan **solo en el móvil** (SQLite local). No hay servidor ni cuentas: la app funciona sin conexión.

## Qué hace

- **Inicio**: restante del mes, patrimonio total (abre Patrimonio), tres indicadores y desglose por bloque y por categoría (color e icono) en tarjetas agrupadas. Sin presupuestos.
- **Mes**: subpestañas **Gastos | Facturas | Ingresos**. Facturas con ✓ de pagada; se repiten cada mes hasta darlas de baja.
- **Gasto**: alta rápida con calculadora (`+ − × ÷`), categoría y fecha.
- **Patrimonio** (subpestañas **Ahorro** | **Inversión**):
  - **Ahorro**: metas con objetivo, aportación mínima mensual, progreso y meses restantes.
  - **Inversión**: activos con lo aportado, valor actual y ganancia/pérdida. Cada aportación puede llevar las **unidades** exactas (participaciones del bróker) o el **precio de compra** por unidad (histórico y precio medio). El monto inicial puede llevar **unidades iniciales**. Con un **ticker** (p. ej. `NVDA`) el valor se calcula con el precio de mercado, que se actualiza al abrir la app.
- **Deudas**: saldo, cuota, interés, tabla de amortización y fecha de fin.
- **Totales** (pestaña con dos subpestañas): **Anual** = gráfico ancho por mes (al tocar, resumen y acceso al mes) y meses agrupados; **Total** = patrimonio total (ahorros + inversiones + cuenta del banco), gráfico por año y años agrupados. El gráfico de patrimonio es a coste, sin cotizaciones antiguas.
- **Ajustes** (engranaje del encabezado): tarjetas por sección. Tema (Sistema / Claro / Oscuro), paleta de color, moneda, saldo del banco, categorías (color e icono), facturas recurrentes (editar/reactivar).
- El botón **+** depende de la pestaña: gasto en Inicio y Mes; aportar o crear en Patrimonio y Deudas. En Totales no aparece.
- **Exportar**: copia de seguridad (JSON) y movimientos (CSV para Excel).
- **Importar**: el Excel de presupuesto (`.xlsx`) o una copia JSON. Antes de reemplazar los datos muestra un resumen, avisos y las diferencias con los totales del Excel.

Tema Material 3 de alto contraste (claro y oscuro) con 4 paletas: Azul Cobalto y Grafito (por defecto), Índigo y Violeta, Ámbar / Dorado y Carbón, Verde Bosque y Arena. En Ajustes se elige Sistema, Claro u Oscuro y la paleta; ambas elecciones se guardan en el móvil. Tipografía Inter; los importes usan cifras tabulares.

## Stack

Expo SDK 58 · expo-router · TypeScript estricto · react-native-paper (MD3) · expo-sqlite · SheetJS (xlsx, empaquetado en `vendor/`).

Importes en céntimos enteros; todos los cálculos son funciones puras en `src/lib/calc.ts`.

```
app/            pantallas (expo-router): (tabs)/ Inicio, Mes, Patrimonio, Deudas, Totales + gasto, ajustes
src/db/         esquema SQLite y consultas
src/lib/        cálculos, dinero, meses, exportación, importación del Excel
src/components/ componentes compartidos
tests/          tests de la lógica (node --test)
```

Más detalle en [SPEC.md](SPEC.md) (especificación técnica) y [PLAN.md](PLAN.md) (plan y decisiones).

## Desarrollo

Requisitos: Node 24+ y npm. No hace falta Android Studio ni el SDK de Android.

```bash
npm install
npm test            # tests de la lógica
npm run typecheck   # comprobación de tipos
npm run web         # vista previa en el navegador, solo en localhost
```

La vista previa web es solo para revisar pantallas; la app de verdad es la de Android.

## Generar el APK

El APK se compila en la nube de Expo (EAS Build), así que no hay que instalar nada en el ordenador.

1. Crea una cuenta gratuita en [expo.dev](https://expo.dev).
2. En la carpeta del proyecto:

   ```bash
   npm install
   npx eas-cli login
   npx eas-cli update:configure   # solo la primera vez: enlaza el proyecto y activa EAS Update
   npx eas-cli build -p android --profile preview
   ```

3. Cuando termine (unos minutos), EAS da un enlace y un QR. Ábrelo en el móvil, descarga el `.apk` e instálalo (Android pedirá permitir apps de origen desconocido).
4. En la app: **Ajustes → Importar → Importar Excel (.xlsx)** y elige el presupuesto exportado como `.xlsx`.

### Actualizar la app ya instalada

Para cambios de código (pantallas, lógica) no hace falta otro APK:

```bash
npx eas-cli update --channel preview
```

La app descarga la actualización al abrirse. Solo hay que volver a compilar el APK si se añade una dependencia nativa o se cambia la versión en `app.json`.

### Publicar actualizaciones desde GitHub

Cada push o merge a la rama `produccion` publica una actualización OTA en el canal `production` de EAS (el mismo que usa el perfil `production` de `eas.json`).

1. Crea un token en [expo.dev/settings/access-tokens](https://expo.dev/settings/access-tokens).
2. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Nombre: `EXPO_TOKEN`. Valor: el token.
3. Haz push o merge a `produccion`. El workflow ejecuta typecheck y tests y, si pasan, publica con `eas update`.

También se puede lanzar a mano desde **Actions** en GitHub. El APK tiene que estar compilado con el canal `production` para recibir estas actualizaciones.

### Si `npx eas-cli` se queda colgado

En algunas redes (oficinas, wifi públicas) el firewall corta la descarga de paquetes de npm y `npx eas-cli` no llega a arrancar. Prueba desde otra conexión (casa, datos del móvil).

## Privacidad

- Los datos solo existen en el SQLite del móvil; haz copias con **Exportar → Copia de seguridad (JSON)**.
- `tests/fixtures/`, `*.xlsx` y `*.csv` están en `.gitignore` y `tests/` en `.easignore`: los datos reales nunca se suben a GitHub ni a EAS.
