# Tymio — Arquitectura del Proyecto (Tauri v2)

## Visión general
Tymio es una aplicación de escritorio Windows **Local-First** construida con **Tauri v2 (Rust)** en el backend nativo y **React + TypeScript + Tailwind CSS** en la interfaz.

## Capas
1. **Presentación (`src/`)**
   - `app/`: Layout principal, navegación por pestañas y estado global (`Zustand`).
   - `features/timer/`: Temporizador Pomodoro personalizable, selector de presets y controles.
   - `features/tasks/`: Gestión de asignaturas (con color y meta semanal) y tareas estimadas en pomodoros.
   - `shared/`: Tipos compartidos e integraciones IPC con Tauri (`invoke` / `listen`), con fallback limpio en memoria para previsualización web.
2. **Backend Nativo (`src-tauri/src/`)**
   - `engine/`: Máquina de estados (`TimerEngine`) basada en reloj monotónico (`std::time::Instant`) para evitar *drift*, con hilo de ticks cada 500 ms y emisión de eventos `timer:tick` y `timer:phase-completed`.
   - `db/`: Persistencia SQLite (`rusqlite` con `bundled`) en `%APPDATA%/com.tymio.app/tymio.db` y migraciones automáticas.
   - `system/`: Integración Windows con System Tray (`tray-icon`) y actualización dinámica del tooltip con el tiempo restante.
   - `commands/`: Comandos Tauri tipados para controlar el timer, presets, asignaturas, tareas y sesiones.

## Modelo de Datos (SQLite)
- `subjects`: Asignaturas o proyectos (`id`, `name`, `color`, `weekly_goal_min`, `archived`, `created_at`).
- `tasks`: Tareas asociadas a asignaturas (`id`, `subject_id`, `title`, `notes`, `priority`, `est_pomodoros`, `done_pomodoros`, `status`, `created_at`).
- `pomodoro_presets`: Perfiles de tiempo (`id`, `name`, `focus_min`, `short_break_min`, `long_break_min`, `cycles_before_long`, `auto_start_break`, `auto_start_focus`, `is_default`).
- `study_sessions`: Registro histórico de sesiones completadas o interrumpidas (`id`, `task_id`, `subject_id`, `preset_id`, `phase`, `started_at`, `ended_at`, `planned_sec`, `actual_sec`, `status`).

## Hoja de ruta
- **Fase 1 (Actual):** Motor Pomodoro + presets personalizables + asignaturas/tareas + SQLite + notificaciones Windows + System Tray.
- **Fase 2:** Mini-widget flotante Always-on-Top + atajos globales + Parking Lot de distracciones + sonidos ambientales.
- **Fase 3:** Planificador diario (Time Blocking) + analítica avanzada (heatmap, horas por asignatura) + repetición espaciada + backup.
