import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  AssistantSettings,
  AssistantVoice,
  BuiltInViewId,
  ChatMessage,
  PendingActionCard,
} from "../types/assistant";
import { AppIcon } from "./AppIcon";
import orbImage from "../assets/images/kontho_acoustic_orb_1798436325095.jpg";

export type VoicePhase = "idle" | "listening" | "thinking" | "speaking";

interface AssistantViewProps {
  messages: ChatMessage[];
  isSessionOn: boolean;
  voicePhase: VoicePhase;
  interimTranscript: string;
  audioLevel: number;
  settings: AssistantSettings;
  voiceError: string | null;
  onDismissError: () => void;
  onToggleSession: () => void;
  onOrbTap: () => void;
  onSendText: (text: string) => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  onApproveAction: (
    messageId: string,
    cardId: string,
    alwaysAllow: boolean
  ) => void;
  onDenyAction: (messageId: string, cardId: string) => void;
  onMarkLaunched: (card: PendingActionCard, url: string) => void;
  onOpenBuiltIn: (view: BuiltInViewId) => void;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onPreviewVoice: (voice: AssistantVoice) => void;
}

const QUICK_PROMPTS = [
  "কেমন আছো? আজকের খবর বলো",
  "ইউটিউবে বাংলা গান খোলো",
  "নোটস খুলে বাজারের তালিকা লিখো",
  "৫ মিনিটের টাইমার চালু করো",
  "ঢাকার আবহাওয়া কেমন?",
  "১২৫০ গুণ ৮ কত হয়?",
  "গুগল ম্যাপসে গুলশান দেখাও",
  "হোয়াটসঅ্যাপে একটি মেসেজ লিখো",
];

