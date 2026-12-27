import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Pencil,
  Play,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useTymioStore } from "../../app/useTymioStore";
import {
  addDaysToDateISO,
  getEffectiveTaskPriority,
  getReviewStatus,
  getTodayDateISO,
  isTaskUrgent72h,
  sortSubjectsByNextReview,
  sortTasksByPriorityAndDeadline,
} from "../../shared/utils/time";
import { DateInput } from "../../shared/components/DateInput";

const SUBJECT_COLORS = [
  "#f43f5e",
  "#38bdf8",
  "#34d399",
  "#a78bfa",
  "#fbbf24",
  "#fb7185",
];

const PRIORITY_META: Record<number, { label: string; style: string }> = {
  3: {
    label: "Prioridad: Alta",
    style: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  2: {
    label: "Prioridad: Media",
    style: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  1: {
    label: "Prioridad: Baja",
    style: "bg-slate-800 text-slate-300 border-slate-700",
  },
};

interface TasksViewProps {
  onStartTaskFocus: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({ onStartTaskFocus }) => {
  const {
    subjects,
    subjectReviews,
    tasks,
    snapshot,
    selectedSubjectFilter,
    setSelectedSubjectFilter,
    createSubject,
    updateSubject,
    updateSubjectReview,
    deleteSubject,
    createSubjectReview,
    deleteSubjectReview,
    createTask,
    updateTask,
    deleteTask,
    selectActiveTask,
  } = useTymioStore();

  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectColor, setNewSubjectColor] = useState(SUBJECT_COLORS[0]);
  const [newSubjectNextReview, setNewSubjectNextReview] = useState("");
  const [showSubjectForm, setShowSubjectForm] = useState(false);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectName, setEditSubjectName] = useState("");
  const [editSubjectColor, setEditSubjectColor] = useState(SUBJECT_COLORS[0]);

  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [reviewNoteDrafts, setReviewNoteDrafts] = useState<Record<string, string>>({});
  const [reviewDateDrafts, setReviewDateDrafts] = useState<Record<string, string>>({});
  const [reviewPomodorosDrafts, setReviewPomodorosDrafts] = useState<Record<string, string>>({});

  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubjectId, setTaskSubjectId] = useState<string>("");
  const [taskPriority, setTaskPriority] = useState<number>(2);
  const [taskDueDate, setTaskDueDate] = useState<string>("");
  const [taskEstPomodoros, setTaskEstPomodoros] = useState(2);
  const [taskIsReview, setTaskIsReview] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState("");
  const [editTaskSubjectId, setEditTaskSubjectId] = useState("");
  const [editTaskPriority, setEditTaskPriority] = useState(2);
  const [editTaskDueDate, setEditTaskDueDate] = useState("");
  const [editTaskEstPomodoros, setEditTaskEstPomodoros] = useState(1);
  const [editTaskIsReview, setEditTaskIsReview] = useState(false);

  const todayISO = getTodayDateISO();
  const orderedSubjects = sortSubjectsByNextReview(subjects);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    await createSubject({
      name: newSubjectName.trim(),
      color: newSubjectColor,
      weeklyGoalMin: 300,
      nextReviewAt: newSubjectNextReview || null,
    });
    setNewSubjectName("");
    setNewSubjectNextReview("");
    setShowSubjectForm(false);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const effectiveSubjectId = taskSubjectId || selectedSubjectFilter || null;
    await createTask({
      title: taskTitle.trim(),
      subjectId: effectiveSubjectId,
      estPomodoros: taskEstPomodoros,
      priority: taskPriority,
      dueDate: taskDueDate || null,
      isReview: taskIsReview && Boolean(effectiveSubjectId),
    });
    setTaskTitle("");
    setTaskDueDate("");
    setTaskPriority(2);
    setTaskEstPomodoros(2);
    setTaskIsReview(false);
  };

  const filteredTasks = sortTasksByPriorityAndDeadline(
    selectedSubjectFilter
      ? tasks.filter((t) => t.subjectId === selectedSubjectFilter)
      : tasks,
  );

  return (
    <div className="h-full flex flex-col gap-5 p-6 max-w-5xl mx-auto overflow-hidden">
      {/* Asignaturas ordenadas por próximo repaso */}
      <section className="shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
              <BookOpen className="h-4 w-4" />
              Asignaturas (ordenadas por próximo repaso)
            </h2>
            <button
              type="button"
              onClick={() => setSelectedSubjectFilter(null)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
                selectedSubjectFilter === null
                  ? "border-slate-500 bg-slate-800 text-white"
                  : "border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              Todas ({tasks.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowSubjectForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva asignatura
          </button>
        </div>

        {showSubjectForm && (
          <form
            onSubmit={handleAddSubject}
            className="mb-3 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 p-3"
          >
            <input
              type="text"
              placeholder="Ej: Cálculo II, Inglés, TFG..."
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400">Próx. repaso:</span>
              <DateInput
                value={newSubjectNextReview}
                onChange={setNewSubjectNextReview}
                title="Fecha de próximo repaso"
                compact
              />
            </div>
            <div className="flex items-center gap-1.5">
              {SUBJECT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewSubjectColor(color)}
                  className={`h-6 w-6 rounded-full border-2 transition ${
                    newSubjectColor === color
                      ? "border-white scale-110"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600"
            >
              Añadir
            </button>
          </form>
        )}

        {orderedSubjects.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {orderedSubjects.map((sub) => {
              const active = selectedSubjectFilter === sub.id;
              const review = getReviewStatus(sub.nextReviewAt, todayISO);
              const badgeStyles = {
                overdue: "bg-rose-500/15 text-rose-300 border-rose-500/30",
                today: "bg-amber-500/15 text-amber-300 border-amber-500/30",
                soon: "bg-sky-500/15 text-sky-300 border-sky-500/30",
                upcoming: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
                unscheduled: "bg-slate-800 text-slate-400 border-slate-700",
              }[review.kind];

              const subReviews = subjectReviews.filter(
                (r) => r.subjectId === sub.id,
              );
              const isExpanded = Boolean(expandedSubjects[sub.id]);
              const noteDraft = reviewNoteDrafts[sub.id] ?? "";
              const reviewDateDraft = reviewDateDrafts[sub.id] ?? todayISO;
              const reviewPomoDraft = reviewPomodorosDrafts[sub.id] ?? "";
              const isEditingSub = editingSubjectId === sub.id;

              return (
                <div
                  key={sub.id}
                  className={`group flex flex-col gap-2 rounded-2xl border p-3 transition ${
                    active
                      ? "border-slate-500 bg-slate-800/80"
                      : "border-slate-800/90 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  {isEditingSub ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!editSubjectName.trim()) return;
                        await updateSubject({
                          id: sub.id,
                          name: editSubjectName.trim(),
                          color: editSubjectColor,
                        });
                        setEditingSubjectId(null);
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editSubjectName}
                        onChange={(e) => setEditSubjectName(e.target.value)}
                        className="flex-1 min-w-[140px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
                      />
                      <div className="flex items-center gap-1">
                        {SUBJECT_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setEditSubjectColor(color)}
                            className={`h-4 w-4 rounded-full border transition ${
                              editSubjectColor === color
                                ? "border-white scale-110"
                                : "border-transparent opacity-70"
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <button
                        type="submit"
                        className="rounded-lg bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-600"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSubjectId(null)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedSubjectFilter(active ? null : sub.id)
                        }
                        className="flex items-center gap-2 min-w-0 text-left"
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="truncate text-sm font-semibold text-slate-100">
                          {sub.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeStyles}`}
                        >
                          {review.label}
                        </span>
                        <button
                          type="button"
                          title="Editar asignatura"
                          onClick={() => {
                            setEditingSubjectId(sub.id);
                            setEditSubjectName(sub.name);
                            setEditSubjectColor(sub.color);
                          }}
                          className="hidden group-hover:inline-flex rounded-md p-1 text-slate-500 hover:text-sky-400"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar asignatura"
                          onClick={() => deleteSubject(sub.id)}
                          className="hidden group-hover:inline-flex rounded-md p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1">
                        <span>Último:</span>
                        <DateInput
                          value={sub.lastReviewedAt ?? ""}
                          onChange={(val) =>
                            void updateSubjectReview({
                              id: sub.id,
                              lastReviewedAt: val || null,
                              nextReviewAt: sub.nextReviewAt,
                            })
                          }
                          title="Fecha del último repaso"
                          compact
                        />
                      </label>

                      <label className="inline-flex items-center gap-1">
                        <span>Próx.:</span>
                        <DateInput
                          value={sub.nextReviewAt ?? ""}
                          onChange={(val) =>
                            void updateSubjectReview({
                              id: sub.id,
                              lastReviewedAt: sub.lastReviewedAt,
                              nextReviewAt: val || null,
                            })
                          }
                          title="Fecha del próximo repaso"
                          compact
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Preparar tarea de repaso para esta asignatura"
                        onClick={() => {
                          setTaskTitle(`Repasar ${sub.name}`);
                          setTaskSubjectId(sub.id);
                          setTaskDueDate(sub.nextReviewAt ?? "");
                          setTaskIsReview(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25"
                      >
                        <Plus className="h-3 w-3" />
                        Repaso
                      </button>
                      <button
                        type="button"
                        title="Marcar repaso hoy"
                        onClick={() =>
                          createSubjectReview({
                            subjectId: sub.id,
                            reviewedAt: todayISO,
                            note: noteDraft.trim() || "Repaso completado",
                            nextReviewAt:
                              sub.nextReviewAt && sub.nextReviewAt > todayISO
                                ? sub.nextReviewAt
                                : addDaysToDateISO(todayISO, 3),
                          }).then(() =>
                            setReviewNoteDrafts((d) => ({ ...d, [sub.id]: "" })),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <Check className="h-3 w-3" />
                        Repasado hoy
                      </button>
                      {[1, 3, 7].map((days) => (
                        <button
                          key={days}
                          type="button"
                          title={`Programar próximo repaso en +${days} días`}
                          onClick={() =>
                            updateSubjectReview({
                              id: sub.id,
                              lastReviewedAt: sub.lastReviewedAt ?? todayISO,
                              nextReviewAt: addDaysToDateISO(todayISO, days),
                            })
                          }
                          className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-700"
                        >
                          +{days}d
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Desplegable de repasos y anotaciones */}
                  <div className="border-t border-slate-800/80 pt-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSubjects((prev) => ({
                          ...prev,
                          [sub.id]: !prev[sub.id],
                        }))
                      }
                      className="flex w-full items-center justify-between text-[11px] font-medium text-slate-400 hover:text-slate-200"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <StickyNote className="h-3 w-3 text-amber-400" />
                        Historial de repasos ({subReviews.length})
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 space-y-2">
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!noteDraft.trim()) return;
                            const parsedPomos = Number(reviewPomoDraft);
                            await createSubjectReview({
                              subjectId: sub.id,
                              reviewedAt: reviewDateDraft || todayISO,
                              note: noteDraft.trim(),
                              pomodoros:
                                reviewPomoDraft.trim() && parsedPomos > 0
                                  ? parsedPomos
                                  : null,
                              nextReviewAt: sub.nextReviewAt,
                            });
                            setReviewNoteDrafts((d) => ({ ...d, [sub.id]: "" }));
                            setReviewDateDrafts((d) => ({ ...d, [sub.id]: todayISO }));
                            setReviewPomodorosDrafts((d) => ({ ...d, [sub.id]: "" }));
                          }}
                          className="flex flex-wrap gap-1.5"
                        >
                          <DateInput
                            value={reviewDateDraft}
                            onChange={(val) =>
                              setReviewDateDrafts((d) => ({
                                ...d,
                                [sub.id]: val || todayISO,
                              }))
                            }
                            title="Fecha del repaso"
                            compact
                          />
                          <input
                            type="text"
                            placeholder="Anotación del repaso (ej: Temas 1-3)..."
                            value={noteDraft}
                            onChange={(e) =>
                              setReviewNoteDrafts((d) => ({
                                ...d,
                                [sub.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-[140px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
                          />
                          <div
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1"
                            title="Pomodoros dedicados (opcional)"
                          >
                            <span className="text-[11px]">🍅</span>
                            <input
                              type="number"
                              min={0.5}
                              max={50}
                              step={0.5}
                              placeholder="0"
                              value={reviewPomoDraft}
                              onChange={(e) =>
                                setReviewPomodorosDrafts((d) => ({
                                  ...d,
                                  [sub.id]: e.target.value,
                                }))
                              }
                              className="w-9 bg-transparent text-xs text-slate-100 text-center focus:outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={!noteDraft.trim()}
                            className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-rose-500 hover:text-white disabled:opacity-40"
                          >
                            Guardar
                          </button>
                        </form>

                        {subReviews.length === 0 ? (
                          <p className="text-[11px] text-slate-500 italic">
                            Aún no hay repasos registrados.
                          </p>
                        ) : (
                          <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                            {subReviews.map((rev) => (
                              <div
                                key={rev.id}
                                className="flex items-start justify-between gap-2 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="font-mono text-slate-400">
                                    {rev.reviewedAt}
                                  </span>
                                  {rev.pomodoros !== null && rev.pomodoros > 0 && (
                                    <span className="inline-flex items-center rounded-full bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.2 text-[10px] font-medium text-rose-300 tabular-nums">
                                      {Number.isInteger(rev.pomodoros)
                                        ? rev.pomodoros
                                        : Number(rev.pomodoros.toFixed(2))}{" "}
                                      🍅
                                    </span>
                                  )}
                                  <span className="text-slate-200 break-words">
                                    {rev.note || "Sin nota"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => deleteSubjectReview(rev.id)}
                                  className="shrink-0 text-slate-500 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Nueva Tarea */}
      <form
        onSubmit={handleAddTask}
        className="shrink-0 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3"
      >
        <input
          type="text"
          placeholder="¿Qué vas a estudiar o resolver hoy?"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          className="flex-1 min-w-[200px] rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
        />

        <select
          value={taskSubjectId}
          onChange={(e) => setTaskSubjectId(e.target.value)}
          className="rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-rose-500 focus:outline-none"
        >
          <option value="">Sin asignatura</option>
          {orderedSubjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2">
          <span className="text-xs text-slate-400">Prioridad:</span>
          <select
            value={taskPriority}
            onChange={(e) => setTaskPriority(Number(e.target.value))}
            title="Prioridad de la tarea"
            className="bg-transparent text-sm text-slate-200 focus:outline-none"
          >
            <option value={3} className="bg-slate-950">Alta</option>
            <option value={2} className="bg-slate-950">Media</option>
            <option value={1} className="bg-slate-950">Baja</option>
          </select>
        </div>

        <DateInput
          value={taskDueDate}
          onChange={setTaskDueDate}
          title="Fecha límite (opcional)"
          className="rounded-xl py-2"
        />

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2">
          <span className="text-xs text-slate-400">Est. 🍅</span>
          <input
            type="number"
            min={1}
            max={20}
            value={taskEstPomodoros}
            onChange={(e) => setTaskEstPomodoros(Number(e.target.value))}
            className="w-10 bg-transparent text-sm text-slate-100 focus:outline-none text-center"
          />
        </div>

        {(taskSubjectId || selectedSubjectFilter) && (
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-300 cursor-pointer">
            <input
              type="checkbox"
              checked={taskIsReview}
              onChange={(e) => setTaskIsReview(e.target.checked)}
              className="h-3.5 w-3.5 accent-sky-400"
            />
            Es repaso
          </label>
        )}

        <button
          type="submit"
          disabled={!taskTitle.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Añadir
        </button>
      </form>

      {/* Lista de Tareas */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-500">
            No hay tareas todavía. Añade tu primera tarea de estudio arriba.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const subject = task.subjectId
              ? subjects.find((s) => s.id === task.subjectId)
              : undefined;
            const isFocused = snapshot.activeTaskId === task.id;
            const isDone = task.status === "done";
            const urgent72h = !isDone && isTaskUrgent72h(task.dueDate);
            const effPriority = getEffectiveTaskPriority(task);
            const prioMeta = PRIORITY_META[effPriority] ?? PRIORITY_META[2];
            const isEditingTask = editingTaskId === task.id;

            if (isEditingTask) {
              return (
                <form
                  key={task.id}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editTaskTitle.trim()) return;
                    await updateTask({
                      id: task.id,
                      title: editTaskTitle.trim(),
                      subjectId: editTaskSubjectId,
                      priority: editTaskPriority,
                      dueDate: editTaskDueDate,
                      estPomodoros: editTaskEstPomodoros,
                      isReview: editTaskIsReview && Boolean(editTaskSubjectId),
                    });
                    setEditingTaskId(null);
                  }}
                  className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-500/50 bg-slate-900/90 p-3"
                >
                  <input
                    type="text"
                    value={editTaskTitle}
                    onChange={(e) => setEditTaskTitle(e.target.value)}
                    className="flex-1 min-w-[180px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                  />
                  <select
                    value={editTaskSubjectId}
                    onChange={(e) => setEditTaskSubjectId(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="">Sin asignatura</option>
                    {orderedSubjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editTaskPriority}
                    onChange={(e) => setEditTaskPriority(Number(e.target.value))}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value={3}>Prioridad: Alta</option>
                    <option value={2}>Prioridad: Media</option>
                    <option value={1}>Prioridad: Baja</option>
                  </select>
                  <DateInput
                    value={editTaskDueDate}
                    onChange={setEditTaskDueDate}
                    title="Fecha límite (opcional)"
                    className="rounded-xl"
                    compact
                  />
                  <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5">
                    <span className="text-[11px] text-slate-400">🍅</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editTaskEstPomodoros}
                      onChange={(e) =>
                        setEditTaskEstPomodoros(Number(e.target.value))
                      }
                      className="w-9 bg-transparent text-xs text-slate-100 text-center focus:outline-none"
                    />
                  </div>
                  {editTaskSubjectId && (
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editTaskIsReview}
                        onChange={(e) => setEditTaskIsReview(e.target.checked)}
                        className="h-3 w-3 accent-sky-400"
                      />
                      Repaso
                    </label>
                  )}
                  <button
                    type="submit"
                    className="rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTaskId(null)}
                    className="rounded-xl px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                </form>
              );
            }

            return (
              <div
                key={task.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${
                  isFocused
                    ? "border-rose-500/60 bg-rose-500/10"
                    : urgent72h
                      ? "border-rose-500/40 bg-rose-500/5 hover:border-rose-500/60"
                      : "border-slate-800/90 bg-slate-900/60 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateTask({
                        id: task.id,
                        status: isDone ? "todo" : "done",
                      })
                    }
                    className="shrink-0 text-slate-400 hover:text-emerald-400"
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p
                        className={`truncate text-sm font-medium ${
                          isDone ? "line-through text-slate-500" : "text-slate-100"
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.isReview && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-medium text-sky-300 shrink-0">
                          Repaso
                        </span>
                      )}
                      {urgent72h && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-semibold text-rose-300 shrink-0">
                          <AlertTriangle className="h-3 w-3" />
                          &lt; 72h
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <span
                        className={`rounded-full border px-2 py-0.2 text-[10px] font-medium ${prioMeta.style}`}
                      >
                        {prioMeta.label}
                      </span>
                      {subject && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: subject.color }}
                          />
                          {subject.name}
                        </span>
                      )}
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Calendar className="h-3 w-3" />
                          {task.dueDate}
                        </span>
                      )}
                      <span
                        className={`text-[11px] tabular-nums ${
                          !isDone && task.donePomodoros > task.estPomodoros
                            ? "text-amber-300 font-medium"
                            : "text-slate-400"
                        }`}
                      >
                        {task.donePomodoros} / {task.estPomodoros} 🍅
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isDone && (
                    <>
                      <select
                        value={effPriority}
                        onChange={(e) =>
                          updateTask({
                            id: task.id,
                            priority: Number(e.target.value),
                          })
                        }
                        title="Cambiar prioridad de la tarea"
                        className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-300 focus:outline-none"
                      >
                        <option value={3}>Prioridad: Alta</option>
                        <option value={2}>Prioridad: Media</option>
                        <option value={1}>Prioridad: Baja</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await selectActiveTask(task.id);
                          onStartTaskFocus();
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-rose-500 hover:text-white transition"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Enfocar
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    title="Editar tarea"
                    onClick={() => {
                      setEditingTaskId(task.id);
                      setEditTaskTitle(task.title);
                      setEditTaskSubjectId(task.subjectId ?? "");
                      setEditTaskPriority(task.priority);
                      setEditTaskDueDate(task.dueDate ?? "");
                      setEditTaskEstPomodoros(task.estPomodoros);
                      setEditTaskIsReview(task.isReview);
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-sky-400"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
