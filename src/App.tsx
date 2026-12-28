import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Calendar,
  CheckSquare,
  Clock,
  CloudSun,
  LayoutGrid,
  Mic,
  MicOff,
  Send,
  Settings,
  ShieldCheck,
  StickyNote,
  Users,
} from "lucide-react";
import type {
  AppDefinition,
  AssistantAction,
  AssistantSettings,
  AuditLogEntry,
  BuiltInViewId,
  CalcHistoryItem,
  CalendarEvent,
  ChatMessage,
  ContactItem,
  CustomAppInput,
  DraftComposeState,
  HardwarePermissionName,
  HardwarePermissionState,
  NoteItem,
  PendingActionCard,
  PermissionPolicy,
  TaskItem,
  TimerPresetRequest,
} from "./types/assistant";
import { CORE_APPS, findAppById, mergeCustomApps } from "./lib/appsRegistry";
import { buildDeepLink } from "./lib/deepLinks";
import {
  buildDefaultPolicies,
  createAuditEntry,
  queryHardwarePermissions,
  requestHardwarePermission,
} from "./lib/permissions";
import { AssistantView, type VoicePhase } from "./components/AssistantView";
import { PermissionsView } from "./components/PermissionsView";
import { AppsLauncherView } from "./components/AppsLauncherView";
import {
  CalculatorApp,
  CalendarApp,
  ClockTimerApp,
  ComposeApp,
  ContactsDialerApp,
  NotesApp,
  SettingsApp,
  TasksApp,
  WeatherApp,
} from "./components/BuiltInApps";
import {
  OfflineIndicator,
  PWAInstallButton,
} from "./components/PWAInstallButton";

// Minimal local type declarations for Web Speech API
interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => BrowserSpeechRecognition;

const DEFAULT_SETTINGS: AssistantSettings = {
  voice: "Kore",
  autoSpeak: true,
  handsFreeMode: true,
  language: "bn-BD",
  listenEngine: "browser",
  ttsMode: "stream",
  deepLinkMode: "auto",
  theme: "dark",
  speechRate: 1.05,
  voiceVolume: 1.0,
  listenPauseMs: 1100,
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota full or unavailable
  }
}

