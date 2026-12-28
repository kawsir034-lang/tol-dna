import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  CloudSun,
  Copy,
  Delete,
  ExternalLink,
  MapPin,
  Moon,
  Pause,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sun,
  Trash2,
  Volume2,
} from "lucide-react";
import type {
  AppDefinition,
  AssistantSettings,
  AssistantVoice,
  CalcHistoryItem,
  CalendarEvent,
  ContactItem,
  DeepLinkMode,
  DraftComposeState,
  NoteItem,
  TaskItem,
  TimerPresetRequest,
  WeatherData,
} from "../types/assistant";
import { buildDeepLink } from "../lib/deepLinks";
import { PWAInstallButton } from "./PWAInstallButton";

/* ---------- 1. Notes App ---------- */
export function NotesApp({
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: {
  notes: NoteItem[];
  onAddNote: (title: string, content: string) => void;
  onUpdateNote: (id: string, title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    notes[0]?.id ?? null
  );
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState(notes[0]?.title ?? "");
  const [content, setContent] = useState(notes[0]?.content ?? "");

  const filtered = useMemo(() => {
    if (!search.trim()) return notes;
    const q = search.toLowerCase();
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, search]);

  useEffect(() => {
    const active = notes.find((n) => n.id === selectedId);
    if (active) {
      setTitle(active.title);
      setContent(active.content);
    } else if (notes.length > 0 && !selectedId) {
      setSelectedId(notes[0].id);
      setTitle(notes[0].title);
      setContent(notes[0].content);
    }
  }, [notes, selectedId]);

  const handleNew = () => {
    onAddNote("নতুন নোট", "");
    setTimeout(() => {
      setSelectedId(null);
      setTitle("নতুন নোট");
      setContent("");
    }, 0);
  };

  const handleSave = () => {
    if (!title.trim() && !content.trim()) return;
    if (selectedId && notes.some((n) => n.id === selectedId)) {
      onUpdateNote(selectedId, title.trim() || "শিরোনামহীন নোট", content);
    } else {
      onAddNote(title.trim() || "শিরোনামহীন নোট", content);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-5 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            নোটস
          </h1>
          <button
            type="button"
            onClick={handleNew}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus size={14} />
            নতুন
          </button>
        </div>

        <div className="relative mt-3">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নোট খুঁজুন..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
        </div>

        <div className="mt-3 flex flex-col gap-1.5 max-h-[420px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              কোনো নোট নেই। ভয়েস দিয়ে বলুন “নোটস খুলে বাজারের তালিকা লিখো”।
            </p>
          ) : (
            filtered.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setSelectedId(n.id);
                  setTitle(n.title);
                  setContent(n.content);
                }}
                className={`flex flex-col items-start rounded-lg px-3 py-2.5 text-left transition-colors ${
                  selectedId === n.id
                    ? "bg-blue-50 text-blue-900 dark:bg-blue-500/15 dark:text-blue-200"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.04]"
                }`}
              >
                <span className="w-full truncate text-sm font-medium">
                  {n.title}
                </span>
                <span className="mt-0.5 w-full truncate text-xs text-slate-500 dark:text-slate-400">
                  {n.content || "খালি নোট"}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="flex min-h-[460px] flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="নোটের শিরোনাম..."
          className="border-b border-slate-200 bg-transparent pb-3 font-display text-xl font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/[0.08] dark:text-slate-100"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="এখানে লিখুন..."
          className="mt-4 flex-1 resize-none bg-transparent text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-200"
        />
        <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-white/[0.08]">
          {selectedId && notes.some((n) => n.id === selectedId) ? (
            <button
              type="button"
              onClick={() => {
                onDeleteNote(selectedId);
                setSelectedId(null);
                setTitle("");
                setContent("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              <Trash2 size={14} />
              মুছে ফেলুন
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            সংরক্ষণ করুন
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 2. Tasks & Reminders App ---------- */
export function TasksApp({
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: {
  tasks: TaskItem[];
  onAddTask: (title: string, dueTime?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");

  const filtered = tasks.filter((t) => {
    if (filter === "active") return !t.completed;
    if (filter === "done") return t.completed;
    return true;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask(title.trim(), dueTime.trim() || undefined);
    setTitle("");
    setDueTime("");
  };

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-5">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/[0.08] sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            কাজ ও রিমাইন্ডার
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            বাকি আছে {tasks.filter((t) => !t.completed).length}টি · সম্পন্ন {tasks.filter((t) => t.completed).length}টি
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/[0.06]">
          {(
            [
              { id: "all", label: "সব" },
              { id: "active", label: "বাকি" },
              { id: "done", label: "সম্পন্ন" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === f.id
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#1F2532] dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#141820] sm:flex-row"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="নতুন কাজ বা রিমাইন্ডার লিখুন..."
          className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
        />
        <input
          type="text"
          value={dueTime}
          onChange={(e) => setDueTime(e.target.value)}
          placeholder="সময় (যেমন: সন্ধ্যা ৭টা)"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100 sm:w-44"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus size={15} />
          যোগ করুন
        </button>
      </form>

      <div className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200 bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#141820]">
        {filtered.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            কোনো কাজ নেই।
          </div>
        ) : (
          filtered.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <button
                type="button"
                onClick={() => onToggleTask(task.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                {task.completed ? (
                  <CheckCircle2
                    size={18}
                    className="shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                ) : (
                  <Circle size={18} className="shrink-0 text-slate-400" />
                )}
                <div className="min-w-0">
                  <p
                    className={`truncate text-sm ${
                      task.completed
                        ? "line-through text-slate-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {task.title}
                  </p>
                  {task.dueTime && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {task.dueTime}
                    </p>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDeleteTask(task.id)}
                className="text-slate-400 hover:text-rose-500"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- 3. Calendar App ---------- */
export function CalendarApp({
  events,
  onAddEvent,
  onDeleteEvent,
}: {
  events: CalendarEvent[];
  onAddEvent: (ev: Omit<CalendarEvent, "id">) => void;
  onDeleteEvent: (id: string) => void;
}) {
  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(
    today.toISOString().slice(0, 10)
  );
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");

  const year = today.getFullYear();
  const month = today.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = String(i + 1).padStart(2, "0");
    const m = String(month + 1).padStart(2, "0");
    return `${year}-${m}-${d}`;
  });

  const selectedEvents = events.filter((e) => e.date === selectedDate);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddEvent({
      title: title.trim(),
      date: selectedDate,
      time: time.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setTitle("");
    setTime("");
    setNotes("");
  };

  return (
    <div className="mx-auto grid w-full max-w-[1100px] grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          {today.toLocaleDateString("bn-BD", {
            month: "long",
            year: "numeric",
          })}
        </h1>
        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          {["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"].map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDay }).map((_, idx) => (
            <div key={`pad-${idx}`} />
          ))}
          {days.map((dateStr, idx) => {
            const hasEvent = events.some((e) => e.date === dateStr);
            const isSelected = selectedDate === dateStr;
            const isToday = dateStr === today.toISOString().slice(0, 10);
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                className={`flex h-12 flex-col items-center justify-center rounded-lg font-mono text-sm transition-colors ${
                  isSelected
                    ? "bg-blue-600 text-white"
                    : isToday
                    ? "border border-blue-500/50 text-blue-600 dark:text-blue-400"
                    : "hover:bg-slate-100 text-slate-800 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                }`}
              >
                <span>{idx + 1}</span>
                {hasEvent && (
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      isSelected ? "bg-white" : "bg-blue-500"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            ইভেন্টসমূহ
          </h2>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {selectedDate}
          </p>
        </div>

        <form onSubmit={handleAdd} className="space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ইভেন্টের নাম..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
          <input
            type="text"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            placeholder="সময় (যেমন: সকাল ১০টা)"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            ইভেন্ট যোগ করুন
          </button>
        </form>

        <div className="mt-2 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
          {selectedEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              এই তারিখে কোনো ইভেন্ট নেই।
            </p>
          ) : (
            selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {ev.title}
                  </p>
                  {ev.time && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ev.time}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteEvent(ev.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 4. Calculator App ---------- */
export function CalculatorApp({
  history,
  lastExpression,
  onAddHistory,
  onClearHistory,
}: {
  history: CalcHistoryItem[];
  lastExpression: { expr: string; result: string } | null;
  onAddHistory: (expr: string, result: string) => void;
  onClearHistory: () => void;
}) {
  const [expr, setExpr] = useState(lastExpression?.expr || "");
  const [result, setResult] = useState(lastExpression?.result || "0");

  useEffect(() => {
    if (lastExpression) {
      setExpr(lastExpression.expr);
      setResult(lastExpression.result);
    }
  }, [lastExpression]);

  const evaluate = () => {
    const clean = expr
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/[^\d+\-*/().%\s]/g, "");
    if (!clean) return;
    try {
      const val = new Function(`"use strict"; return (${clean});`)();
      if (typeof val === "number" && Number.isFinite(val)) {
        const resStr = Number.isInteger(val)
          ? String(val)
          : String(Number(val.toFixed(6)));
        setResult(resStr);
        onAddHistory(expr, resStr);
      }
    } catch {
      setResult("ভুল হিসাব");
    }
  };

  const keys = [
    "C",
    "(",
    ")",
    "÷",
    "7",
    "8",
    "9",
    "×",
    "4",
    "5",
    "6",
    "-",
    "1",
    "2",
    "3",
    "+",
    "0",
    ".",
    "DEL",
    "=",
  ];

  const onKey = (k: string) => {
    if (k === "C") {
      setExpr("");
      setResult("0");
    } else if (k === "DEL") {
      setExpr((p) => p.slice(0, -1));
    } else if (k === "=") {
      evaluate();
    } else {
      setExpr((p) => p + k);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-[900px] grid-cols-1 gap-5 md:grid-cols-[360px_1fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-right dark:border-white/[0.06] dark:bg-[#0C0F14]">
          <p className="min-h-[20px] truncate font-mono text-xs text-slate-500 dark:text-slate-400">
            {expr || " "}
          </p>
          <p className="mt-1 truncate font-mono text-3xl font-semibold text-slate-900 dark:text-slate-50">
            {result}
          </p>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onKey(k)}
              className={`flex h-12 items-center justify-center rounded-lg font-mono text-base font-medium transition-colors ${
                k === "="
                  ? "bg-blue-600 text-white hover:bg-blue-700"
                  : ["÷", "×", "-", "+"].includes(k)
                  ? "bg-slate-200 text-slate-900 hover:bg-slate-300 dark:bg-white/[0.12] dark:text-slate-100"
                  : k === "C"
                  ? "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  : "bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-100 dark:hover:bg-white/[0.1]"
              }`}
            >
              {k === "DEL" ? <Delete size={17} /> : k}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/[0.08]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            হিসাবের ইতিহাস
          </h2>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-rose-600 hover:underline dark:text-rose-400"
            >
              মুছুন
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            ভয়েস দিয়ে বলুন “১২৫০ গুণ ৮ কত?” অথবা কীপ্যাডে হিসাব করুন।
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setExpr(item.expression);
                  setResult(item.result);
                }}
                className="flex w-full items-center justify-between py-2.5 text-left hover:opacity-80"
              >
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {item.expression}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  = {item.result}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- 5. Clock & Timer App ---------- */
export function ClockTimerApp({
  presetRequest,
}: {
  presetRequest: TimerPresetRequest | null;
}) {
  const [now, setNow] = useState(new Date());
  const [timerSec, setTimerSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerLabel, setTimerLabel] = useState("টাইমার");
  const [inputMin, setInputMin] = useState("5");
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const lastTriggerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (presetRequest && presetRequest.triggerId !== lastTriggerRef.current) {
      lastTriggerRef.current = presetRequest.triggerId;
      const total = Math.max(
        1,
        presetRequest.minutes * 60 + presetRequest.seconds
      );
      setTimerSec(total);
      setTimerLabel(presetRequest.label || "ভয়েস টাইমার");
      setTimerRunning(true);
    }
  }, [presetRequest]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playChime();
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            new Notification("কণ্ঠ টাইমার শেষ হয়েছে", {
              body: `${timerLabel} সম্পন্ন হয়েছে।`,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, timerLabel]);

  useEffect(() => {
    if (!swRunning) return;
    const id = setInterval(() => setSwMs((p) => p + 100), 100);
    return () => clearInterval(id);
  }, [swRunning]);

  const playChime = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.2);
    } catch {
      // Audio unavailable
    }
  };

  const fmtTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const fmtSw = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const d = Math.floor((ms % 1000) / 100);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${d}`;
  };

  return (
    <div className="mx-auto grid w-full max-w-[1000px] grid-cols-1 gap-5 md:grid-cols-2">
      {/* Live Clock */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820] md:col-span-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {now.toLocaleDateString("bn-BD", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
        <p className="mt-2 font-mono text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {now.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </p>
      </div>

      {/* Countdown Timer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          {timerLabel}
        </h2>
        <p className="mt-3 font-mono text-4xl font-semibold text-blue-600 dark:text-blue-400">
          {fmtTimer(timerSec)}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={180}
            value={inputMin}
            onChange={(e) => setInputMin(e.target.value)}
            className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              const mins = Math.max(1, Number(inputMin) || 5);
              setTimerSec(mins * 60);
              setTimerRunning(false);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]"
          >
            মিনিট সেট
          </button>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            {timerRunning ? <Pause size={14} /> : <Play size={14} />}
            {timerRunning ? "বিরতি" : "শুরু"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setTimerSec((Number(inputMin) || 5) * 60);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]"
          >
            <RotateCcw size={14} />
            রিসেট
          </button>
        </div>
      </div>

      {/* Stopwatch */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          স্টপওয়াচ
        </h2>
        <p className="mt-3 font-mono text-4xl font-semibold text-slate-900 dark:text-slate-100">
          {fmtSw(swMs)}
        </p>
        <div className="mt-6 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSwRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            {swRunning ? <Pause size={14} /> : <Play size={14} />}
            {swRunning ? "থামান" : "শুরু"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSwRunning(false);
              setSwMs(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]"
          >
            <RotateCcw size={14} />
            রিসেট
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 6. Contacts & Dialer App ---------- */
export function ContactsDialerApp({
  contacts,
  onAddContact,
  onDeleteContact,
  onLogDial,
}: {
  contacts: ContactItem[];
  onAddContact: (name: string, phone: string) => void;
  onDeleteContact: (id: string) => void;
  onLogDial: (phone: string, label: string) => void;
}) {
  const [dial, setDial] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onAddContact(name.trim(), phone.trim());
    setName("");
    setPhone("");
  };

  return (
    <div className="mx-auto grid w-full max-w-[1000px] grid-cols-1 gap-5 md:grid-cols-[340px_1fr]">
      {/* Dialer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <h1 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          ডায়ালার
        </h1>
        <input
          type="text"
          value={dial}
          onChange={(e) => setDial(e.target.value)}
          placeholder="+8801..."
          className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-center font-mono text-lg text-slate-900 dark:border-white/[0.1] dark:bg-[#0C0F14] dark:text-slate-100"
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(
            (d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDial((p) => p + d)}
                className="h-11 rounded-lg bg-slate-100 font-mono text-base font-medium text-slate-900 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-100 dark:hover:bg-white/[0.12]"
              >
                {d}
              </button>
            )
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <a
            href={`tel:${dial.replace(/[^\d+]/g, "")}`}
            onClick={() => onLogDial(dial, "ডায়ালার কল")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Phone size={15} />
            কল করুন
          </a>
          <button
            type="button"
            onClick={() => setDial((p) => p.slice(0, -1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300"
          >
            <Delete size={16} />
          </button>
        </div>
      </div>

      {/* Contacts */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          সংরক্ষিত কন্টাক্ট
        </h2>

        <form onSubmit={handleSave} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="নাম..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="নম্বর..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            সেভ করুন
          </button>
        </form>

        <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
          {contacts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              এখনো কোনো কন্টাক্ট সেভ নেই।
            </p>
          ) : (
            contacts.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {c.name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {c.phone}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                    onClick={() => onLogDial(c.phone, c.name)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-emerald-600 hover:bg-emerald-50 dark:border-white/[0.1] dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                  >
                    কল
                  </a>
                  <a
                    href={`https://wa.me/${c.phone.replace(/[^\d]/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:border-white/[0.1] dark:text-blue-400 dark:hover:bg-blue-500/10"
                  >
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 7. Quick Message Composer ---------- */
export function ComposeApp({
  draft,
  allApps,
  deepLinkMode,
  onChangeDraft,
  onLogLaunch,
}: {
  draft: DraftComposeState;
  allApps: AppDefinition[];
  deepLinkMode: DeepLinkMode;
  onChangeDraft: (next: DraftComposeState) => void;
  onLogLaunch: (app: AppDefinition, uri: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const targetApp = allApps.find((a) => a.id === draft.platform);
  const bundle = targetApp
    ? buildDeepLink(
        targetApp,
        {
          target: draft.recipient,
          subject: draft.subject,
          message: draft.message,
        },
        deepLinkMode
      )
    : null;

  const copyUri = async () => {
    if (!bundle) return;
    try {
      await navigator.clipboard.writeText(bundle.primaryUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820]">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            মেসেজ কম্পোজার
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            খসড়া তৈরি করে ডিপ-লিংকের মাধ্যমে সরাসরি সংশ্লিষ্ট অ্যাপে পাঠান
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/[0.06]">
          {(["whatsapp", "sms", "gmail"] as const).map((plat) => (
            <button
              key={plat}
              type="button"
              onClick={() => onChangeDraft({ ...draft, platform: plat })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                draft.platform === plat
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#1F2532] dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {plat}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {draft.platform === "gmail"
              ? "প্রাপকের ইমেইল"
              : "প্রাপকের ফোন নম্বর (ঐচ্ছিক)"}
          </label>
          <input
            type="text"
            value={draft.recipient}
            onChange={(e) =>
              onChangeDraft({ ...draft, recipient: e.target.value })
            }
            placeholder={
              draft.platform === "gmail"
                ? "example@gmail.com"
                : "+8801712345678"
            }
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
        </div>

        {draft.platform === "gmail" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              বিষয়
            </label>
            <input
              type="text"
              value={draft.subject}
              onChange={(e) =>
                onChangeDraft({ ...draft, subject: e.target.value })
              }
              placeholder="ইমেইলের বিষয়..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            বার্তা
          </label>
          <textarea
            rows={5}
            value={draft.message}
            onChange={(e) =>
              onChangeDraft({ ...draft, message: e.target.value })
            }
            placeholder="আপনার বার্তা লিখুন..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
          />
        </div>

        {bundle && targetApp && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/[0.06] dark:bg-[#0C0F14]">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>তৈরিকৃত ডিপ-লিংক</span>
              <button
                type="button"
                onClick={copyUri}
                className="inline-flex items-center gap-1 hover:text-blue-600"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                কপি
              </button>
            </div>
            <code className="mt-1 block truncate font-mono text-xs text-slate-800 dark:text-slate-200">
              {bundle.primaryUrl}
            </code>
          </div>
        )}

        {bundle && targetApp && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={bundle.primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onLogLaunch(targetApp, bundle.primaryUrl)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Send size={14} />
              {targetApp.bnName} অ্যাপে পাঠান
              <ExternalLink size={12} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- 8. Weather App ---------- */
export function WeatherApp({
  initialCity,
}: {
  initialCity: string;
}) {
  const [city, setCity] = useState(initialCity || "Dhaka");
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWeather = async (params: { city?: string; lat?: number; lon?: number }) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (params.lat !== undefined && params.lon !== undefined) {
        qs.set("lat", String(params.lat));
        qs.set("lon", String(params.lon));
      } else if (params.city) {
        qs.set("city", params.city);
      }
      const res = await fetch(`/api/weather?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "আবহাওয়া পাওয়া যায়নি।");
      setData(json as WeatherData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCity(initialCity || "Dhaka");
    loadWeather({ city: initialCity || "Dhaka" });
  }, [initialCity]);

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setError("আপনার ব্রাউজারে লোকেশন সমর্থিত নয়।");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        loadWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => setError("লোকেশন অনুমতি দেওয়া হয়নি। অনুমতি কেন্দ্র থেকে চালু করুন।")
    );
  };

  const quickCities = ["Dhaka", "Chattogram", "Sylhet", "Rajshahi", "Khulna", "Kolkata"];

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
          লাইভ আবহাওয়া
        </h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadWeather({ city });
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="শহরের নাম..."
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-[#141820] dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            দেখুন
          </button>
          <button
            type="button"
            onClick={useMyLocation}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]"
            title="আমার বর্তমান অবস্থান"
          >
            <MapPin size={16} />
          </button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {quickCities.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setCity(c);
              loadWeather({ city: c });
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-500/40 dark:border-white/[0.08] dark:bg-[#141820] dark:text-slate-300"
          >
            {c}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-white/[0.08] dark:bg-[#141820]">
          আবহাওয়ার তথ্য আনা হচ্ছে...
        </div>
      ) : (
        data && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820]">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 dark:border-white/[0.08] sm:flex-row sm:items-center">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {data.city}
                  {data.country ? `, ${data.country}` : ""}
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="font-mono text-5xl font-semibold text-slate-900 dark:text-slate-50">
                    {data.temperature ?? "--"}°C
                  </span>
                  <span className="text-base text-slate-600 dark:text-slate-300">
                    {data.conditionText}
                  </span>
                </div>
              </div>
              <CloudSun size={42} className="text-blue-500" />
            </div>

            <div className="mt-4 flex flex-wrap gap-6 text-sm text-slate-600 dark:text-slate-300">
              <span>
                অনুভূত: <strong className="font-mono">{data.feelsLike ?? "--"}°C</strong>
              </span>
              <span>
                আর্দ্রতা: <strong className="font-mono">{data.humidity ?? "--"}%</strong>
              </span>
              <span>
                বাতাস: <strong className="font-mono">{data.windSpeed ?? "--"} km/h</strong>
              </span>
            </div>

            {data.forecast.length > 0 && (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {data.forecast.map((f) => (
                  <div
                    key={f.date}
                    className="rounded-xl border border-slate-200/80 p-3 dark:border-white/[0.07]"
                  >
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {f.date.slice(5)}
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {f.max}° / {f.min}°
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {f.conditionText}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}

/* ---------- 9. Settings App ---------- */
export function SettingsApp({
  settings,
  onUpdateSettings,
  onTestVoice,
  onClearAllData,
}: {
  settings: AssistantSettings;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onTestVoice: () => void;
  onClearAllData: () => void;
}) {
  const voices: Array<{ id: AssistantVoice; label: string; desc: string }> = [
    { id: "Kore", label: "Kore (মেয়ে)", desc: "মিষ্টি ও স্বাভাবিক মেয়ের কণ্ঠ (ডিফল্ট)" },
    { id: "Zephyr", label: "Zephyr (মেয়ে)", desc: "কোমল ও মসৃণ মেয়ের কণ্ঠ" },
    { id: "Puck", label: "Puck (পুরুষ)", desc: "প্রাণবন্ত ও দ্রুতগতির কণ্ঠ" },
    { id: "Charon", label: "Charon (পুরুষ)", desc: "গভীর ও শান্ত কণ্ঠ" },
    { id: "Fenrir", label: "Fenrir (পুরুষ)", desc: "দৃঢ় ও স্পষ্ট কণ্ঠ" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5 pb-8">
      <div className="border-b border-slate-200 pb-4 dark:border-white/[0.08]">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
          সেটিংস
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          কণ্ঠস্বর, ভাষা, কথোপকথন মোড ও থিম পছন্দমতো সাজান।
        </p>
      </div>

      {/* Voice & Conversation */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            কণ্ঠস্বর ও শোনার ইঞ্জিন
          </h2>
          <button
            type="button"
            onClick={onTestVoice}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
          >
            <Volume2 size={14} />
            কণ্ঠ পরীক্ষা করুন
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {voices.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onUpdateSettings({ voice: v.id })}
              className={`rounded-xl border p-3 text-left transition-colors ${
                settings.voice === v.id
                  ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/15"
                  : "border-slate-200 hover:bg-slate-50 dark:border-white/[0.08] dark:hover:bg-white/[0.04]"
              }`}
            >
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {v.label}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {v.desc}
              </p>
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              কথোপকথনের ভাষা
            </label>
            <select
              value={settings.language}
              onChange={(e) =>
                onUpdateSettings({
                  language: e.target.value as "bn-BD" | "en-US",
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
            >
              <option value="bn-BD">বাংলা (বাংলাদেশ / ভারত)</option>
              <option value="en-US">English (US)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              ভয়েস শনাক্তকরণ ইঞ্জিন
            </label>
            <select
              value={settings.listenEngine}
              onChange={(e) =>
                onUpdateSettings({
                  listenEngine: e.target.value as "browser" | "gemini",
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
            >
              <option value="browser">ব্রাউজার Speech API (তাৎক্ষণিক)</option>
              <option value="gemini">Gemini Audio Transcribe (উচ্চ নির্ভুলতা)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              উত্তর শোনানোর গতি
            </label>
            <select
              value={settings.ttsMode || "stream"}
              onChange={(e) =>
                onUpdateSettings({
                  ttsMode: e.target.value as "stream" | "browser",
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
            >
              <option value="stream">Gemini স্ট্রিমিং কণ্ঠ (প্রাকৃতিক + দ্রুত)</option>
              <option value="browser">ব্রাউজার কণ্ঠ (সর্বোচ্চ গতি)</option>
            </select>
          </div>
        </div>

        {/* Speed & Volume Sliders */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 dark:border-white/[0.08] sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>বলার গতি (আস্তে/জোরে)</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {(settings.speechRate ?? 1.05).toFixed(2)}x
              </span>
            </span>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.05}
              value={settings.speechRate ?? 1.05}
              onChange={(e) =>
                onUpdateSettings({ speechRate: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
            <span className="mt-0.5 flex justify-between text-[11px] text-slate-400">
              <span>আস্তে</span>
              <span>স্বাভাবিক</span>
              <span>দ্রুত</span>
            </span>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>ভয়েস আওয়াজ (ভলিউম)</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {Math.round((settings.voiceVolume ?? 1) * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.05}
              value={settings.voiceVolume ?? 1}
              onChange={(e) =>
                onUpdateSettings({ voiceVolume: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
            <span className="mt-0.5 flex justify-between text-[11px] text-slate-400">
              <span>আস্তে</span>
              <span>মাঝারি</span>
              <span>জোরে</span>
            </span>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>পুরো কথা শোনার বিরতি</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {((settings.listenPauseMs ?? 1100) / 1000).toFixed(1)}s
              </span>
            </span>
            <input
              type="range"
              min={600}
              max={2500}
              step={100}
              value={settings.listenPauseMs ?? 1100}
              onChange={(e) =>
                onUpdateSettings({ listenPauseMs: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
            <span className="mt-0.5 flex justify-between text-[11px] text-slate-400">
              <span>দ্রুত উত্তর</span>
              <span>পূর্ণ বাক্য</span>
            </span>
          </label>
        </div>

        <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 dark:border-white/[0.08]">
          {[
            {
              key: "autoSpeak" as const,
              title: "স্বয়ংক্রিয়ভাবে উত্তর পড়ে শোনানো",
              desc: "প্রতিটি উত্তরের পর কণ্ঠ নিজে থেকেই কথা বলে শোনাবে।",
            },
            {
              key: "handsFreeMode" as const,
              title: "টানা কথোপকথন (Hands-free)",
              desc: "কণ্ঠের উত্তর শেষ হলেই আবার স্বয়ংক্রিয়ভাবে আপনার কথা শুনবে।",
            },
          ].map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() =>
                onUpdateSettings({ [row.key]: !settings[row.key] })
              }
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 text-left dark:border-white/[0.08]"
            >
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {row.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {row.desc}
                </p>
              </div>
              <span
                className={`font-mono text-xs font-medium ${
                  settings[row.key]
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400"
                }`}
              >
                {settings[row.key] ? "চালু" : "বন্ধ"}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Theme & Storage */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            থিম ও ডেটা
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ডার্ক/লাইট মোড পরিবর্তন অথবা স্থানীয় ডেটা পরিষ্কার করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                theme: settings.theme === "dark" ? "light" : "dark",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
          >
            {settings.theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            {settings.theme === "dark" ? "লাইট মোড" : "ডার্ক মোড"}
          </button>

          <button
            type="button"
            onClick={onClearAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <Trash2 size={14} />
            কথোপকথন ও লগ মুছুন
          </button>
        </div>
      </section>

      {/* Install as Mobile / Desktop App */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            ফোন বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            কণ্ঠ এখন সম্পূর্ণ PWA অ্যাপ — অফলাইনেও খুলবে এবং হোম স্ক্রিন থেকে সরাসরি চালু হবে।
          </p>
        </div>
        <PWAInstallButton variant="card" />
      </section>
    </div>
  );
}
