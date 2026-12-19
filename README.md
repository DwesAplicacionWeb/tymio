# Tymio

Aplicación de escritorio para Windows (construida con **Tauri v2 + React + TypeScript + SQLite**) pensada para estudiar con Pomodoros personalizables, poca fricción y funcionamiento **100% offline**.

## Funciones principales

- **Temporizador Pomodoro personalizable:** Presets editables (*Clásico 25/5*, *Deep Work 50/10*, *Sprint 15/3* y personalizados), motor monotónico sin *drift* y notificaciones nativas de Windows.
- **Asignaturas y repasos espaciados:** Control de último y próximo repaso, ordenación automática por repaso más cercano e historial desplegable con anotaciones por cada repaso.
- **Tareas con prioridad y fechas límite:** Prioridad *Alta / Media / Baja* y fecha límite opcional; si quedan menos de 72 horas, la tarea sube automáticamente a prioridad *Alta* arriba del todo.
- **Experiencia de escritorio:** Mini-widget flotante *Always-on-Top*, System Tray con menú rápido y atajos globales (`Ctrl+Alt+P` pausar/reanudar, `Ctrl+Alt+D` Parking Lot, `Ctrl+Alt+W` mini-widget).
- **Parking Lot de distracciones:** Captura rápida de pensamientos intrusivos durante el estudio.
- **Sonidos ambiente offline:** Ruido marrón, lluvia limpia y biblioteca con pausa automática en descansos y soporte para cargar tus propios archivos de audio.
- **Copia de seguridad JSON:** Exportación e importación completa de tus datos.
- **Modo navideño estacional:** Copos de nieve ligeros (con botón para desactivarlos) y gorro de Santa Claus en el logo **T**, activos automáticamente del 15 de diciembre al 7 de enero.

## Generar el instalador `.exe` en GitHub Actions (sin instalar nada en tu PC)

El proyecto incluye el workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) que compila el instalador `Tymio_*_x64-setup.exe` y el `.msi` en la nube usando una máquina Windows de GitHub.

### 1. Subir el proyecto a GitHub

Crea un repositorio nuevo en GitHub (vacío) y ejecuta en PowerShell dentro de la carpeta del proyecto:

```powershell
git init
git add .
git commit -m "Versión inicial de Tymio"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

### 2. Compilar y descargar el `.exe`

Tienes dos formas:

- **Desde el botón manual (Artifacts):**
  1. En tu repositorio de GitHub, ve a la pestaña **Actions**.
  2. Selecciona **Build & Release Tymio** en la barra izquierda.
  3. Pulsa **Run workflow** y espera a que termine (~5–10 minutos).
  4. Entra en la ejecución completada y descarga **Tymio-Windows-Installers** (contiene el `.exe` y el `.msi`).

- **Publicando una Release para compartir enlace directo:**
  ```powershell
  git tag v0.1.0
  git push origin v0.1.0
  ```
  Al terminar el workflow, los instaladores `.exe` y `.msi` aparecerán adjuntos automáticamente en la pestaña **Releases** de tu repositorio, listos para compartir.

> **Nota sobre Windows SmartScreen:** Al ser un ejecutable nuevo sin certificado comercial de firma digital, la primera vez que alguien lo abra Windows puede mostrar el aviso *"Windows protegió su PC"*. Basta con pulsar **Más información → Ejecutar de todas formas**. Las personas que instalen Tymio **no** necesitan instalar Rust, Node.js ni ningún otro programa adicional.

## Desarrollo local (solo frontend / vista web)

```powershell
npm.cmd install
npm.cmd run dev     # Previsualización web en http://localhost:1420
npm.cmd test        # Ejecutar tests unitarios
npm.cmd run build   # Compilar frontend en dist/
```