let idSeq = 0;
function makeId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now()}_${idSeq}_${Math.random().toString(36).slice(2, 6)}`;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  return items.map((item) => {
    if (!item.id || seen.has(item.id)) {
      const unique = makeId("dup");
      seen.add(unique);
      return { ...item, id: unique };
    }
    seen.add(item.id);
    return item;
  });
}

const FEMALE_VOICE_HINT =
  /(female|woman|girl|tanishaa|nabanita|kalpana|heera|neerja|swara|shreya|lekhani|piya|mousumi|bng-female|samantha|zira|karen|aria|jenny|moira|tessa|fiona|veena|lekha)/i;
const MALE_VOICE_HINT =
  /(male|man|boy|bashkar|pradeep|madhur|rishi|david|mark|george|daniel|alex|fred|ravi)/i;

function pickPreferredVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
  voiceId: string
): { voice: SpeechSynthesisVoice | null; isExplicitGender: boolean } {
  const prefix = lang.slice(0, 2).toLowerCase();
  const matching = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix)
  );
  if (matching.length === 0) return { voice: null, isExplicitGender: false };

  const wantFemale = voiceId === "Kore" || voiceId === "Zephyr";
  if (wantFemale) {
    const female = matching.find((v) =>
      FEMALE_VOICE_HINT.test(`${v.name} ${v.voiceURI}`)
    );
    if (female) return { voice: female, isExplicitGender: true };
  } else {
    const male = matching.find(
      (v) =>
        MALE_VOICE_HINT.test(`${v.name} ${v.voiceURI}`) &&
        !FEMALE_VOICE_HINT.test(`${v.name} ${v.voiceURI}`)
    );
    if (male) return { voice: male, isExplicitGender: true };
  }
  return { voice: matching[0], isExplicitGender: false };
}

function summarizeAction(action: AssistantAction): string {
  const p = action.payload;
  switch (action.type) {
    case "open_app":
      if (p.search_query) return `অনুসন্ধান: "${String(p.search_query)}"`;
      if (p.target_value) return `লক্ষ্য: ${String(p.target_value)}`;
      return `${action.appName} অ্যাপ খোলার অনুরোধ`;
    case "create_note":
      return `নোট: "${String(p.title || "নতুন নোট")}"`;
    case "add_task":
      return `কাজ: "${String(p.title || "")}"${p.due_time ? ` (${String(p.due_time)})` : ""}`;
    case "set_timer":
      return `${Number(p.minutes || 0)} মিনিট ${Number(p.seconds || 0)} সেকেন্ডের টাইমার`;
    case "calculate":
      return `${String(p.expression || "")} = ${String(p.result || "")}`;
    case "draft_message":
      return `${String(p.recipient || "প্রাপক")}: "${String(p.message || "").slice(0, 60)}"`;
    case "add_contact":
      return `${String(p.name || "")} · ${String(p.phone || "")}`;
    case "add_calendar_event":
      return `ইভেন্ট: "${String(p.title || "")}"${p.date ? ` (${String(p.date)})` : ""}`;
    case "web_search":
      return `গুগল সার্চ: "${String(p.query || "")}"`;
    case "get_weather":
      return `${String(p.city || "Dhaka")} শহরের আবহাওয়া`;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<BuiltInViewId>("home");

  // Persistent app data
  const [settings, setSettings] = useState<AssistantSettings>(() => {
    const saved = readLS<Partial<AssistantSettings>>("kontho_settings", {});
    const merged: AssistantSettings = {
      ...DEFAULT_SETTINGS,
      ...saved,
    };
    if (!merged.listenPauseMs || merged.listenPauseMs < 600) {
      merged.listenPauseMs = DEFAULT_SETTINGS.listenPauseMs;
    }
    return merged;
  });
  const [customApps, setCustomApps] = useState<CustomAppInput[]>(() =>
    readLS("kontho_custom_apps", [])
  );
  const [policies, setPolicies] = useState<Record<string, PermissionPolicy>>(
    () => ({
      ...buildDefaultPolicies(CORE_APPS),
      ...readLS<Record<string, PermissionPolicy>>("kontho_policies", {}),
    })
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    dedupeById(readLS("kontho_audit_logs", []))
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    dedupeById(readLS("kontho_messages", []))
  );
  const [notes, setNotes] = useState<NoteItem[]>(() =>
    dedupeById(readLS("kontho_notes", []))
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    dedupeById(readLS("kontho_tasks", []))
  );
  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    dedupeById(readLS("kontho_events", []))
  );
  const [contacts, setContacts] = useState<ContactItem[]>(() =>
    dedupeById(readLS("kontho_contacts", []))
  );
  const [calcHistory, setCalcHistory] = useState<CalcHistoryItem[]>(() =>
    dedupeById(readLS("kontho_calc_history", []))
  );

  // Live transient UI states for voice-controlled apps
  const [lastCalc, setLastCalc] = useState<{
    expr: string;
    result: string;
  } | null>(null);
  const [timerPreset, setTimerPreset] = useState<TimerPresetRequest | null>(
    null
  );
  const [weatherCity, setWeatherCity] = useState("Dhaka");
  const [composeDraft, setComposeDraft] = useState<DraftComposeState>({
    platform: "whatsapp",
    recipient: "",
    subject: "",
    message: "",
  });

  // Real browser hardware permissions state
  const [hwPermissions, setHwPermissions] = useState<
    Record<HardwarePermissionName, HardwarePermissionState>
  >({
    microphone: "prompt",
    notifications: "prompt",
    geolocation: "prompt",
    clipboard: "prompt",
    camera: "prompt",
  });

  // Voice runtime state: isSessionOn stays TRUE until user explicitly turns it OFF
  const [isSessionOn, setIsSessionOn] = useState(false);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const sessionActiveRef = useRef(false);
  const voicePhaseRef = useRef<VoicePhase>("idle");
  const isDispatchingRef = useRef(false);
  const turnSeqRef = useRef(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const latestSpokenRef = useRef("");
  const restartTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speakSafetyTimerRef = useRef<number | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const assistantAbortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const serverTtsCooldownUntilRef = useRef(0);
  const settingsRef = useRef(settings);
  const messagesRef = useRef(messages);
  const policiesRef = useRef(policies);
  const customAppsRef = useRef(customApps);

  useEffect(() => {
    voicePhaseRef.current = voicePhase;
  }, [voicePhase]);

  useEffect(() => {
    settingsRef.current = settings;
    const vol = Math.min(1, Math.max(0.2, settings.voiceVolume ?? 1));
    const rate = Math.min(1.5, Math.max(0.7, settings.speechRate ?? 1.05));
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = vol;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.volume = vol;
      activeAudioRef.current.playbackRate = rate;
    }
  }, [settings]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    policiesRef.current = policies;
  }, [policies]);
  useEffect(() => {
    customAppsRef.current = customApps;
  }, [customApps]);

  const allApps = useMemo(() => mergeCustomApps(customApps), [customApps]);

  // Sync theme class on <html>
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
    writeLS("kontho_settings", settings);
  }, [settings]);

  // Persist records
  useEffect(() => writeLS("kontho_custom_apps", customApps), [customApps]);
  useEffect(() => writeLS("kontho_policies", policies), [policies]);
  useEffect(() => writeLS("kontho_audit_logs", auditLogs), [auditLogs]);
  useEffect(() => writeLS("kontho_messages", messages.slice(-60)), [messages]);
  useEffect(() => writeLS("kontho_notes", notes), [notes]);
  useEffect(() => writeLS("kontho_tasks", tasks), [tasks]);
  useEffect(() => writeLS("kontho_events", events), [events]);
  useEffect(() => writeLS("kontho_contacts", contacts), [contacts]);
  useEffect(() => writeLS("kontho_calc_history", calcHistory), [calcHistory]);

  // Initial hardware permissions check
  useEffect(() => {
    queryHardwarePermissions().then(setHwPermissions);
  }, []);

  const appendAudit = useCallback(
    (
      appId: string,
      appName: string,
      actionType: string,
      decision: AuditLogEntry["decision"],
      detail: string,
      uri?: string
    ) => {
      const entry = createAuditEntry(
        appId,
        appName,
        actionType,
        decision,
        detail,
        uri
      );
      setAuditLogs((prev) => [entry, ...prev].slice(0, 120));
    },
    []
  );

  // Unlock playback AudioContext using device native sample rate (never hardcode 24kHz on mobile!)
  const ensurePlaybackCtx = useCallback(() => {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtxCtor) return null;
      if (!playbackCtxRef.current || playbackCtxRef.current.state === "closed") {
        const nextCtx = new AudioCtxCtor();
        const gain = nextCtx.createGain();
        gain.gain.value = Math.min(
          1,
          Math.max(0.2, settingsRef.current.voiceVolume ?? 1)
        );
        gain.connect(nextCtx.destination);
        playbackCtxRef.current = nextCtx;
        gainNodeRef.current = gain;
      } else if (!gainNodeRef.current) {
        const gain = playbackCtxRef.current.createGain();
        gain.gain.value = Math.min(
          1,
          Math.max(0.2, settingsRef.current.voiceVolume ?? 1)
        );
        gain.connect(playbackCtxRef.current.destination);
        gainNodeRef.current = gain;
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === "suspended" || (ctx.state as string) === "interrupted") {
        ctx.resume().catch(() => {});
      }
      // Play 1-sample silent buffer once to genuinely wake iOS Safari / Android WebView audio session
      if (!audioUnlockedRef.current && ctx.state !== "closed") {
        try {
          const silent = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
          audioUnlockedRef.current = true;
        } catch {
          // ignore unlock error
        }
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  // Unlock mobile audio automatically on the user's first tap anywhere on screen
  useEffect(() => {
    const preloadVoices = () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // ignore
        }
      }
    };
    preloadVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = preloadVoices;
    }
    const onFirstGesture = () => {
      ensurePlaybackCtx();
      preloadVoices();
    };
    document.addEventListener("touchstart", onFirstGesture, { passive: true });
    document.addEventListener("pointerdown", onFirstGesture, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onFirstGesture);
      document.removeEventListener("pointerdown", onFirstGesture);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, [ensurePlaybackCtx]);

  // Stop microphone meter & streams cleanly
  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speakSafetyTimerRef.current !== null) {
      window.clearTimeout(speakSafetyTimerRef.current);
      speakSafetyTimerRef.current = null;
    }
    if (assistantAbortRef.current) {
      assistantAbortRef.current.abort();
      assistantAbortRef.current = null;
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    for (const node of scheduledSourcesRef.current) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    scheduledSourcesRef.current = [];
    if (activeAudioRef.current) {
      activeAudioRef.current.onended = null;
      activeAudioRef.current.onerror = null;
      activeAudioRef.current.pause();
      if (activeAudioRef.current.src.startsWith("blob:")) {
        URL.revokeObjectURL(activeAudioRef.current.src);
      }
      activeAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoicePhase((p) => (p === "speaking" ? "idle" : p));
  }, []);

  const stopAllListening = useCallback(() => {
    clearTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    latestSpokenRef.current = "";
    stopAudioMeter();
    setInterimTranscript("");
  }, [clearTimers, stopAudioMeter]);

  // Execute a built-in action immediately in local state
  const executeBuiltInAction = useCallback(
    (action: AssistantAction, navigate = false) => {
      const p = action.payload;
      switch (action.type) {
        case "create_note": {
          const item: NoteItem = {
            id: makeId("note"),
            title: String(p.title || "নতুন নোট"),
            content: String(p.content || ""),
            updatedAt: new Date().toISOString(),
          };
          setNotes((prev) => [item, ...prev]);
          if (navigate) setActiveView("notes");
          break;
        }
        case "add_task": {
          const item: TaskItem = {
            id: makeId("task"),
            title: String(p.title || ""),
            dueTime: p.due_time ? String(p.due_time) : undefined,
            completed: false,
            createdAt: new Date().toISOString(),
          };
          setTasks((prev) => [item, ...prev]);
          if (navigate) setActiveView("tasks");
          break;
        }
        case "set_timer": {
          setTimerPreset({
            minutes: Number(p.minutes || 0),
            seconds: Number(p.seconds || 0),
            label: String(p.label || "ভয়েস টাইমার"),
            triggerId: Date.now(),
          });
          if (navigate) setActiveView("clock");
          break;
        }
        case "calculate": {
          const expr = String(p.expression || "");
          const res = String(p.result || "");
          setLastCalc({ expr, result: res });
          setCalcHistory((prev) => [
            {
              id: makeId("calc"),
              expression: expr,
              result: res,
              timestamp: new Date().toISOString(),
            },
            ...prev.slice(0, 29),
          ]);
          if (navigate) setActiveView("calculator");
          break;
        }
        case "add_contact": {
          const c: ContactItem = {
            id: makeId("ct"),
            name: String(p.name || ""),
            phone: String(p.phone || ""),
          };
          setContacts((prev) => [c, ...prev]);
          if (navigate) setActiveView("contacts");
          break;
        }
        case "add_calendar_event": {
          const ev: CalendarEvent = {
            id: makeId("ev"),
            title: String(p.title || ""),
            date: p.date
              ? String(p.date)
              : new Date().toISOString().slice(0, 10),
            time: p.time ? String(p.time) : undefined,
            notes: p.notes ? String(p.notes) : undefined,
          };
          setEvents((prev) => [ev, ...prev]);
          if (navigate) setActiveView("calendar");
          break;
        }
        case "draft_message": {
          const plat =
            p.platform === "sms"
              ? "sms"
              : p.platform === "gmail"
              ? "gmail"
              : "whatsapp";
          setComposeDraft({
            platform: plat,
            recipient: String(p.recipient || ""),
            subject: String(p.subject || ""),
            message: String(p.message || ""),
          });
          if (navigate) setActiveView("compose");
          break;
        }
        case "get_weather": {
          setWeatherCity(String(p.city || "Dhaka"));
          if (navigate) setActiveView("weather");
          break;
        }
        case "open_app": {
          const id = action.appId.toLowerCase();
          const builtIns: BuiltInViewId[] = [
            "home",
            "apps",
            "permissions",
            "notes",
            "tasks",
            "calendar",
            "calculator",
            "clock",
            "weather",
            "contacts",
            "compose",
            "settings",
          ];
          if (builtIns.includes(id as BuiltInViewId) && navigate) {
            setActiveView(id as BuiltInViewId);
          } else if (id === "camera" && navigate) {
            setActiveView("permissions");
          }
          break;
        }
      }
    },
    []
  );

  // Forward ref to allow TTS onEnded / watchdog to re-trigger always-on listening
  const startListeningRef = useRef<() => void>(() => {});

  const scheduleResumeListening = useCallback((delayMs = 70) => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
    }
    if (!sessionActiveRef.current) {
      setVoicePhase("idle");
      return;
    }
    setVoicePhase("idle");
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      if (sessionActiveRef.current && voicePhaseRef.current === "idle") {
        startListeningRef.current();
      }
    }, delayMs);
  }, []);

  const hasMatchingBrowserVoice = useCallback((lang: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return false;
    }
    const voices = window.speechSynthesis.getVoices();
    const prefix = lang.slice(0, 2).toLowerCase();
    return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
  }, []);

  const speakWithBrowser = useCallback(
    (cleaned: string, onDone: () => void, allowMissingVoice = false) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const voices = window.speechSynthesis.getVoices();
        const lang = settingsRef.current.language;
        const langPrefix = lang.slice(0, 2).toLowerCase();
        const wantFemale =
          settingsRef.current.voice === "Kore" ||
          settingsRef.current.voice === "Zephyr";
        const { voice: match, isExplicitGender } = pickPreferredVoice(
          voices,
          lang,
          settingsRef.current.voice
        );
        if (!match && langPrefix === "bn" && !allowMissingVoice) {
          // Device has no local Bengali TTS voice -> let caller use Gemini server audio!
          return false;
        }
        const rate = Math.min(1.5, Math.max(0.7, settingsRef.current.speechRate ?? 1.05));
        const vol = Math.min(1, Math.max(0.2, settingsRef.current.voiceVolume ?? 1));
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = lang;
        utter.rate = rate;
        utter.pitch = wantFemale
          ? isExplicitGender
            ? 1.06
            : 1.15
          : isExplicitGender
          ? 0.94
          : 0.84;
        utter.volume = vol;
        if (match) utter.voice = match;
        utter.onend = onDone;
        utter.onerror = onDone;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
        return true;
      }
      return false;
    },
    []
  );

  // Reliable HTML5 <audio playsInline> WAV playback fallback for phones & WebViews
  const playWavFallback = useCallback(
    async (
      cleaned: string,
      signal: AbortSignal,
      onDone: () => void
    ): Promise<boolean> => {
      try {
        if (Date.now() < serverTtsCooldownUntilRef.current) return false;
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: cleaned,
            voice: settingsRef.current.voice,
            language: settingsRef.current.language,
          }),
          signal,
        });
        if (res.status === 429) {
          serverTtsCooldownUntilRef.current = Date.now() + 2 * 60 * 1000;
          return false;
        }
        if (!res.ok) return false;
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (!data.audioBase64 || signal.aborted) return false;

        const bin = atob(data.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);

        const audio = new Audio(url);
        audio.volume = Math.min(1, Math.max(0.2, settingsRef.current.voiceVolume ?? 1));
        audio.playbackRate = Math.min(1.5, Math.max(0.7, settingsRef.current.speechRate ?? 1.05));
        (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
        audio.setAttribute("playsinline", "true");
        activeAudioRef.current = audio;

        const cleanup = () => {
          URL.revokeObjectURL(url);
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          onDone();
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        await audio.play();
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  // Instant streaming raw PCM TTS with mobile WAV <audio> fallback
  const speakText = useCallback(
    async (text: string, autoContinue = false) => {
      const cleaned = text.trim();
      if (!cleaned) {
        if (autoContinue && sessionActiveRef.current) scheduleResumeListening(180);
        return;
      }

      stopSpeaking();
      setVoicePhase("speaking");

      let finished = false;
      const finishSpeech = () => {
        if (finished) return;
        finished = true;
        if (speakSafetyTimerRef.current !== null) {
          window.clearTimeout(speakSafetyTimerRef.current);
          speakSafetyTimerRef.current = null;
        }
        activeAudioRef.current = null;
        ttsAbortRef.current = null;
        if (autoContinue && sessionActiveRef.current) {
          scheduleResumeListening(60);
        } else {
          setVoicePhase("idle");
        }
      };

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      // Instant browser voice only if user chose it AND device actually supports Bengali voice
      if (
        settingsRef.current.ttsMode === "browser" &&
        speakWithBrowser(cleaned, finishSpeech, false)
      ) {
        return;
      }

      try {
        const ctx = ensurePlaybackCtx();
        if (ctx && ctx.state !== "running") {
          await ctx.resume().catch(() => {});
        }
        // If Web Audio stays locked on a phone, play HTML5 WAV directly through main speaker
        if (!ctx || ctx.state !== "running") {
          const played = await playWavFallback(cleaned, controller.signal, finishSpeech);
          if (!played && !controller.signal.aborted) {
            if (!speakWithBrowser(cleaned, finishSpeech, true)) finishSpeech();
          }
          return;
        }

        if (Date.now() < serverTtsCooldownUntilRef.current) {
          if (!speakWithBrowser(cleaned, finishSpeech, true)) finishSpeech();
          return;
        }

        const res = await fetch("/api/tts-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: cleaned,
            voice: settingsRef.current.voice,
            language: settingsRef.current.language,
          }),
          signal: controller.signal,
        });

        if (res.status === 429) {
          serverTtsCooldownUntilRef.current = Date.now() + 2 * 60 * 1000;
          if (!speakWithBrowser(cleaned, finishSpeech, true)) finishSpeech();
          return;
        }

        if (!res.ok || !res.body) {
          throw new Error("Streaming TTS unavailable");
        }

        const reader = res.body.getReader();
        const sampleRate = 24000;
        let nextTime = Math.max(ctx.currentTime + 0.01, ctx.currentTime);
        let remainder: Uint8Array | null = null;
        let scheduledCount = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (controller.signal.aborted) return;
          if (done) break;
          if (!value || value.byteLength === 0) continue;

          let combined: Uint8Array;
          if (remainder && remainder.byteLength > 0) {
            combined = new Uint8Array(remainder.byteLength + value.byteLength);
            combined.set(remainder, 0);
            combined.set(value, remainder.byteLength);
            remainder = null;
          } else {
            combined = value;
          }

          const evenLength = combined.byteLength - (combined.byteLength % 2);
          if (evenLength < combined.byteLength) {
            remainder = combined.slice(evenLength);
          }
          if (evenLength === 0) continue;

          const pcmView = new DataView(
            combined.buffer,
            combined.byteOffset,
            evenLength
          );
          const sampleCount = evenLength / 2;
          const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
          const channel = buffer.getChannelData(0);
          for (let i = 0; i < sampleCount; i++) {
            channel[i] = pcmView.getInt16(i * 2, true) / 32768;
          }

          const rate = Math.min(1.5, Math.max(0.7, settingsRef.current.speechRate ?? 1.05));
          const node = ctx.createBufferSource();
          node.buffer = buffer;
          node.playbackRate.value = rate;
          node.connect(gainNodeRef.current ?? ctx.destination);
          const startAt = Math.max(nextTime, ctx.currentTime + 0.01);
          node.start(startAt);
          nextTime = startAt + buffer.duration / rate;
          scheduledSourcesRef.current.push(node);
          scheduledCount++;
        }

        if (scheduledCount === 0) {
          throw new Error("Empty PCM stream");
        }

        const remainingMs = Math.max(250, (nextTime - ctx.currentTime) * 1000 + 500);
        speakSafetyTimerRef.current = window.setTimeout(() => {
          if (!controller.signal.aborted) finishSpeech();
        }, remainingMs);

        const lastNode =
          scheduledSourcesRef.current[scheduledSourcesRef.current.length - 1];
        if (lastNode) {
          lastNode.onended = () => {
            if (!controller.signal.aborted) {
              scheduledSourcesRef.current = [];
              finishSpeech();
            }
          };
        } else {
          finishSpeech();
        }
      } catch {
        if (controller.signal.aborted) return;
        const wavOk = await playWavFallback(cleaned, controller.signal, finishSpeech);
        if (!wavOk && !controller.signal.aborted) {
          if (!speakWithBrowser(cleaned, finishSpeech, true)) {
            setVoiceError("ফোনে অডিও চালানো যায়নি। দয়া করে সাউন্ড ও ভলিউম চালু আছে কিনা দেখুন।");
            finishSpeech();
          }
        }
      }
    },
    [
      ensurePlaybackCtx,
      playWavFallback,
      scheduleResumeListening,
      speakWithBrowser,
      stopSpeaking,
    ]
  );

  // Send user command (voice or text) via ultra-low-latency SSE stream + pipelined PCM audio
  const sendCommand = useCallback(
    async (rawText: string, fromVoice = false) => {
      const text = rawText.trim();
      if (!text) return;

      stopAllListening();
      stopSpeaking();
      const myTurnId = ++turnSeqRef.current;
      isDispatchingRef.current = true;
      setVoiceError(null);
      setVoicePhase("thinking");

      const nowStr = new Date().toLocaleTimeString("bn-BD", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const userMsg: ChatMessage = {
        id: makeId("u"),
        role: "user",
        text,
        timestamp: nowStr,
      };

      const historyPayload = messagesRef.current.slice(-4).map((m) => ({
        role: m.role,
        text: m.text.slice(0, 220),
      }));

      setMessages((prev) => [...prev, userMsg]);

      const shouldSpeak = Boolean(settingsRef.current.autoSpeak || fromVoice);
      const canUseBrowserBn =
        settingsRef.current.ttsMode === "browser" &&
        hasMatchingBrowserVoice(settingsRef.current.language);
      const useServerAudio =
        shouldSpeak &&
        !canUseBrowserBn &&
        Date.now() >= serverTtsCooldownUntilRef.current;
      const controller = new AbortController();
      assistantAbortRef.current = controller;

      const assistantId = makeId("a");
      let assistantInserted = false;
      let streamedText = "";
      let streamAudioCount = 0;
      let streamEnded = false;
      let speechFinished = false;
      let browserClauseBuf = "";
      let browserQueue = 0;
      let metaReply = "";
      let metaSpeechText = "";
      let metaSources: Array<{ url: string; title?: string }> = [];
      let actionCards: PendingActionCard[] = [];

      const finalizeTurn = () => {
        if (speechFinished || controller.signal.aborted) return;
        speechFinished = true;
        assistantAbortRef.current = null;
        scheduledSourcesRef.current = [];
        if (sessionActiveRef.current) {
          scheduleResumeListening(60);
        } else {
          setVoicePhase("idle");
        }
      };

      const speakBrowserClause = (clause: string) => {
        const clean = clause.trim();
        if (!clean || controller.signal.aborted) return;
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          return;
        }
        browserQueue++;
        setVoicePhase("speaking");
        const lang = settingsRef.current.language;
        const wantFemale =
          settingsRef.current.voice === "Kore" ||
          settingsRef.current.voice === "Zephyr";
        const { voice: match, isExplicitGender } = pickPreferredVoice(
          window.speechSynthesis.getVoices(),
          lang,
          settingsRef.current.voice
        );
        const rate = Math.min(1.5, Math.max(0.7, settingsRef.current.speechRate ?? 1.05));
        const vol = Math.min(1, Math.max(0.2, settingsRef.current.voiceVolume ?? 1));
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = lang;
        utter.rate = rate;
        utter.pitch = wantFemale
          ? isExplicitGender
            ? 1.06
            : 1.15
          : isExplicitGender
          ? 0.94
          : 0.84;
        utter.volume = vol;
        if (match) utter.voice = match;
        const onClauseDone = () => {
          browserQueue = Math.max(0, browserQueue - 1);
          if (streamEnded && browserQueue === 0) {
            finalizeTurn();
          }
        };
        utter.onend = onClauseDone;
        utter.onerror = onClauseDone;
        window.speechSynthesis.speak(utter);
      };

      const upsertAssistantMsg = (extra?: Partial<ChatMessage>) => {
        const ts = new Date().toLocaleTimeString("bn-BD", {
          hour: "2-digit",
          minute: "2-digit",
        });
        const nextText = extra?.text ?? streamedText;
        if (!assistantInserted) {
          assistantInserted = true;
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              text: nextText,
              speechText: extra?.speechText ?? nextText,
              timestamp: ts,
              actions: actionCards.length > 0 ? actionCards : undefined,
              sources: metaSources.length > 0 ? metaSources : undefined,
              ...extra,
            },
          ]);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: nextText,
                    speechText: extra?.speechText ?? m.speechText ?? nextText,
                    actions: actionCards.length > 0 ? actionCards : m.actions,
                    sources: metaSources.length > 0 ? metaSources : m.sources,
                    ...extra,
                  }
                : m
            )
          );
        }
      };

      const buildCardsFromActions = (rawActions: AssistantAction[]) => {
        const currentAllApps = mergeCustomApps(customAppsRef.current);
        return rawActions.map((act, idx) => {
          const appDef: AppDefinition | undefined = findAppById(
            act.appId,
            currentAllApps
          );
          const isBuiltIn = Boolean(
            appDef?.isBuiltIn ||
              act.type === "create_note" ||
              act.type === "add_task" ||
              act.type === "set_timer" ||
              act.type === "calculate" ||
              act.type === "add_contact" ||
              act.type === "add_calendar_event" ||
              act.type === "get_weather"
          );
          const isExternalDeepLink =
            !isBuiltIn ||
            act.type === "draft_message" ||
            act.type === "web_search";
          const deepLink =
            isExternalDeepLink && appDef
              ? buildDeepLink(
                  appDef,
                  {
                    query: String(
                      act.payload.search_query || act.payload.query || ""
                    ),
                    target: String(
                      act.payload.target_value || act.payload.recipient || ""
                    ),
                    subject: String(act.payload.subject || ""),
                    message: String(act.payload.message || ""),
                  },
                  settingsRef.current.deepLinkMode
                )
              : null;

          const summaryText = summarizeAction(act);
          let status: PendingActionCard["status"] = "executed";
          if (act.policy === "block") {
            status = "blocked";
            appendAudit(
              act.appId,
              act.appName,
              act.type,
              "blocked",
              summaryText,
              deepLink?.primaryUrl
            );
          } else if (act.policy === "ask") {
            status = "pending";
            if (act.type === "draft_message") {
              executeBuiltInAction(act, false);
            }
          } else {
            status = "executed";
            executeBuiltInAction(act, act.type === "open_app" && isBuiltIn);
            appendAudit(
              act.appId,
              act.appName,
              act.type,
              "auto_allowed",
              summaryText,
              deepLink?.primaryUrl
            );
          }

          return {
            id: `${makeId("card")}_${idx}`,
            action: act,
            status,
            deepLink,
            isBuiltIn:
              isBuiltIn &&
              act.type !== "draft_message" &&
              act.type !== "web_search",
            summaryText,
            createdAt: new Date().toISOString(),
          };
        });
      };

      const ctx = useServerAudio ? ensurePlaybackCtx() : null;
      const sampleRate = 24000;
      let nextPlayTime = ctx ? ctx.currentTime + 0.005 : 0;
      let pcmRemainder: Uint8Array | null = null;
      let actionsHandled = false;

      const scheduleBase64Pcm = (b64: string) => {
        if (!ctx || controller.signal.aborted) return;
        const bin = atob(b64);
        const rawBytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) rawBytes[i] = bin.charCodeAt(i);

        let combined: Uint8Array;
        if (pcmRemainder && pcmRemainder.byteLength > 0) {
          combined = new Uint8Array(pcmRemainder.byteLength + rawBytes.byteLength);
          combined.set(pcmRemainder, 0);
          combined.set(rawBytes, pcmRemainder.byteLength);
          pcmRemainder = null;
        } else {
          combined = rawBytes;
        }

        const evenLength = combined.byteLength - (combined.byteLength % 2);
        if (evenLength < combined.byteLength) {
          pcmRemainder = combined.slice(evenLength);
        }
        if (evenLength === 0) return;

        const view = new DataView(combined.buffer, combined.byteOffset, evenLength);
        const count = evenLength / 2;
        const buf = ctx.createBuffer(1, count, sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < count; i++) {
          ch[i] = view.getInt16(i * 2, true) / 32768;
        }

        const rate = Math.min(1.5, Math.max(0.7, settingsRef.current.speechRate ?? 1.05));
        const node = ctx.createBufferSource();
        node.buffer = buf;
        node.playbackRate.value = rate;
        node.connect(gainNodeRef.current ?? ctx.destination);
        const startAt = Math.max(nextPlayTime, ctx.currentTime + 0.005);
        node.start(startAt);
        nextPlayTime = startAt + buf.duration / rate;
        scheduledSourcesRef.current.push(node);
        if (streamAudioCount === 0) {
          setVoicePhase("speaking");
        }
        streamAudioCount++;
      };

      try {
        const res = await fetch("/api/assistant-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            language: settingsRef.current.language,
            localTime: new Date().toString(),
            permissionPolicies: policiesRef.current,
            customApps: customAppsRef.current,
            history: historyPayload,
            wantAudio: useServerAudio,
            voice: settingsRef.current.voice,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error("সহকারীর সাথে সংযোগ করা যায়নি।");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuf = "";

        while (true) {
          const { done, value } = await reader.read();
          if (controller.signal.aborted) return;
          if (done) break;

          sseBuf += decoder.decode(value, { stream: true });
          const frames = sseBuf.split("\n\n");
          sseBuf = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;
            let evt: Record<string, unknown>;
            try {
              evt = JSON.parse(line.slice(6)) as Record<string, unknown>;
            } catch {
              continue;
            }

            const evtType = String(evt.type || "");
            if (evtType === "text" && typeof evt.delta === "string") {
              streamedText += evt.delta;
              upsertAssistantMsg();

              if (shouldSpeak && settingsRef.current.ttsMode === "browser") {
                browserClauseBuf += evt.delta;
                const m = browserClauseBuf.match(/^([\s\S]*?[।?!\n])\s*([\s\S]*)$/);
                if (m && m[1].trim().length >= 3) {
                  browserClauseBuf = m[2];
                  speakBrowserClause(m[1]);
                }
              }
            } else if (evtType === "audio" && typeof evt.data === "string") {
              scheduleBase64Pcm(evt.data);
            } else if (evtType === "actions" && Array.isArray(evt.actions)) {
              if (!actionsHandled) {
                actionsHandled = true;
                actionCards = buildCardsFromActions(
                  evt.actions as AssistantAction[]
                );
                upsertAssistantMsg();
              }
            } else if (evtType === "meta") {
              metaReply = String(evt.reply || streamedText);
              metaSpeechText = String(evt.speechText || metaReply);
              metaSources = Array.isArray(evt.sources)
                ? (evt.sources as Array<{ url: string; title?: string }>)
                : [];
              if (!actionsHandled && Array.isArray(evt.actions) && evt.actions.length > 0) {
                actionsHandled = true;
                actionCards = buildCardsFromActions(
                  evt.actions as AssistantAction[]
                );
              }
              streamedText = metaReply;
              upsertAssistantMsg({
                text: metaReply,
                speechText: metaSpeechText,
                sources: metaSources,
              });
            } else if (evtType === "tts_unavailable") {
              streamAudioCount = -1;
            } else if (evtType === "error") {
              throw new Error(
                String(evt.error || "অনুরোধ সম্পন্ন করা যায়নি।")
              );
            }
          }
        }

        streamEnded = true;
        if (controller.signal.aborted) return;

        if (!assistantInserted && streamedText.trim()) {
          upsertAssistantMsg();
        }

        if (!shouldSpeak) {
          finalizeTurn();
        } else if (canUseBrowserBn) {
          if (browserClauseBuf.trim()) {
            speakBrowserClause(browserClauseBuf.trim());
            browserClauseBuf = "";
          }
          if (browserQueue === 0) {
            finalizeTurn();
          }
        } else if (streamAudioCount > 0 && ctx && ctx.state === "running") {
          const remainingMs = Math.max(
            300,
            (nextPlayTime - ctx.currentTime) * 1000 + 600
          );
          speakSafetyTimerRef.current = window.setTimeout(() => {
            if (!controller.signal.aborted) finalizeTurn();
          }, remainingMs);
          const lastNode =
            scheduledSourcesRef.current[scheduledSourcesRef.current.length - 1];
          if (lastNode) {
            lastNode.onended = () => {
              if (!controller.signal.aborted) {
                finalizeTurn();
              }
            };
          } else {
            finalizeTurn();
          }
        } else if (streamAudioCount === -1) {
          // Server TTS unavailable/timed out -> speak immediately via device voice (0ms lag!)
          const fallbackSpeak = metaSpeechText || metaReply || streamedText;
          if (
            fallbackSpeak.trim() &&
            speakWithBrowser(fallbackSpeak, finalizeTurn, true)
          ) {
            setVoicePhase("speaking");
            return;
          }
          finalizeTurn();
        } else {
          // Avoid double-hitting /api/tts-stream! Try compact WAV fallback only if AudioContext wasn't running, else instant device voice
          const fallbackSpeak = metaSpeechText || metaReply || streamedText;
          if (!fallbackSpeak.trim()) {
            finalizeTurn();
            return;
          }
          if (!ctx || ctx.state !== "running") {
            setVoicePhase("speaking");
            const wavOk = await playWavFallback(
              fallbackSpeak,
              controller.signal,
              finalizeTurn
            );
            if (!wavOk && !controller.signal.aborted) {
              if (!speakWithBrowser(fallbackSpeak, finalizeTurn, true)) {
                finalizeTurn();
              }
            }
          } else if (speakWithBrowser(fallbackSpeak, finalizeTurn, true)) {
            setVoicePhase("speaking");
          } else {
            finalizeTurn();
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "অনুরোধ সম্পন্ন করা যায়নি।";
        setMessages((prev) => [
          ...prev,
          {
            id: makeId("err"),
            role: "assistant",
            text: message,
            timestamp: new Date().toLocaleTimeString("bn-BD", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            error: message,
          },
        ]);
        assistantAbortRef.current = null;
        if (sessionActiveRef.current) {
          scheduleResumeListening(700);
        } else {
          setVoicePhase("idle");
        }
      } finally {
        if (turnSeqRef.current === myTurnId) {
          isDispatchingRef.current = false;
        }
      }
    },
    [
      appendAudit,
      ensurePlaybackCtx,
      executeBuiltInAction,
      hasMatchingBrowserVoice,
      playWavFallback,
      scheduleResumeListening,
      speakWithBrowser,
      stopAllListening,
      stopSpeaking,
    ]
  );

  // Start Gemini Audio Recorder fallback (works on every browser!)
  const startGeminiRecorder = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setHwPermissions((prev) => ({ ...prev, microphone: "granted" }));

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      let silenceSinceMs: number | null = null;
      let hasSpoken = false;

      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stopAudioMeter();
        if (!sessionActiveRef.current) {
          setVoicePhase("idle");
          return;
        }
        const blob = new Blob(chunks, { type: mime || "audio/webm" });
        if (chunks.length === 0 || blob.size < 900) {
          scheduleResumeListening(150);
          return;
        }
        setVoicePhase("thinking");
        try {
          const reader = new FileReader();
          const b64 = await new Promise<string>((resolve, reject) => {
            reader.onload = () => {
              const s = String(reader.result || "");
              resolve(s.includes(",") ? s.split(",")[1] : s);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: b64,
              mimeType: blob.type || "audio/webm",
              language: settingsRef.current.language,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "অডিও লেখা যায়নি।");
          const transcribed = String(data.text || "").trim();
          if (transcribed && !isDispatchingRef.current) {
            isDispatchingRef.current = true;
            await sendCommand(transcribed, true);
          } else {
            scheduleResumeListening(150);
          }
        } catch (err) {
          setVoiceError(
            err instanceof Error ? err.message : "ভয়েস অনুবাদে সমস্যা হয়েছে।"
          );
          scheduleResumeListening(800);
        }
      };

      recorder.start();
      setVoicePhase("listening");

      const tick = () => {
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length / 255;
        setAudioLevel(avg);

        if (avg > 0.08) {
          hasSpoken = true;
          silenceSinceMs = null;
        } else if (hasSpoken) {
          if (silenceSinceMs === null) {
            silenceSinceMs = performance.now();
          }
          // Real clock-based pause so 90Hz/120Hz phones never cut off mid-sentence!
          const pauseMs = Math.min(2500, Math.max(600, settingsRef.current.listenPauseMs ?? 1100));
          if (
            performance.now() - silenceSinceMs >= pauseMs &&
            recorder.state === "recording"
          ) {
            recorder.stop();
            return;
          }
        }

        if (recorder.state === "recording") {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setHwPermissions((prev) => ({ ...prev, microphone: "denied" }));
      setVoiceError(
        "মাইক্রোফোন অনুমতি দেওয়া হয়নি। অনুমতি কেন্দ্র থেকে চালু করে আবার চেষ্টা করুন।"
      );
      sessionActiveRef.current = false;
      setIsSessionOn(false);
      setVoicePhase("idle");
    }
  }, [scheduleResumeListening, sendCommand, stopAudioMeter]);

  // Continuous always-on listening with instant 650ms smart end-of-utterance detection
  const startListening = useCallback(() => {
    if (!sessionActiveRef.current) return;
    if (isDispatchingRef.current) return;

    stopSpeaking();
    stopAllListening();

    const w = window as unknown as {
      SpeechRecognition?: SpeechCtor;
      webkitSpeechRecognition?: SpeechCtor;
    };
    const SpeechAPI = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (settingsRef.current.listenEngine === "gemini" || !SpeechAPI) {
      startGeminiRecorder();
      return;
    }

    try {
      // Do NOT open a concurrent getUserMedia stream during Web Speech API mode:
      // on Android/iOS phones, holding both streams breaks speaker routing & mutes voice output!
      setAudioLevel(0.22);

      const rec = new SpeechAPI();
      rec.lang = settingsRef.current.language;
      rec.continuous = true;
      rec.interimResults = true;
      recognitionRef.current = rec;

      let finalTranscript = "";
      const commitNow = () => {
        if (isDispatchingRef.current || !sessionActiveRef.current) return;
        const spoken = latestSpokenRef.current.trim();
        if (!spoken) return;
        isDispatchingRef.current = true;
        latestSpokenRef.current = "";
        sendCommand(spoken, true);
      };

      rec.onresult = (ev) => {
        let interim = "";
        let rebuiltFinal = "";
        let lastWasFinal = false;
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) {
            rebuiltFinal += `${chunk} `;
            if (i === ev.results.length - 1) lastWasFinal = true;
          } else {
            interim += chunk;
            if (i === ev.results.length - 1) lastWasFinal = false;
          }
        }
        finalTranscript = rebuiltFinal.trim();
        const combined = `${finalTranscript} ${interim}`.trim();
        latestSpokenRef.current = combined;
        setInterimTranscript(combined);

        // Full-sentence smart pause: never cut off after the first word!
        // Chrome/Android often marks short mid-sentence phrases isFinal during a breath,
        // so wait patiently for the full user pause (and a tiny extra grace for 1-2 words).
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
        }
        if (combined.length > 0) {
          const pauseMs = Math.min(2500, Math.max(600, settingsRef.current.listenPauseMs ?? 1100));
          const wordCount = combined.split(/\s+/).filter(Boolean).length;
          const shortGrace = wordCount <= 2 ? 180 : 0;
          const waitMs =
            lastWasFinal && !interim
              ? Math.max(650, Math.round(pauseMs * 0.8)) + shortGrace
              : pauseMs + shortGrace;
          silenceTimerRef.current = window.setTimeout(() => {
            silenceTimerRef.current = null;
            commitNow();
          }, waitMs);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setHwPermissions((prev) => ({ ...prev, microphone: "denied" }));
          setVoiceError(
            "মাইক্রোফোন অনুমতি দেওয়া হয়নি। অনুমতি কেন্দ্র থেকে চালু করুন।"
          );
          sessionActiveRef.current = false;
          setIsSessionOn(false);
          stopAllListening();
          setVoicePhase("idle");
        } else if (ev.error === "no-speech" || ev.error === "aborted") {
          // Never turn off! Watchdog/onend will immediately keep listening.
          return;
        } else {
          // Transient network/capture issue -> fall back to Gemini recorder briefly without turning off session
          stopAllListening();
          if (sessionActiveRef.current) {
            startGeminiRecorder();
          }
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        const pending = latestSpokenRef.current.trim();
        stopAudioMeter();

        if (pending && sessionActiveRef.current && !isDispatchingRef.current) {
          isDispatchingRef.current = true;
          latestSpokenRef.current = "";
          setInterimTranscript("");
          sendCommand(pending, true);
        } else if (sessionActiveRef.current && !isDispatchingRef.current) {
          // ALWAYS auto-restart while session is ON — never drops off!
          scheduleResumeListening(60);
        } else if (!sessionActiveRef.current) {
          setVoicePhase("idle");
        }
      };

      setVoicePhase("listening");
      rec.start();
    } catch {
      if (sessionActiveRef.current) {
        startGeminiRecorder();
      }
    }
  }, [
    scheduleResumeListening,
    sendCommand,
    startGeminiRecorder,
    stopAllListening,
    stopAudioMeter,
    stopSpeaking,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Cleanup mic, timers, and AudioContext cleanly on unmount
  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      stopSpeaking();
      stopAllListening();
      if (playbackCtxRef.current) {
        playbackCtxRef.current.close().catch(() => {});
        playbackCtxRef.current = null;
      }
      gainNodeRef.current = null;
    };
  }, [stopAllListening, stopSpeaking]);

  // Resilient Always-On Watchdog: guarantees voice NEVER stops until user turns it OFF
  useEffect(() => {
    if (!isSessionOn) return;
    const watchdog = window.setInterval(() => {
      if (!sessionActiveRef.current) return;
      if (isDispatchingRef.current) return;
      if (
        voicePhaseRef.current === "idle" &&
        !recognitionRef.current &&
        !mediaRecorderRef.current &&
        restartTimerRef.current === null
      ) {
        startListeningRef.current();
      }
    }, 900);
    return () => window.clearInterval(watchdog);
  }, [isSessionOn]);

  // Master ON / OFF toggle (stays ON permanently until explicitly turned OFF)
  const handleToggleSession = useCallback(() => {
    if (sessionActiveRef.current) {
      sessionActiveRef.current = false;
      setIsSessionOn(false);
      isDispatchingRef.current = false;
      stopSpeaking();
      stopAllListening();
      setVoicePhase("idle");
    } else {
      ensurePlaybackCtx();
      setVoiceError(null);
      sessionActiveRef.current = true;
      setIsSessionOn(true);
      isDispatchingRef.current = false;
      startListening();
    }
  }, [ensurePlaybackCtx, startListening, stopAllListening, stopSpeaking]);

  // Orb tap: turns ON if off; interrupts speech (barge-in) or submits current phrase if ON (NEVER turns session off!)
  const handleOrbTap = useCallback(() => {
    if (!sessionActiveRef.current) {
      handleToggleSession();
      return;
    }
    if (voicePhaseRef.current === "speaking") {
      // Instant barge-in while keeping session ON
      stopSpeaking();
      scheduleResumeListening(100);
    } else if (voicePhaseRef.current === "listening") {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state === "recording"
      ) {
        mediaRecorderRef.current.stop();
      } else if (latestSpokenRef.current.trim() && !isDispatchingRef.current) {
        const spoken = latestSpokenRef.current.trim();
        isDispatchingRef.current = true;
        latestSpokenRef.current = "";
        sendCommand(spoken, true);
      }
    } else if (voicePhaseRef.current === "idle") {
      startListening();
    }
  }, [
    handleToggleSession,
    scheduleResumeListening,
    sendCommand,
    startListening,
    stopSpeaking,
  ]);

  // Permission card handlers
  const handleApproveAction = (
    messageId: string,
    cardId: string,
    alwaysAllow: boolean
  ) => {
    let targetCard: PendingActionCard | null = null;

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.actions) return m;
        return {
          ...m,
          actions: m.actions.map((c) => {
            if (c.id !== cardId) return c;
            targetCard = c;
            return { ...c, status: "approved" };
          }),
        };
      })
    );

    if (targetCard) {
      const card = targetCard as PendingActionCard;
      if (alwaysAllow) {
        setPolicies((prev) => ({ ...prev, [card.action.appId]: "allow" }));
      }
      if (card.isBuiltIn) {
        executeBuiltInAction(card.action, true);
      }
      appendAudit(
        card.action.appId,
        card.action.appName,
        card.action.type,
        alwaysAllow ? "approved_always" : "approved_once",
        card.summaryText,
        card.deepLink?.primaryUrl
      );
    }
  };

  const handleDenyAction = (messageId: string, cardId: string) => {
    let targetCard: PendingActionCard | null = null;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.actions) return m;
        return {
          ...m,
          actions: m.actions.map((c) => {
            if (c.id !== cardId) return c;
            targetCard = c;
            return { ...c, status: "denied" };
          }),
        };
      })
    );
    if (targetCard) {
      const card = targetCard as PendingActionCard;
      appendAudit(
        card.action.appId,
        card.action.appName,
        card.action.type,
        "denied",
        card.summaryText
      );
    }
  };

  const handleMarkLaunched = (card: PendingActionCard, url: string) => {
    appendAudit(
      card.action.appId,
      card.action.appName,
      card.action.type,
      "launched",
      card.summaryText,
      url
    );
  };

  const handleLogAppLaunch = (app: AppDefinition, uri: string) => {
    appendAudit(app.id, app.bnName, "manual_launch", "launched", app.name, uri);
  };

  const handleRequestHardware = async (name: HardwarePermissionName) => {
    const next = await requestHardwarePermission(name);
    setHwPermissions((prev) => ({ ...prev, [name]: next }));
  };

  const handleAddCustomApp = (app: CustomAppInput) => {
    setCustomApps((prev) => [...prev, app]);
    setPolicies((prev) => ({ ...prev, [app.id]: app.policy }));
    appendAudit(
      app.id,
      app.bnName || app.name,
      "add_custom_app",
      "auto_allowed",
      app.webUrl
    );
  };

  const handleDeleteCustomApp = (appId: string) => {
    setCustomApps((prev) => prev.filter((a) => a.id !== appId));
  };

  const handleResetPolicies = () => {
    setPolicies(buildDefaultPolicies(allApps));
  };

  const sidebarItems: Array<{
    id: BuiltInViewId;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "home", label: "সহকারী", icon: <Mic size={16} /> },
    { id: "apps", label: "সকল অ্যাপ", icon: <LayoutGrid size={16} /> },
    { id: "permissions", label: "অনুমতি ও লিংক", icon: <ShieldCheck size={16} /> },
    { id: "notes", label: "নোটস", icon: <StickyNote size={16} /> },
    { id: "tasks", label: "কাজ", icon: <CheckSquare size={16} /> },
    { id: "calendar", label: "ক্যালেন্ডার", icon: <Calendar size={16} /> },
    { id: "calculator", label: "ক্যালকুলেটর", icon: <Calculator size={16} /> },
    { id: "clock", label: "ঘড়ি ও টাইমার", icon: <Clock size={16} /> },
    { id: "weather", label: "আবহাওয়া", icon: <CloudSun size={16} /> },
    { id: "contacts", label: "কন্টাক্ট", icon: <Users size={16} /> },
    { id: "compose", label: "কম্পোজার", icon: <Send size={16} /> },
    { id: "settings", label: "সেটিংস", icon: <Settings size={16} /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-slate-900 dark:bg-[#0C0F14] dark:text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-200 bg-white/90 px-5 py-3.5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0C0F14]/90 md:px-7">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveView("home")}
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          কণ্ঠ
        </button>

        {/* Zone 2: 4 Concise Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {(
            [
              { id: "home", label: "হোম" },
              { id: "apps", label: "অ্যাপস" },
              { id: "permissions", label: "অনুমতি" },
              { id: "settings", label: "সেটিংস" },
            ] as Array<{ id: BuiltInViewId; label: string }>
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`border-b-2 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === nav.id
                  ? "border-blue-600 text-slate-900 dark:text-slate-50"
                  : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <button
          type="button"
          onClick={handleToggleSession}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 ${
            isSessionOn
              ? "bg-rose-600 hover:bg-rose-700"
              : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {isSessionOn ? (
            <>
              <MicOff size={14} />
              ভয়েস বন্ধ
            </>
          ) : (
            <>
              <Mic size={14} />
              ভয়েস চালু
            </>
          )}
        </button>
      </header>

      {/* Main Workspace with Clean Desktop Sidebar Rail */}
      <div className="flex flex-1">
        <aside className="hidden lg:flex w-[220px] shrink-0 flex-col gap-1 border-r border-slate-200 bg-white/60 p-3 dark:border-white/[0.07] dark:bg-[#0C0F14]">
          {sidebarItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="mt-auto border-t border-slate-200 pt-2 dark:border-white/[0.07]">
            <PWAInstallButton variant="sidebar" />
          </div>
        </aside>

        {/* Active View Viewport */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-20 md:px-6 lg:pb-6">
          {activeView === "home" && (
            <AssistantView
              messages={messages}
              isSessionOn={isSessionOn}
              voicePhase={voicePhase}
              interimTranscript={interimTranscript}
              audioLevel={audioLevel}
              settings={settings}
              voiceError={voiceError}
              onDismissError={() => setVoiceError(null)}
              onToggleSession={handleToggleSession}
              onOrbTap={handleOrbTap}
              onSendText={(t) => {
                ensurePlaybackCtx();
                sendCommand(t, false);
              }}
              onSpeakMessage={(t) => {
                ensurePlaybackCtx();
                speakText(t, false);
              }}
              onStopSpeaking={stopSpeaking}
              onApproveAction={handleApproveAction}
              onDenyAction={handleDenyAction}
              onMarkLaunched={handleMarkLaunched}
              onOpenBuiltIn={setActiveView}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onPreviewVoice={(voiceId) => {
                ensurePlaybackCtx();
                setSettings((prev) => ({ ...prev, voice: voiceId }));
                const isFemale = voiceId === "Kore" || voiceId === "Zephyr";
                const sampleText =
                  settings.language === "en-US"
                    ? isFemale
                      ? "Hi, I am speaking in a female voice now."
                      : "Hi, I am speaking in a male voice now."
                    : isFemale
                    ? "হ্যালো, আমি এখন মেয়ের কণ্ঠে কথা বলছি।"
                    : "হ্যালো, আমি এখন ছেলের কণ্ঠে কথা বলছি।";
                // Update ref immediately so speakText uses the newly tapped voice
                settingsRef.current = { ...settingsRef.current, voice: voiceId };
                speakText(sampleText, false);
              }}
            />
          )}

          {activeView === "apps" && (
            <AppsLauncherView
              allApps={allApps}
              policies={policies}
              deepLinkMode={settings.deepLinkMode}
              onOpenBuiltIn={setActiveView}
              onLogLaunch={handleLogAppLaunch}
              onAddCustomApp={handleAddCustomApp}
              onDeleteCustomApp={handleDeleteCustomApp}
            />
          )}

          {activeView === "permissions" && (
            <PermissionsView
              allApps={allApps}
              policies={policies}
              hardwarePermissions={hwPermissions}
              auditLogs={auditLogs}
              settings={settings}
              onSetPolicy={(appId, pol) =>
                setPolicies((prev) => ({ ...prev, [appId]: pol }))
              }
              onResetPolicies={handleResetPolicies}
              onRequestHardware={handleRequestHardware}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onClearLogs={() => setAuditLogs([])}
              onLogLaunch={handleLogAppLaunch}
            />
          )}

          {activeView === "notes" && (
            <NotesApp
              notes={notes}
              onAddNote={(title, content) =>
                setNotes((prev) => [
                  {
                    id: makeId("note"),
                    title,
                    content,
                    updatedAt: new Date().toISOString(),
                  },
                  ...prev,
                ])
              }
              onUpdateNote={(id, title, content) =>
                setNotes((prev) =>
                  prev.map((n) =>
                    n.id === id
                      ? { ...n, title, content, updatedAt: new Date().toISOString() }
                      : n
                  )
                )
              }
              onDeleteNote={(id) =>
                setNotes((prev) => prev.filter((n) => n.id !== id))
              }
            />
          )}

          {activeView === "tasks" && (
            <TasksApp
              tasks={tasks}
              onAddTask={(title, dueTime) =>
                setTasks((prev) => [
                  {
                    id: makeId("task"),
                    title,
                    dueTime,
                    completed: false,
                    createdAt: new Date().toISOString(),
                  },
                  ...prev,
                ])
              }
              onToggleTask={(id) =>
                setTasks((prev) =>
                  prev.map((t) =>
                    t.id === id ? { ...t, completed: !t.completed } : t
                  )
                )
              }
              onDeleteTask={(id) =>
                setTasks((prev) => prev.filter((t) => t.id !== id))
              }
            />
          )}

          {activeView === "calendar" && (
            <CalendarApp
              events={events}
              onAddEvent={(ev) =>
                setEvents((prev) => [{ id: makeId("ev"), ...ev }, ...prev])
              }
              onDeleteEvent={(id) =>
                setEvents((prev) => prev.filter((e) => e.id !== id))
              }
            />
          )}

          {activeView === "calculator" && (
            <CalculatorApp
              history={calcHistory}
              lastExpression={lastCalc}
              onAddHistory={(expression, result) =>
                setCalcHistory((prev) => [
                  {
                    id: makeId("calc"),
                    expression,
                    result,
                    timestamp: new Date().toISOString(),
                  },
                  ...prev.slice(0, 29),
                ])
              }
              onClearHistory={() => setCalcHistory([])}
            />
          )}

          {activeView === "clock" && (
            <ClockTimerApp presetRequest={timerPreset} />
          )}

          {activeView === "weather" && <WeatherApp initialCity={weatherCity} />}

          {activeView === "contacts" && (
            <ContactsDialerApp
              contacts={contacts}
              onAddContact={(name, phone) =>
                setContacts((prev) => [
                  { id: makeId("ct"), name, phone },
                  ...prev,
                ])
              }
              onDeleteContact={(id) =>
                setContacts((prev) => prev.filter((c) => c.id !== id))
              }
              onLogDial={(phone, label) =>
                appendAudit("phone", "ফোন ডায়ালার", "dial", "launched", label, `tel:${phone}`)
              }
            />
          )}

          {activeView === "compose" && (
            <ComposeApp
              draft={composeDraft}
              allApps={allApps}
              deepLinkMode={settings.deepLinkMode}
              onChangeDraft={setComposeDraft}
              onLogLaunch={handleLogAppLaunch}
            />
          )}

          {activeView === "settings" && (
            <SettingsApp
              settings={settings}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onTestVoice={() => {
                ensurePlaybackCtx();
                speakText(
                  settings.language === "en-US"
                    ? "Hi! I am Kontho, your natural voice assistant. I am ready to talk and help with your apps."
                    : "হ্যালো! আমি কণ্ঠ। পাবনা জেলা থেকে কাউসার আমাকে তৈরি করেছেন। আমি এখন স্পষ্টভাবে কথা বলতে প্রস্তুত।",
                  false
                );
              }}
              onClearAllData={() => {
                setMessages([]);
                setAuditLogs([]);
              }}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Nav (strictly <= 15% viewport height) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0C0F14]/95 lg:hidden">
        {(
          [
            { id: "home", label: "হোম", icon: <Mic size={18} /> },
            { id: "apps", label: "অ্যাপস", icon: <LayoutGrid size={18} /> },
            { id: "permissions", label: "অনুমতি", icon: <ShieldCheck size={18} /> },
            { id: "settings", label: "সেটিংস", icon: <Settings size={18} /> },
          ] as Array<{ id: BuiltInViewId; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveView(item.id)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
              activeView === item.id
                ? "text-blue-600 dark:text-blue-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
