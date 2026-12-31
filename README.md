<p align="center">
  <img src="./icons/logo-a-mark.svg" alt="Ari-Control" width="84" />
</p>

<h1 align="center">Ari-Control</h1>

<p align="center">
  <strong>Gestión integral de Préstamos, Cobranzas, Gastos Personales y Divisas en tiempo real (Web PWA + APK Nativo Android).</strong>
</p>

<p align="center">
  <a href="https://ari-gastos.pages.dev">🌐 Abrir App Web</a> ·
  <a href="https://ari-gastos.pages.dev/ARI-Control.apk">📱 Descargar APK Android (v3.8.5)</a>
</p>

---

## ✨ Novedades Recientes (`v3.8.9-mesa` · APK `v3.8.5`)

- **🎨 Rediseño completo *Mesa Operativa* (Claro Perla / Oscuro Zafiro):** paleta sobria y legible con efecto cristal/blur, contraste optimizado y tipografía tabular (`tabular-nums`) para montos.
- **🎬 Splash Screen Cinematográfico de 5 Actos:** animación fluida en espiral con logo `A` vectorizado SVG nítido y salida simétrica (Perla en modo claro, Zafiro en modo oscuro).
- **📱 Experiencia Android 100% Nativa (Edge-to-Edge):**
  - Barra de estado y barra de navegación completamente integradas desde el splash screen (sin franja negra).
  - **Sin menú hamburguesa en el APK:** logo `A` + **Ari-Control** animado arriba a la izquierda; al **mantener presionado** se despliega el menú rápido (*Modo claro/oscuro*, *Descargar Excel*, *Buscar actualizaciones*).
  - **Navbar móvil flotante estilo iOS 27:** píldora líquida con deslizamiento estirado al tocar o arrastrar el dedo.
- **🔔 Notificaciones Push en Segundo Plano (incluso con la app cerrada):**
  - Receptor nativo `CobrosAlarmReceiver` con `AlarmManager` + `BOOT_COMPLETED` que consulta `/api/sync` cada 30 minutos y avisa de **Cobros hoy** y **Moras** con detalle de deudor, cuota, monto y días de atraso.
  - Centro de notificaciones desplegable con bloques diferenciados por color (Mora en rosa, Cobro hoy en zafiro, Gastos hoy en ámbar, Todo al día en esmeralda).
- **⚡ Actualizaciones OTA en vivo (sin reinstalar el APK):**
  - Ventana modal nativa en el APK mostrando la nueva versión y sus novedades recientes; actualiza la interfaz al instante sin tocar `localStorage` ni los datos sincronizados.
- **📐 Cero Scroll Horizontal en Móvil:**
  - **Mis Gastos** en *Tarjetas Bancarias Compactas* de 2 niveles.
  - **Solo Intereses** en *Tarjetas de Deudor Compactas* con 3 métricas y botones encuadrados.
  - **Cronograma de Pagos** en tarjetas por cuota sin desbordes.
  - **Pestañas de Préstamos** (`Hoy · Cartera · Solo Interés · Simular`) cuadradas al 100% del ancho.
- **🪟 Transiciones Suaves Globales:** animaciones GPU al cambiar de apartado, abrir/cerrar ventanas modales, calendarios, selectores y menús (incluyendo ventana personalizada estilo Ari-Control para WhatsApp).

---

## 🧩 Características por Sección

### 1. 📊 Centro de Control (`Inicio`)
- Resumen ejecutivo en tiempo real: **Por Cobrar**, **Recuperado**, **Solo Interés** y **Mis Gastos**.
- Barra de acceso rápido (**Cobrar Hoy**, **+ Préstamo**, **+ Gasto**).
- Lista de **Deudores Activos** con cobro directo de cuota o solo interés en 1 toque.
- Gráficos interactivos (*Distribución de Gastos* y *Balance: Gastos vs Cartera y Cobros*) con tooltips detallados y navegación al hacer clic.

### 2. 💼 Préstamos & Cobranzas (`Préstamos`)
- **Agenda del Día (`Hoy`):** clientes con vencimiento hoy o en mora, con botones de **Cobrar Cuota**, **Solo Interés**, **Cronograma** y **WhatsApp** (recordatorio automático + ventana propia para guardar celular `+51`).
- **Cartera Completa (`Cartera`):** seguimiento de cuotas pagadas, capital en calle, historial, recibos digitales térmicos compartibles por WhatsApp y reversión segura de cobros.
- **Detector de Solo Intereses (`Solo Interés`):** control exclusivo de renovaciones/pagos de interés que no descuentan capital.
- **Simulador de Préstamos (`Simular`):** cálculo instantáneo de cuota, interés y fechas para frecuencias diaria (L-S / L-D), semanal, quincenal y mensual.

### 3. 🧾 Mis Gastos (`Gastos`)
- **Aislamiento estricto de divisas:** bóvedas independientes para **Soles (`S/`)** y **Euros (`€`)** sin mezclar totales.
- Filtros instantáneos por **búsqueda**, **mes** y **categoría** (con cierre automático al hacer scroll).
- Tarjetas bancarias compactas con concepto, nota, categoría, método de pago, fecha, monto y edición/eliminación directa.
- Exportación a **Excel (`.xlsx`)** con tabla resumen y detalle completo.

### 4. 💱 Conversor de Divisas (`Divisas`)
- Cotizaciones en vivo **USD / EUR / PEN** con referencia **BCP** (compra y venta) y conversión bidireccional instantánea.

---

## 🛡️ Arquitectura, Sincronización y Protección de Datos

| Componente | Tecnología | Función |
| :--- | :--- | :--- |
| **Frontend Web / PWA** | HTML5 + CSS3 (*Mesa Operativa*) + Vanilla JS + Chart.js + SheetJS | Interfaz responsiva multi-página con soporte offline (`sw.js`) |
| **Sincronización Cloud** | Cloudflare Pages Functions (`functions/api/sync.js`) + **Cloudflare D1** | Sincronización 24/7 en tiempo real entre Web y APK Android |
| **APK Nativo Android** | Java (`MainActivity.java`, `CobrosAlarmReceiver.java`, `GenericFileProvider.java`) | Edge-to-Edge, puente nativo, notificaciones en segundo plano y actualizador OTA |
| **Bóveda de Seguridad** | `js/storage.js` + `localStorage` + D1 | Fusión inteligente sin borrado ni reinicio de registros históricos |

---

## 🚀 Despliegue y Compilación

- **Despliegue OTA (Cloudflare Pages + GitHub automático):**
  ```powershell
  .\deploy_ota.ps1 -VersionName "3.8.9-mesa" -Notes "Descripción de cambios"
  ```
- **Compilación del APK Nativo Android (`ARI-Control.apk`):**
  ```powershell
  .\compile_apk.ps1
  ```