export function AssistantView({
  messages,
  isSessionOn,
  voicePhase,
  interimTranscript,
  audioLevel,
  settings,
  voiceError,
  onDismissError,
  onToggleSession,
  onOrbTap,
  onSendText,
  onSpeakMessage,
  onStopSpeaking,
  onApproveAction,
  onDenyAction,
  onMarkLaunched,
  onOpenBuiltIn,
  onUpdateSettings,
  onPreviewVoice,
}: AssistantViewProps) {
  const [inputText, setInputText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [orbImgFailed, setOrbImgFailed] = useState(false);
  const [showAudioControls, setShowAudioControls] = useState(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const isFemaleVoice =
    settings.voice === "Kore" || settings.voice === "Zephyr";
  const speechRate = settings.speechRate ?? 1.05;
  const voiceVolume = settings.voiceVolume ?? 1.0;
  const listenPauseMs = settings.listenPauseMs ?? 1100;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, voicePhase, interimTranscript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setInputText("");
    onSendText(trimmed);
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const phaseLabel =
    voicePhase === "listening"
      ? "শুনছি · পুরো কথা বলুন..."
      : voicePhase === "thinking"
      ? "সাথে সাথে উত্তর দিচ্ছি..."
      : voicePhase === "speaking"
      ? "কথা বলছি (থামাতে ট্যাপ করুন)"
      : isSessionOn
      ? "টানা চালু আছে · প্রস্তুত..."
      : "একবার চাপুন — বন্ধ না করা পর্যন্ত চলবে";

  const ringScale =
    voicePhase === "listening"
      ? 1 + Math.min(0.28, audioLevel * 0.45)
      : voicePhase === "speaking"
      ? 1.07
      : 1;

  return (
    <div className="mx-auto flex h-full w-full max-w-[1200px] flex-col gap-6 lg:flex-row lg:items-stretch">
      {/* Left Focal Voice Orb Panel */}
      <section className="flex w-full shrink-0 flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#141820] lg:w-[340px]">
        <div className="w-full">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            কণ্ঠ ভয়েস স্টুডিও
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            সরাসরি মানুষের মতো বাংলায় কথা বলুন। আমি শুনে সাথে সাথে উত্তর দেব এবং আপনার অনুমতি নিয়ে যেকোনো অ্যাপে ঢুকব।
          </p>
        </div>

        {/* Center Acoustic Orb */}
        <div className="my-6 flex flex-col items-center">
          <div className="relative flex h-48 w-48 items-center justify-center">
            {/* Subtle expanding ring when truly listening or speaking */}
            {(voicePhase === "listening" || voicePhase === "speaking") && (
              <div
                aria-hidden="true"
                className="kontho-ring-anim absolute inset-0 rounded-full border border-blue-500/40"
              />
            )}

            <button
              type="button"
              onClick={onOrbTap}
              aria-label={
                !isSessionOn
                  ? "ভয়েস চালু করুন"
                  : voicePhase === "speaking"
                  ? "কথা থামিয়ে এখনই শুনুন"
                  : "এখনই উত্তর পাঠান বা শুনুন"
              }
              style={{ transform: `scale(${ringScale})` }}
              className="group relative h-40 w-40 overflow-hidden rounded-full border border-slate-300/80 bg-[#0C0F14] transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-white/15 dark:focus-visible:ring-offset-[#141820]"
            >
              {!orbImgFailed ? (
                <img
                  src={orbImage}
                  alt="কণ্ঠ অ্যাকুস্টিক অরব"
                  referrerPolicy="no-referrer"
                  onError={() => setOrbImgFailed(true)}
                  className="h-full w-full object-cover transition-opacity duration-200 group-hover:opacity-90"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950">
                  <Mic className="h-10 w-10 text-blue-400" />
                </div>
              )}

              {/* Subtle scrim overlay for state clarity */}
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-200 ${
                  voicePhase === "idle"
                    ? "bg-black/25 opacity-0 group-hover:opacity-100"
                    : "bg-black/45 opacity-100"
                }`}
              >
                {voicePhase === "listening" ? (
                  <div className="flex items-end gap-1 h-7">
                    {[0, 120, 240, 100, 180].map((delay, idx) => (
                      <span
                        key={idx}
                        style={{ animationDelay: `${delay}ms` }}
                        className="kontho-bar-anim w-1.5 h-6 rounded-full bg-blue-400"
                      />
                    ))}
                  </div>
                ) : voicePhase === "speaking" ? (
                  <div className="flex items-end gap-1 h-7">
                    {[60, 200, 90, 250, 130].map((delay, idx) => (
                      <span
                        key={idx}
                        style={{ animationDelay: `${delay}ms` }}
                        className="kontho-bar-anim w-1.5 h-6 rounded-full bg-sky-300"
                      />
                    ))}
                  </div>
                ) : voicePhase === "thinking" ? (
                  <div className="h-6 w-6 rounded-full border-2 border-blue-400/30 border-t-blue-400 animate-spin" />
                ) : (
                  <Mic className="h-8 w-8 text-white" />
                )}
              </div>
            </button>
          </div>

          <p className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {phaseLabel}
          </p>
          {interimTranscript ? (
            <p className="mt-1 max-w-[260px] text-center text-xs text-blue-600 dark:text-blue-400">
              “{interimTranscript}”
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {settings.language === "bn-BD" ? "বাংলা" : "English"}
              <span aria-hidden="true"> · </span>
              {settings.listenEngine === "browser"
                ? "তাৎক্ষণিক ভয়েস"
                : "Gemini অডিও"}
            </p>
          )}
        </div>

        {/* Voice Controls */}
        <div className="flex w-full flex-col gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSession}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isSessionOn
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
            >
              {isSessionOn ? (
                <>
                  <MicOff size={16} />
                  ভয়েস বন্ধ করুন
                </>
              ) : (
                <>
                  <Mic size={16} />
                  ভয়েস চালু করুন
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ autoSpeak: !settings.autoSpeak })
              }
              title={
                settings.autoSpeak
                  ? "স্বয়ংক্রিয় ভয়েস উত্তর চালু"
                  : "স্বয়ংক্রিয় ভয়েস উত্তর বন্ধ"
              }
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                settings.autoSpeak
                  ? "border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  : "border-slate-200 bg-transparent text-slate-500 hover:text-slate-900 dark:border-white/[0.1] dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {settings.autoSpeak ? (
                <Volume2 size={17} />
              ) : (
                <VolumeX size={17} />
              )}
            </button>
          </div>

          {/* Quick Female / Male Voice Switch with Instant Voice Preview */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <button
              type="button"
              onClick={() => onPreviewVoice("Kore")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isFemaleVoice
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              <Volume2 size={12} />
              মেয়ের কণ্ঠ
            </button>
            <button
              type="button"
              onClick={() => onPreviewVoice("Puck")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                !isFemaleVoice
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              <Volume2 size={12} />
              ছেলের কণ্ঠ
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ handsFreeMode: !settings.handsFreeMode })
            }
            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              settings.handsFreeMode
                ? "border-blue-500/35 bg-blue-50/70 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-white/[0.04]"
            }`}
          >
            <span>টানা কথোপকথন (Hands-free)</span>
            <span className="font-mono text-[11px]">
              {settings.handsFreeMode ? "চালু" : "বন্ধ"}
            </span>
          </button>

          {/* Compact Speed / Volume / Listen Pause Controls */}
          <button
            type="button"
            onClick={() => setShowAudioControls((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal size={13} />
              গতি ও ভলিউম
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {speechRate.toFixed(2)}x · {Math.round(voiceVolume * 100)}%
            </span>
          </button>

          {showAudioControls && (
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
              <label className="block">
                <span className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>বলার গতি</span>
                  <span className="font-mono tabular-nums">{speechRate.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={speechRate}
                  onChange={(e) =>
                    onUpdateSettings({ speechRate: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>ভয়েস আওয়াজ (জোরে/আস্তে)</span>
                  <span className="font-mono tabular-nums">{Math.round(voiceVolume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={voiceVolume}
                  onChange={(e) =>
                    onUpdateSettings({ voiceVolume: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>পুরো কথা শোনার বিরতি</span>
                  <span className="font-mono tabular-nums">{(listenPauseMs / 1000).toFixed(1)}s</span>
                </span>
                <input
                  type="range"
                  min={600}
                  max={2500}
                  step={100}
                  value={listenPauseMs}
                  onChange={(e) =>
                    onUpdateSettings({ listenPauseMs: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
            </div>
          )}

          {voiceError && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="leading-snug">{voiceError}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="shrink-0 opacity-70 hover:opacity-100"
                aria-label="বন্ধ করুন"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right Conversation Feed + Action/Permission Cards */}
      <section className="flex min-h-[520px] flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#141820]">
        {/* Header strip */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              কথোপকথন ও অ্যাকশন
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              অনুমতিভিত্তিক অ্যাপ নিয়ন্ত্রণ ও ডিপ-লিংক
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBuiltIn("permissions")}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05] whitespace-nowrap shrink-0"
          >
            <ShieldCheck size={14} />
            অনুমতি কেন্দ্র
          </button>
        </div>

        {/* Scrollable Chat & Action Cards */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center gap-6 py-6">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
                  নমস্কার! আমি কণ্ঠ — আজ আপনাকে কীভাবে সাহায্য করতে পারি?
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  বাম পাশের গোল অরবে ট্যাপ করে যেকোনো প্রশ্ন করুন বা অ্যাপ খোলার নির্দেশ দিন। নিচের উদাহরণগুলোতে ক্লিক করেও সরাসরি পরীক্ষা করতে পারেন।
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendText(prompt)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:border-blue-500/40 hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:border-blue-400/40 dark:hover:bg-white/[0.04]"
                  >
                    <span className="truncate">{prompt}</span>
                    <ArrowUpRight
                      size={14}
                      className="shrink-0 text-slate-400"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{msg.role === "user" ? "আপনি" : "কণ্ঠ"}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{msg.timestamp}</span>
                </div>

                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : msg.error
                      ? "border border-rose-500/30 bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"
                      : "bg-slate-100 text-slate-900 dark:bg-white/[0.06] dark:text-slate-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.role === "assistant" && !msg.error && (
                    <div className="mt-2.5 flex items-center gap-3 border-t border-slate-200/80 pt-2 dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() =>
                          voicePhase === "speaking"
                            ? onStopSpeaking()
                            : onSpeakMessage(msg.speechText || msg.text)
                        }
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                      >
                        <Volume2 size={13} />
                        শুনুন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                      >
                        {copiedId === msg.id ? (
                          <Check size={13} />
                        ) : (
                          <Copy size={13} />
                        )}
                        {copiedId === msg.id ? "কপি হয়েছে" : "কপি"}
                      </button>
                    </div>
                  )}
                </div>

                {/* Permission Request / Executed Action / Deep-Link Cards */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-2.5 flex w-full max-w-[92%] flex-col gap-2.5">
                    {msg.actions.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/[0.1] dark:bg-[#0C0F14]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-white/[0.08] dark:text-slate-200">
                              <AppIcon appId={card.action.appId} size={18} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {card.action.appName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {card.status === "pending"
                                    ? "অনুমতি প্রয়োজন"
                                    : card.status === "blocked"
                                    ? "বন্ধ করা আছে"
                                    : card.status === "denied"
                                    ? "বাতিল করা হয়েছে"
                                    : "প্রস্তুত"}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                {card.summaryText}
                              </p>
                            </div>
                          </div>

                          {card.status === "pending" && (
                            <ShieldAlert
                              size={18}
                              className="shrink-0 text-amber-500"
                            />
                          )}
                        </div>

                        {/* Deep-link URI Preview */}
                        {card.deepLink && card.status !== "denied" && card.status !== "blocked" && (
                          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.03]">
                            <code className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-400">
                              {card.deepLink.primaryUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(card.id, card.deepLink!.primaryUrl)
                              }
                              className="shrink-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                              title="ডিপ-লিংক URI কপি করুন"
                            >
                              {copiedId === card.id ? (
                                <Check size={14} />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                        )}

                        {/* Interactive Controls based on status */}
                        {card.status === "pending" && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onApproveAction(msg.id, card.id, false)
                              }
                              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                            >
                              একবার অনুমতি দিন
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onApproveAction(msg.id, card.id, true)
                              }
                              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.05] whitespace-nowrap"
                            >
                              সবসময় অনুমতি দিন
                            </button>
                            <button
                              type="button"
                              onClick={() => onDenyAction(msg.id, card.id)}
                              className="rounded-lg px-3 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 whitespace-nowrap"
                            >
                              বাতিল
                            </button>
                          </div>
                        )}

                        {(card.status === "approved" ||
                          card.status === "executed") && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {card.isBuiltIn ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenBuiltIn(
                                    (card.action.appId === "apps"
                                      ? "apps"
                                      : card.action.appId === "permissions"
                                      ? "permissions"
                                      : card.action.appId) as BuiltInViewId
                                  )
                                }
                                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                              >
                                অ্যাপের ভিতর যান
                                <ArrowUpRight size={13} />
                              </button>
                            ) : (
                              card.deepLink && (
                                <>
                                  <a
                                    href={card.deepLink.primaryUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() =>
                                      onMarkLaunched(
                                        card,
                                        card.deepLink!.primaryUrl
                                      )
                                    }
                                    className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                                  >
                                    {card.action.appName} খুলুন
                                    <ExternalLink size={13} />
                                  </a>
                                  {card.deepLink.schemeUrl &&
                                    card.deepLink.schemeUrl !==
                                      card.deepLink.primaryUrl && (
                                      <a
                                        href={card.deepLink.schemeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() =>
                                          onMarkLaunched(
                                            card,
                                            card.deepLink!.schemeUrl!
                                          )
                                        }
                                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-300 dark:hover:bg-white/[0.05] whitespace-nowrap"
                                      >
                                        নেটিভ অ্যাপ
                                      </a>
                                    )}
                                  {card.deepLink.intentUrl && (
                                    <a
                                      href={card.deepLink.intentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() =>
                                        onMarkLaunched(
                                          card,
                                          card.deepLink!.intentUrl!
                                        )
                                      }
                                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-300 dark:hover:bg-white/[0.05] whitespace-nowrap"
                                    >
                                      Android Intent
                                    </a>
                                  )}
                                </>
                              )
                            )}
                          </div>
                        )}

                        {card.status === "blocked" && (
                          <div className="mt-3">
                            <button
                              type="button"
                              onClick={() => onOpenBuiltIn("permissions")}
                              className="text-xs font-medium text-blue-600 underline underline-offset-4 hover:text-blue-700 dark:text-blue-400"
                            >
                              অনুমতি কেন্দ্র থেকে পরিবর্তন করুন
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Grounded Web Search Sources */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 flex max-w-[85%] flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>তথ্যসূত্র:</span>
                    {msg.sources.map((src, idx) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-blue-600 dark:decoration-slate-600 dark:hover:text-blue-400"
                      >
                        <span>
                          {src.title
                            ? src.title.slice(0, 28)
                            : `সোর্স ${idx + 1}`}
                        </span>
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {voicePhase === "thinking" && (
            <div className="flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span>সাথে সাথে উত্তর আসছে...</span>
            </div>
          )}

          <div ref={feedEndRef} />
        </div>

        {/* Text Command Bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 dark:border-white/[0.08]"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="লিখেও নির্দেশ দিতে পারেন (যেমন: ইউটিউবে গান খোলো, ৫ মিনিটের টাইমার দাও)..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || voicePhase === "thinking"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:opacity-40"
            aria-label="পাঠান"
          >
            <Send size={16} />
          </button>
        </form>
      </section>
    </div>
  );
}
