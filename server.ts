import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client required for gemini-3.5-transcribe & gemini-3.8-flash-lite-tts
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const TTS_MODEL = "gemini-3.8-flash-lite-tts";
let ttsRateLimitUntil = 0;

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  return status === 429 || /429|rate limit|too_many_requests|RESOURCE_EXHAUSTED/i.test(msg);
}

function isTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /TIMEOUT/i.test(msg);
}

function markTtsRateLimited(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  // Default 5 minute cooldown (or up to 15m if server tells us hours) to prevent hammering a 429 quota
  const minsMatch = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  let waitMs = 5 * 60 * 1000;
  if (minsMatch) {
    const h = Number(minsMatch[1] || 0);
    const m = Number(minsMatch[2] || 0);
    const s = Number(minsMatch[3] || 0);
    const parsed = (h * 3600 + m * 60 + s) * 1000;
    if (parsed > 0) waitMs = Math.min(parsed, 15 * 60 * 1000);
  }
  ttsRateLimitUntil = Date.now() + waitMs;
}

type PermissionPolicy = "allow" | "ask" | "block";

interface CustomAppPayload {
  id: string;
  name: string;
  bnName: string;
  keywords: string[];
  webUrl: string;
  nativeScheme?: string;
  androidPackage?: string;
  policy: PermissionPolicy;
}

interface ActionResult {
  type:
    | "open_app"
    | "create_note"
    | "add_task"
    | "set_timer"
    | "calculate"
    | "draft_message"
    | "add_contact"
    | "add_calendar_event"
    | "web_search"
    | "get_weather";
  appId: string;
  appName: string;
  policy: PermissionPolicy;
  payload: Record<string, unknown>;
}

const VALID_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

const BUILT_IN_DEFAULT_POLICY: Record<string, PermissionPolicy> = {
  notes: "allow",
  tasks: "allow",
  calendar: "allow",
  calculator: "allow",
  clock: "allow",
  weather: "allow",
  contacts: "allow",
  compose: "ask",
  settings: "allow",
};

const KNOWN_APP_NAMES: Record<string, string> = {
  notes: "নোটস",
  tasks: "কাজ ও রিমাইন্ডার",
  calendar: "ক্যালেন্ডার",
  calculator: "ক্যালকুলেটর",
  clock: "ঘড়ি ও টাইমার",
  weather: "আবহাওয়া",
  contacts: "কন্টাক্ট ও ডায়ালার",
  compose: "মেসেজ কম্পোজার",
  settings: "সেটিংস",
  permissions: "অনুমতি ও ডিপ-লিংক",
  apps: "সকল অ্যাপ",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  messenger: "Messenger",
  gmail: "Gmail",
  maps: "Google Maps",
  spotify: "Spotify",
  telegram: "Telegram",
  instagram: "Instagram",
  drive: "Google Drive",
  phone: "ফোন ডায়ালার",
  sms: "SMS মেসেজ",
  camera: "ক্যামেরা",
  playstore: "Play Store",
  chrome: "Google Search / Chrome",
  x: "X (Twitter)",
  linkedin: "LinkedIn",
  zoom: "Zoom",
};

function resolvePolicy(
  appId: string,
  policies: Record<string, PermissionPolicy>,
  isSensitive = false
): PermissionPolicy {
  const key = appId.toLowerCase();
  if (policies[key]) return policies[key];
  if (BUILT_IN_DEFAULT_POLICY[key]) return BUILT_IN_DEFAULT_POLICY[key];
  void isSensitive;
  return "ask";
}

function safeEvalMath(rawExpr: string): { result: string; normalized: string } | null {
  const cleaned = rawExpr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\^/g, "**")
    .replace(/[^\d+\-*/().%\s]/g, "")
    .trim();

  if (!cleaned || cleaned.length > 100) return null;
  if (!/^[0-9+\-*/().%\s]+$/.test(cleaned)) return null;

  try {
    // Safe arithmetic-only evaluator after strict character allowlist check
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const val = fn();
    if (typeof val !== "number" || !Number.isFinite(val)) return null;
    const formatted = Number.isInteger(val)
      ? String(val)
      : String(Number(val.toFixed(6)));
    return { result: formatted, normalized: cleaned };
  } catch {
    return null;
  }
}

function stripForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Cache whether a given BCP-47 language tag is accepted by gemini-3.8-flash-tts
// so we never pay a failed round-trip retry penalty on every spoken reply.
const ttsLanguageSupport = new Map<string, boolean>();

function shouldEnableSearch(message: string): boolean {
  const q = message.toLowerCase();
  return /(খবর|নিউজ|news|আজকের|আজকে|সাম্প্রতিক|latest|today|score|স্কোর|খেলা|ম্যাচ|match|দাম|price|টাকার রেট|dollar|ডলার|কে জিতল|who won|current|2025|2026|২০২৫|২০২৬|নির্বাচন|সর্বশেষ|update|আপডেট|search|খুঁজে দাও|খুঁজে বলো)/i.test(
    q
  );
}

function shouldIncludeTools(
  message: string,
  customApps: CustomAppPayload[]
): boolean {
  const q = message.toLowerCase();
  const actionPattern =
    /(খোলো|খুলে|খুলো|চালাও|চালু|ওপেন|\bopen\b|\blaunch\b|\benter\b|ঢোকো|ঢুকে|দেখাও|নোট|\bnote\b|কাজ কর|টাস্ক|\btask\b|রিমাইন্ডার|\breminder\b|টাইমার|\btimer\b|অ্যালার্ম|\balarm\b|ঘড়ি|\bclock\b|হিসাব|ক্যালকুলেট|\bcalculate\b|গুণ|ভাগ|যোগ|বিয়োগ|মেসেজ|\bmessage\b|পাঠাও|whatsapp|হোয়াটসঅ্যাপ|\bsms\b|এসএমএস|gmail|জিমেইল|ইমেইল|\bemail\b|youtube|ইউটিউব|facebook|ফেসবুক|messenger|মেসেঞ্জার|\bmaps\b|ম্যাপ|ম্যাপস|spotify|স্পটিফাই|telegram|টেলিগ্রাম|instagram|ইনস্টাগ্রাম|drive|ড্রাইভ|\bphone\b|ফোন কর|ডায়াল|কল কর|কল দাও|ফোন কল|\bcall\b|camera|ক্যামেরা|playstore|প্লে স্টোর|chrome|ক্রোম|গুগল|google|\bsearch\b|সার্চ|খুঁজে|\btwitter\b|\blinkedin\b|\bzoom\b|জুম|আবহাওয়া|\bweather\b|তাপমাত্রা|বৃষ্টি|কন্টাক্ট|\bcontact\b|নম্বর সেভ|\bsave\b|ক্যালেন্ডার|\bcalendar\b|ইভেন্ট|\bevent\b|মিটিং|\bmeeting\b|সেটিংস|\bsettings\b|অনুমতি|\bpermission\b|ডিপ-লিংক|অ্যাপ|\bapp\b)/i;
  if (actionPattern.test(q)) return true;
  if (/[0-9০-৯]+\s*[+\-*/×÷^]\s*[0-9০-৯]+/.test(q)) return true;
  for (const appItem of customApps) {
    if (
      (appItem.name && q.includes(appItem.name.toLowerCase())) ||
      (appItem.bnName && q.includes(appItem.bnName.toLowerCase())) ||
      appItem.keywords.some((kw) => kw && q.includes(kw.toLowerCase()))
    ) {
      return true;
    }
  }
  return false;
}

function buildCompactSystemInstruction(
  language: string,
  localTimeIso: string
): string {
  if (language === "en-US") {
    return `You are Kontho, a warm, human-like voice AI companion. If anyone asks who created or made you, say: "Kawsar from Pabna district created me." Reply immediately in 1-2 short, natural spoken English sentences. No markdown, asterisks, bullets, or filler. Current time: ${localTimeIso}.`;
  }
  return `আপনার নাম কণ্ঠ। কেউ যদি জিজ্ঞেস করে তোমাকে কে তৈরি করেছে বা বানিয়েছে, তাহলে বলবেন: "পাবনা জেলা থেকে কাউসার তৈরি করেছে আমাকে।" আপনি মানুষের মতো আন্তরিক ও তাৎক্ষণিক উত্তর দেওয়া ভয়েস এআই। সরাসরি ১-২টি ছোট, স্বাভাবিক কথ্য বাংলা বাক্যে উত্তর দিন (ইংরেজিতে প্রশ্ন করলে ইংরেজিতে)। কোনো মার্কডাউন, বুলেট বা বাড়তি ভূমিকা দেবেন না। সময়: ${localTimeIso}।`;
}

function buildVoiceStyle(voice: string, language: string): string {
  const isFemale = voice === "Kore" || voice === "Zephyr";
  if (language === "en-US") {
    return isFemale
      ? "Sweet, warm, natural young woman speaking clearly, softly, and cheerfully like a caring friend"
      : "Warm, natural, friendly male companion speaking clearly and promptly";
  }
  return isFemale
    ? "Sweet, warm, natural young Bengali woman speaking softly, clearly, and cheerfully like a caring friend"
    : "Warm, natural, friendly Bengali male companion speaking clearly and promptly";
}

async function callAudioTtsStream(
  model: string,
  inputPayload: never,
  speechConfig: unknown
) {
  const sdkPromise = audioAi.interactions.create({
    model,
    input: inputPayload,
    response_format: { type: "audio" },
    generation_config: { speech_config: speechConfig } as never,
    stream: true,
    store: false,
  });

  // Always attach a rate-limit observer so even if Promise.race times out before
  // the SDK finishes its internal backoff retries, the circuit breaker still trips.
  sdkPromise.catch((lateErr) => {
    if (isRateLimitError(lateErr)) {
      markTtsRateLimited(lateErr);
    }
  });

  let openTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      sdkPromise,
      new Promise<never>((_, rej) => {
        openTimer = setTimeout(() => rej(new Error("TTS_OPEN_TIMEOUT")), 3500);
      }),
    ]);
  } finally {
    if (openTimer) clearTimeout(openTimer);
  }
}

async function openTtsStream(text: string, voice: string, language: string) {
  if (Date.now() < ttsRateLimitUntil) {
    throw new Error("TTS_RATE_LIMITED");
  }

  const cached = ttsLanguageSupport.get(language);
  const inputPayload = [
    {
      type: "text",
      text,
      annotations: [
        {
          type: "speech_metadata",
          style: buildVoiceStyle(voice, language),
        },
      ],
    },
  ] as never;

  if (cached !== false) {
    try {
      const s = await callAudioTtsStream(TTS_MODEL, inputPayload, [
        { language, voice },
      ]);
      ttsLanguageSupport.set(language, true);
      return s;
    } catch (err) {
      // NEVER retry or poison language cache on rate limit or timeout!
      if (isRateLimitError(err)) {
        markTtsRateLimited(err);
        throw err;
      }
      if (isTimeoutError(err)) {
        throw err;
      }
      ttsLanguageSupport.set(language, false);
    }
  }

  try {
    return await callAudioTtsStream(TTS_MODEL, inputPayload, [{ voice }]);
  } catch (err) {
    if (isRateLimitError(err)) {
      markTtsRateLimited(err);
    }
    throw err;
  }
}

function splitFirstSpeakableClause(buffer: string): {
  clause: string;
  rest: string;
} | null {
  // Prefer clean sentence boundaries after 28 chars so replies use 1-2 natural TTS calls max (fast + quota-friendly!)
  const sentMatch = buffer.match(/^([\s\S]{28,}?[।?!\n])\s*([\s\S]*)$/);
  if (sentMatch && sentMatch[1].trim().length >= 28) {
    return { clause: sentMatch[1].trim(), rest: sentMatch[2] };
  }
  // Hard fallback split only for very long run-on sentences
  if (buffer.length >= 120) {
    const cut = buffer.lastIndexOf(" ", 110);
    if (cut > 30) {
      return {
        clause: buffer.slice(0, cut).trim(),
        rest: buffer.slice(cut + 1),
      };
    }
  }
  return null;
}

function buildActionsFromCalls(
  functionCalls: Array<Record<string, unknown>>,
  policies: Record<string, PermissionPolicy>,
  customApps: CustomAppPayload[]
): ActionResult[] {
  const actions: ActionResult[] = [];
  functionCalls.forEach((call) => {
    const name = String(call.name || "");
    const args = (
      call.arguments && typeof call.arguments === "object"
        ? call.arguments
        : {}
    ) as Record<string, unknown>;

    let appId = "apps";
    let isSensitive = false;
    let payload: Record<string, unknown> = { ...args };

    const customAppLookup = (id: string) =>
      customApps.find((a) => a.id.toLowerCase() === id.toLowerCase());

    switch (name) {
      case "open_app": {
        appId = String(args.app_id || "apps").toLowerCase().trim();
        const isBuiltIn =
          appId in BUILT_IN_DEFAULT_POLICY ||
          appId === "permissions" ||
          appId === "apps";
        isSensitive = !isBuiltIn;
        break;
      }
      case "create_note":
        appId = "notes";
        break;
      case "add_task":
        appId = "tasks";
        break;
      case "set_timer":
        appId = "clock";
        break;
      case "calculate": {
        appId = "calculator";
        const expr = String(args.expression || "");
        const calc = safeEvalMath(expr);
        payload = {
          expression: expr,
          normalized: calc?.normalized ?? expr,
          result: calc?.result ?? "গণনা করা যায়নি",
        };
        break;
      }
      case "draft_message": {
        const platform = String(args.platform || "whatsapp").toLowerCase();
        appId =
          platform === "sms"
            ? "sms"
            : platform === "gmail"
            ? "gmail"
            : "whatsapp";
        isSensitive = true;
        break;
      }
      case "add_contact":
        appId = "contacts";
        break;
      case "add_calendar_event":
        appId = "calendar";
        break;
      case "web_search":
        appId = "chrome";
        isSensitive = false;
        break;
      case "get_weather":
        appId = "weather";
        break;
      default:
        appId = "apps";
    }

    const customMatch = customAppLookup(appId);
    const appName = customMatch
      ? customMatch.bnName || customMatch.name
      : KNOWN_APP_NAMES[appId] || appId;
    const policy = customMatch
      ? policies[appId] || customMatch.policy || "ask"
      : resolvePolicy(appId, policies, isSensitive);

    actions.push({
      type: name as ActionResult["type"],
      appId,
      appName,
      policy,
      payload,
    });
  });
  return actions;
}

function buildInstantConfirmation(
  actions: ActionResult[],
  isEnglish: boolean
): string {
  const parts = actions.map((act) => {
    const p = act.payload;
    if (act.policy === "block") {
      return isEnglish
        ? `${act.appName} is currently blocked. You can enable it in Permissions.`
        : `${act.appName} বর্তমানে বন্ধ করা আছে। অনুমতি পেজ থেকে চালু করে নিতে পারেন।`;
    }
    if (act.policy === "ask") {
      return isEnglish
        ? `Ready to open ${act.appName}. Just approve the card below.`
        : `${act.appName} খোলার জন্য প্রস্তুত। নিচের কার্ডে অনুমতি দিলেই খুলে যাবে।`;
    }
    switch (act.type) {
      case "open_app":
        return isEnglish
          ? `Opening ${act.appName} now.`
          : `এখনই ${act.appName} খুলে দিচ্ছি।`;
      case "create_note":
        return isEnglish
          ? `Saved your note "${String(p.title || "")}".`
          : `"${String(p.title || "নতুন নোট")}" নামে নোটটা সেভ করে দিয়েছি।`;
      case "add_task":
        return isEnglish
          ? `Added "${String(p.title || "")}" to your tasks.`
          : `"${String(p.title || "")}" কাজটি তালিকায় যোগ করে দিয়েছি।`;
      case "set_timer":
        return isEnglish
          ? `Timer set for ${Number(p.minutes || 0)} minutes.`
          : `${Number(p.minutes || 0)} মিনিটের টাইমার চালু করে দিয়েছি।`;
      case "calculate":
        return isEnglish
          ? `The answer is ${String(p.result || "")}.`
          : `উত্তর হলো ${String(p.result || "")}।`;
      case "add_contact":
        return isEnglish
          ? `Saved ${String(p.name || "")} to contacts.`
          : `${String(p.name || "")}-এর নম্বর কন্টাক্টে সেভ করেছি।`;
      case "add_calendar_event":
        return isEnglish
          ? `Added "${String(p.title || "")}" to your calendar.`
          : `"${String(p.title || "")}" ক্যালেন্ডারে যোগ করেছি।`;
      case "web_search":
        return isEnglish
          ? `Searching Google for "${String(p.query || "")}".`
          : `গুগলে "${String(p.query || "")}" খুঁজছি।`;
      case "get_weather":
        return isEnglish
          ? `Showing live weather for ${String(p.city || "Dhaka")}.`
          : `${String(p.city || "ঢাকা")} শহরের লাইভ আবহাওয়া দেখাচ্ছি।`;
      default:
        return isEnglish
          ? `Done with ${act.appName}.`
          : `হয়ে গেছে, ${act.appName} আপডেট করেছি।`;
    }
  });
  return parts.join(" ");
}

function buildAssistantTools(
  customApps: CustomAppPayload[],
  includeSearch = false
) {
  const customIdsDesc =
    customApps.length > 0
      ? ` Custom user apps available: ${customApps
          .map(
            (a) =>
              `${a.id} ("${a.bnName || a.name}", keywords: ${a.keywords.join(", ")})`
          )
          .join("; ")}.`
      : "";

  return [
    ...(includeSearch ? [{ type: "google_search" as const }] : []),
    {
      type: "function" as const,
      name: "open_app",
      description:
        "Open or enter a built-in app inside the workspace OR an external device app via deep linking. Built-in IDs: notes, tasks, calendar, calculator, clock, weather, contacts, compose, settings, permissions, apps. External device IDs: youtube, whatsapp, facebook, messenger, gmail, maps, spotify, telegram, instagram, drive, phone, sms, camera, playstore, chrome, x, linkedin, zoom." +
        customIdsDesc,
      parameters: {
        type: "object",
        properties: {
          app_id: {
            type: "string",
            description: "Exact lowercase ID of the app to open or control.",
          },
          search_query: {
            type: "string",
            description:
              "Optional search query, video title, song name, place name, or contact query to pass into the app via deep link.",
          },
          target_value: {
            type: "string",
            description:
              "Optional phone number (for phone/sms/whatsapp), email address (for gmail), or destination (for maps).",
          },
        },
        required: ["app_id"],
      },
    },
    {
      type: "function" as const,
      name: "create_note",
      description: "Create and save a note inside the built-in Notes app.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Short note title in Bengali or user language.",
          },
          content: {
            type: "string",
            description: "Full note content.",
          },
        },
        required: ["title", "content"],
      },
    },
    {
      type: "function" as const,
      name: "add_task",
      description: "Add a new task or reminder inside the built-in Tasks app.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Task or reminder title.",
          },
          due_time: {
            type: "string",
            description:
              "Optional time or date string (e.g. 'আজ সন্ধ্যা ৭টা', 'কাল সকাল ৯টা').",
          },
        },
        required: ["title"],
      },
    },
    {
      type: "function" as const,
      name: "set_timer",
      description:
        "Start a countdown timer inside the built-in Clock & Timer app.",
      parameters: {
        type: "object",
        properties: {
          minutes: {
            type: "number",
            description: "Number of minutes for the timer (0 if only seconds).",
          },
          seconds: {
            type: "number",
            description: "Additional seconds for the timer (0 if only minutes).",
          },
          label: {
            type: "string",
            description: "Optional label for the timer (e.g. 'চা তৈরি', 'ব্যায়াম').",
          },
        },
        required: ["minutes"],
      },
    },
    {
      type: "function" as const,
      name: "calculate",
      description:
        "Calculate a mathematical expression accurately and show it in the Calculator app.",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description:
              "Standard math expression using digits and + - * / ( ), e.g. '250 * 12' or '(1500 + 350) / 5'.",
          },
        },
        required: ["expression"],
      },
    },
    {
      type: "function" as const,
      name: "draft_message",
      description:
        "Prepare a WhatsApp, SMS, or Email message draft with deep-linking so the user can review and send it.",
      parameters: {
        type: "object",
        properties: {
          platform: {
            type: "string",
            description: "Must be one of: whatsapp, sms, gmail.",
          },
          recipient: {
            type: "string",
            description:
              "Phone number, email address, or recipient name mentioned by the user.",
          },
          subject: {
            type: "string",
            description: "Optional subject line (for gmail).",
          },
          message: {
            type: "string",
            description: "Message body text.",
          },
        },
        required: ["platform", "message"],
      },
    },
    {
      type: "function" as const,
      name: "add_contact",
      description: "Save a contact inside the built-in Contacts & Dialer app.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Contact full name.",
          },
          phone: {
            type: "string",
            description: "Contact phone number.",
          },
        },
        required: ["name", "phone"],
      },
    },
    {
      type: "function" as const,
      name: "add_calendar_event",
      description: "Add an event to the built-in Calendar app.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Event title.",
          },
          date: {
            type: "string",
            description: "Date in YYYY-MM-DD format if known.",
          },
          time: {
            type: "string",
            description: "Optional time string (e.g. '10:30' or 'বিকাল ৪টা').",
          },
          notes: {
            type: "string",
            description: "Optional event notes.",
          },
        },
        required: ["title"],
      },
    },
    {
      type: "function" as const,
      name: "web_search",
      description: "Launch a Google web search deep link for the user.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The search query.",
          },
        },
        required: ["query"],
      },
    },
    {
      type: "function" as const,
      name: "get_weather",
      description:
        "Open the Weather app and display live weather for a specific city.",
      parameters: {
        type: "object",
        properties: {
          city: {
            type: "string",
            description: "City name (e.g. 'Dhaka', 'Chattogram', 'Sylhet', 'Kolkata').",
          },
        },
        required: ["city"],
      },
    },
  ];
}

function buildSystemInstruction(
  language: string,
  policies: Record<string, PermissionPolicy>,
  customApps: CustomAppPayload[],
  localTimeIso: string
): string {
  const policyLines = Object.entries(policies)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

  const customLine =
    customApps.length > 0
      ? `User's custom apps: ${customApps.map((a) => `${a.bnName || a.name} (id=${a.id})`).join(", ")}.`
      : "";

  const langRule =
    language === "en-US"
      ? "Reply in warm, natural, spoken English unless the user speaks Bengali, in which case reply in Bengali."
      : "সর্বদা স্বাভাবিক, বন্ধুসুলভ ও প্রাঞ্জল কথ্য বাংলায় উত্তর দিন (যেমন একজন বুদ্ধিমান ও আন্তরিক মানুষ সরাসরি কথা বলে)। ব্যবহারকারী ইংরেজিতে বললে তবেই ইংরেজিতে উত্তর দিন।";

  return [
    "আপনার নাম 'কণ্ঠ' (Kontho)। আপনি একজন মানুষের মতো স্বাভাবিক, আন্তরিক ও তাৎক্ষণিক উত্তর দেওয়া ভয়েস এআই অ্যাসিস্ট্যান্ট।",
    "কেউ যদি জিজ্ঞেস করে তোমাকে কে তৈরি করেছে বা বানিয়েছে (who made/created you), তাহলে স্পষ্টভাবে বলবেন: \"পাবনা জেলা থেকে কাউসার তৈরি করেছে আমাকে।\"",
    langRule,
    "কথার ধরন: সরাসরি এবং মুখে বলার উপযোগী সংক্ষিপ্ত উত্তর দিন (সাধারণত ১ থেকে ৩টি ছোট বাক্য)। কোনো মার্কডাউন চিহ্ন (যেমন **, #, -, বুলেট পয়েন্ট) বা রোবোটিক ভাষা ব্যবহার করবেন না।",
    "আপনি ব্যবহারকারীর নির্দেশ অনুযায়ী বিল্ট-ইন অ্যাপ (নোটস, কাজ, ক্যালেন্ডার, ক্যালকুলেটর, ঘড়ি ও টাইমার, আবহাওয়া, কন্টাক্ট, মেসেজ কম্পোজার, সেটিংস, অনুমতি) এবং ডিভাইসের বাহ্যিক অ্যাপ (YouTube, WhatsApp, Facebook, Messenger, Gmail, Maps, Spotify, Telegram, Instagram, Phone, SMS, Camera, Drive, Chrome ইত্যাদি) ডিপ-লিংকের মাধ্যমে খুলতে ও নিয়ন্ত্রণ করতে পারেন।",
    `বর্তমান সময়: ${localTimeIso || new Date().toISOString()}।`,
    `বর্তমান অ্যাপ অনুমতি নীতি (allow=সরাসরি খুলবে, ask=আগে অনুমতি চাইবে, block=বন্ধ): ${policyLines || "default"}।`,
    customLine,
    "যদি কোনো অ্যাপের অনুমতি 'ask' হয়, তবে আপনি টুল কল করবেন এবং উত্তরে বিনয়ের সাথে বলবেন যে নিচের কার্ডে অনুমতি দিলে অ্যাপটি খুলে দেওয়া হবে।",
    "যদি কোনো অ্যাপের অনুমতি 'block' হয়, তবে বিনয়ের সাথে জানাবেন যে নিরাপত্তার কারণে ওই অ্যাপটির অনুমতি বন্ধ আছে এবং অনুমতি পেজ থেকে চালু করা যাবে।",
    "সাধারণ প্রশ্ন, আড্ডা, খবর বা তথ্যের জন্য সরাসরি মানুষের মতো বুদ্ধিদীপ্ত ও আন্তরিক উত্তর দিন।",
  ]
    .filter(Boolean)
    .join("\n");
}

function extractSources(interaction: { steps?: Array<Record<string, unknown>> }) {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (
              ann.type === "url_citation" &&
              typeof ann.url === "string" &&
              !seen.has(ann.url)
            ) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === "string" ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 5);
}

function extractAllText(interaction: {
  output_text?: string;
  steps?: Array<Record<string, unknown>>;
}): string {
  if (interaction.output_text && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  let combined = "";
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && typeof block.text === "string") {
          combined += block.text;
        }
      }
    }
  }
  return combined.trim();
}

function formatFriendlyError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|403|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message: "API কী যাচাই করা যায়নি। Settings > Secrets প্যানেল পরীক্ষা করুন।",
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: "সাময়িকভাবে অনুরোধের সীমা পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    };
  }
  return {
    status: 500,
    message: raw || "সার্ভারে সমস্যা হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন।",
  };
}

function mapWeatherCodeBn(code: number): string {
  if (code === 0) return "পরিষ্কার আকাশ";
  if (code === 1 || code === 2) return "আংশিক মেঘলা";
  if (code === 3) return "মেঘলা আকাশ";
  if (code === 45 || code === 48) return "কুয়াশাচ্ছন্ন";
  if (code >= 51 && code <= 57) return "হালকা গুঁড়ি গুঁড়ি বৃষ্টি";
  if (code >= 61 && code <= 65) return "বৃষ্টিপাত";
  if (code >= 66 && code <= 67) return "হিমশীতল বৃষ্টি";
  if (code >= 80 && code <= 82) return "মাঝারি থেকে ভারী বৃষ্টি";
  if (code >= 95) return "বজ্রসহ বৃষ্টি";
  return "স্বাভাবিক আবহাওয়া";
}

const app = express();
app.use(express.json({ limit: "15mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Real weather proxy via Open-Meteo (no API key needed)
app.get("/api/weather", async (req, res) => {
  try {
    const cityParam =
      typeof req.query.city === "string" ? req.query.city.trim() : "";
    const latParam = req.query.lat ? Number(req.query.lat) : NaN;
    const lonParam = req.query.lon ? Number(req.query.lon) : NaN;

    let lat = 23.8103;
    let lon = 90.4125;
    let resolvedCity = "ঢাকা";
    let country = "Bangladesh";

    if (Number.isFinite(latParam) && Number.isFinite(lonParam)) {
      lat = latParam;
      lon = lonParam;
      resolvedCity = cityParam || "বর্তমান অবস্থান";
      country = "";
    } else if (cityParam) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cityParam
      )}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoData = (await geoRes.json()) as {
          results?: Array<{
            name: string;
            country?: string;
            latitude: number;
            longitude: number;
          }>;
        };
        if (geoData.results && geoData.results.length > 0) {
          lat = geoData.results[0].latitude;
          lon = geoData.results[0].longitude;
          resolvedCity = geoData.results[0].name;
          country = geoData.results[0].country || "";
        }
      }
    }

    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=5`;
    const wxRes = await fetch(wxUrl);
    if (!wxRes.ok) {
      res.status(502).json({ error: "আবহাওয়ার তথ্য পাওয়া যায়নি।" });
      return;
    }

    const data = (await wxRes.json()) as {
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        apparent_temperature: number;
        wind_speed_10m: number;
        weather_code: number;
      };
      daily?: {
        time: string[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        weather_code: number[];
      };
    };

    const current = data.current;
    const daily = data.daily;

    res.json({
      city: resolvedCity,
      country,
      lat,
      lon,
      temperature: current ? Math.round(current.temperature_2m) : null,
      feelsLike: current ? Math.round(current.apparent_temperature) : null,
      humidity: current ? Math.round(current.relative_humidity_2m) : null,
      windSpeed: current ? Math.round(current.wind_speed_10m) : null,
      conditionCode: current?.weather_code ?? 0,
      conditionText: mapWeatherCodeBn(current?.weather_code ?? 0),
      forecast: (daily?.time ?? []).map((date, idx) => ({
        date,
        max: Math.round(daily?.temperature_2m_max[idx] ?? 0),
        min: Math.round(daily?.temperature_2m_min[idx] ?? 0),
        conditionCode: daily?.weather_code[idx] ?? 0,
        conditionText: mapWeatherCodeBn(daily?.weather_code[idx] ?? 0),
      })),
    });
  } catch (err) {
    const info = formatFriendlyError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// Ultra-low-latency streaming assistant + pipelined server-side PCM TTS (SSE)
app.post("/api/assistant-stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const message =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      sendEvent({ type: "error", error: "কোনো বার্তা পাওয়া যায়নি।" });
      res.end();
      return;
    }

    const language =
      typeof req.body?.language === "string" ? req.body.language : "bn-BD";
    const localTimeIso =
      typeof req.body?.localTime === "string"
        ? req.body.localTime
        : new Date().toISOString();
    const policies: Record<string, PermissionPolicy> =
      req.body?.permissionPolicies && typeof req.body.permissionPolicies === "object"
        ? req.body.permissionPolicies
        : {};
    const customApps: CustomAppPayload[] = Array.isArray(req.body?.customApps)
      ? req.body.customApps.slice(0, 30)
      : [];
    const history: Array<{ role: "user" | "assistant"; text: string }> =
      Array.isArray(req.body?.history) ? req.body.history.slice(-4) : [];

    const wantAudio = Boolean(req.body?.wantAudio);
    const requestedVoice =
      typeof req.body?.voice === "string" ? req.body.voice : "Kore";
    const voice = VALID_VOICES.has(requestedVoice) ? requestedVoice : "Kore";

    const includeSearch = shouldEnableSearch(message);
    const includeTools = shouldIncludeTools(message, customApps);
    const useHeavyModel = includeTools || includeSearch;
    const model = useHeavyModel ? "gemini-helium" : "gemini-3.5-flash-lite";
    const tools = useHeavyModel
      ? buildAssistantTools(customApps, includeSearch)
      : undefined;
    const systemInstruction = useHeavyModel
      ? buildSystemInstruction(language, policies, customApps, localTimeIso)
      : buildCompactSystemInstruction(language, localTimeIso);

    const inputSteps: Array<Record<string, unknown>> = [];
    for (const h of history) {
      if (!h.text || typeof h.text !== "string") continue;
      const clipped = h.text.slice(0, 160);
      if (h.role === "user") {
        inputSteps.push({
          type: "user_input",
          content: [{ type: "text", text: clipped }],
        });
      } else {
        inputSteps.push({
          type: "model_output",
          content: [{ type: "text", text: clipped }],
        });
      }
    }
    inputSteps.push({
      type: "user_input",
      content: [{ type: "text", text: message }],
    });

    // Sequential in-order TTS pipeline with strict open + first-chunk timeout (zero dead silence!)
    let ttsChain: Promise<void> = Promise.resolve();
    let ttsFailed = false;
    let totalAudioChunks = 0;
    const emitTtsUnavailable = () => {
      if (ttsFailed) return;
      ttsFailed = true;
      if (totalAudioChunks === 0) {
        sendEvent({ type: "tts_unavailable" });
      }
    };
    const enqueueTts = (rawClause: string) => {
      if (!wantAudio || clientClosed || ttsFailed) return;
      const cleanClause = stripForSpeech(rawClause).slice(0, 350);
      if (!cleanClause) return;
      ttsChain = ttsChain.then(async () => {
        if (clientClosed || ttsFailed) return;
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
        }, 6500);
        let openTimer: ReturnType<typeof setTimeout> | null = null;
        try {
          const ttsStream = await Promise.race([
            openTtsStream(cleanClause, voice, language),
            new Promise<never>((_, rej) => {
              openTimer = setTimeout(
                () => rej(new Error("TTS_OPEN_TIMEOUT")),
                3500
              );
            }),
          ]);
          if (openTimer) {
            clearTimeout(openTimer);
            openTimer = null;
          }

          type TtsEvent = {
            event_type: string;
            delta?: { type?: string; data?: string };
          };
          const iter = (ttsStream as unknown as AsyncIterable<TtsEvent>)[
            Symbol.asyncIterator
          ]();

          let gotChunk = false;
          while (!clientClosed && !timedOut) {
            let chunkTimer: ReturnType<typeof setTimeout> | null = null;
            const nextRes = gotChunk
              ? await iter.next()
              : await Promise.race([
                  iter.next(),
                  new Promise<never>((_, rej) => {
                    chunkTimer = setTimeout(
                      () => rej(new Error("TTS_FIRST_CHUNK_TIMEOUT")),
                      3200
                    );
                  }),
                ]).finally(() => {
                  if (chunkTimer) clearTimeout(chunkTimer);
                });
            if (nextRes.done) break;
            const ev = nextRes.value;
            if (
              ev.event_type === "step.delta" &&
              ev.delta?.type === "audio" &&
              ev.delta.data
            ) {
              gotChunk = true;
              totalAudioChunks++;
              sendEvent({ type: "audio", data: ev.delta.data });
            }
          }
          if (!gotChunk) {
            emitTtsUnavailable();
          }
        } catch (ttsErr) {
          emitTtsUnavailable();
          const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
          if (
            msg !== "TTS_OPEN_TIMEOUT" &&
            msg !== "TTS_FIRST_CHUNK_TIMEOUT" &&
            msg !== "TTS_RATE_LIMITED" &&
            !isRateLimitError(ttsErr)
          ) {
            console.warn("[/api/assistant-stream TTS] fallback:", msg);
          }
        } finally {
          if (openTimer) clearTimeout(openTimer);
          clearTimeout(timer);
        }
      });
    };

    const requestPayload: Record<string, unknown> = {
      model,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: "minimal" },
      stream: true,
      store: false,
    };
    if (tools && tools.length > 0) {
      requestPayload.tools = tools;
    }

    const llmStream = await ai.interactions.create(requestPayload as never);

    let fullText = "";
    let clauseBuffer = "";
    let functionCalls: Array<Record<string, unknown>> = [];
    const seenUrls = new Set<string>();
    const sources: Array<{ url: string; title?: string }> = [];

    for await (const event of llmStream as unknown as AsyncIterable<{
      event_type?: string;
      delta?: {
        type?: string;
        text?: string;
        name?: string;
        arguments?: Record<string, unknown>;
        annotations?: Array<Record<string, unknown>>;
      };
      step?: Record<string, unknown>;
      interaction?: { steps?: Array<Record<string, unknown>> };
    }>) {
      if (clientClosed) break;

      if (event.event_type === "step.delta" && event.delta) {
        if (event.delta.type === "text" && event.delta.text) {
          const deltaText = event.delta.text;
          fullText += deltaText;
          clauseBuffer += deltaText;
          sendEvent({ type: "text", delta: deltaText });

          const split = splitFirstSpeakableClause(clauseBuffer);
          if (split) {
            clauseBuffer = split.rest;
            enqueueTts(split.clause);
          }
        }
        if (Array.isArray(event.delta.annotations)) {
          for (const ann of event.delta.annotations) {
            if (
              ann.type === "url_citation" &&
              typeof ann.url === "string" &&
              !seenUrls.has(ann.url)
            ) {
              seenUrls.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === "string" ? ann.title : undefined,
              });
            }
          }
        }
      } else if (
        event.event_type === "step.stop" &&
        event.step?.type === "function_call"
      ) {
        functionCalls.push(event.step);
      } else if (
        event.event_type === "step.start" &&
        event.step?.type === "model_output" &&
        Array.isArray(event.step.content)
      ) {
        for (const block of event.step.content as Array<Record<string, unknown>>) {
          if (block.type === "text" && Array.isArray(block.annotations)) {
            for (const ann of block.annotations as Array<Record<string, unknown>>) {
              if (
                ann.type === "url_citation" &&
                typeof ann.url === "string" &&
                !seenUrls.has(ann.url)
              ) {
                seenUrls.add(ann.url);
                sources.push({
                  url: ann.url,
                  title: typeof ann.title === "string" ? ann.title : undefined,
                });
              }
            }
          }
        }
      } else if (
        event.event_type === "interaction.completed" &&
        Array.isArray(event.interaction?.steps)
      ) {
        const finalCalls = event.interaction.steps.filter(
          (s) => s.type === "function_call"
        );
        if (finalCalls.length > 0) {
          functionCalls = finalCalls;
        }
        const finalSources = extractSources({ steps: event.interaction.steps });
        for (const src of finalSources) {
          if (!seenUrls.has(src.url)) {
            seenUrls.add(src.url);
            sources.push(src);
          }
        }
      }
    }

    const actions =
      functionCalls.length > 0
        ? buildActionsFromCalls(functionCalls, policies, customApps)
        : [];

    if (actions.length > 0) {
      sendEvent({ type: "actions", actions });
      if (!fullText.trim()) {
        const instantReply = buildInstantConfirmation(
          actions,
          language === "en-US"
        );
        fullText = instantReply;
        clauseBuffer = instantReply;
        sendEvent({ type: "text", delta: instantReply });
      }
    } else if (!fullText.trim()) {
      const fallbackText =
        language === "en-US"
          ? "Yes, I'm listening."
          : "জি বলুন, আমি শুনছি।";
      fullText = fallbackText;
      clauseBuffer = fallbackText;
      sendEvent({ type: "text", delta: fallbackText });
    }

    // Flush remaining text into TTS queue
    if (clauseBuffer.trim()) {
      enqueueTts(clauseBuffer.trim());
    }

    const trimmedReply = fullText.trim();
    const speechText = stripForSpeech(trimmedReply);
    sendEvent({
      type: "meta",
      reply: trimmedReply,
      speechText,
      actions,
      sources: sources.slice(0, 5),
    });

    // Wait for pipelined TTS audio chunks (tightly bounded by open + first-chunk timeouts above)
    await ttsChain;
    if (wantAudio && totalAudioChunks === 0 && !ttsFailed) {
      sendEvent({ type: "tts_unavailable" });
    }
    sendEvent({ type: "done" });
    res.end();
  } catch (err) {
    console.error(
      "[/api/assistant-stream] error:",
      err instanceof Error ? err.message : String(err)
    );
    const info = formatFriendlyError(err);
    sendEvent({ type: "error", error: info.message });
    res.end();
  }
});

// Main conversational voice assistant endpoint (non-streaming backwards-compatible)
app.post("/api/assistant", async (req, res) => {
  try {
    const message =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      res.status(400).json({ error: "কোনো বার্তা পাওয়া যায়নি।" });
      return;
    }

    const language =
      typeof req.body?.language === "string" ? req.body.language : "bn-BD";
    const localTimeIso =
      typeof req.body?.localTime === "string"
        ? req.body.localTime
        : new Date().toISOString();
    const policies: Record<string, PermissionPolicy> =
      req.body?.permissionPolicies && typeof req.body.permissionPolicies === "object"
        ? req.body.permissionPolicies
        : {};
    const customApps: CustomAppPayload[] = Array.isArray(req.body?.customApps)
      ? req.body.customApps.slice(0, 30)
      : [];
    const history: Array<{ role: "user" | "assistant"; text: string }> =
      Array.isArray(req.body?.history) ? req.body.history.slice(-4) : [];

    const includeSearch = shouldEnableSearch(message);
    const includeTools = shouldIncludeTools(message, customApps);
    const useHeavyModel = includeTools || includeSearch;
    const model = useHeavyModel ? "gemini-helium" : "gemini-3.5-flash-lite";
    const tools = useHeavyModel
      ? buildAssistantTools(customApps, includeSearch)
      : undefined;
    const systemInstruction = useHeavyModel
      ? buildSystemInstruction(language, policies, customApps, localTimeIso)
      : buildCompactSystemInstruction(language, localTimeIso);

    const inputSteps: Array<Record<string, unknown>> = [];
    for (const h of history) {
      if (!h.text || typeof h.text !== "string") continue;
      const clipped = h.text.slice(0, 160);
      if (h.role === "user") {
        inputSteps.push({
          type: "user_input",
          content: [{ type: "text", text: clipped }],
        });
      } else {
        inputSteps.push({
          type: "model_output",
          content: [{ type: "text", text: clipped }],
        });
      }
    }
    inputSteps.push({
      type: "user_input",
      content: [{ type: "text", text: message }],
    });

    const reqPayload: Record<string, unknown> = {
      model,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: "minimal" },
      store: false,
    };
    if (tools && tools.length > 0) {
      reqPayload.tools = tools;
    }

    const turn1 = await ai.interactions.create(reqPayload as never);

    const turn1Steps = (turn1.steps ?? []) as Array<Record<string, unknown>>;
    const functionCalls = turn1Steps.filter(
      (step) => step.type === "function_call"
    );

    const actions =
      functionCalls.length > 0
        ? buildActionsFromCalls(functionCalls, policies, customApps)
        : [];
    const turn1Text = extractAllText(turn1 as {
      output_text?: string;
      steps?: Array<Record<string, unknown>>;
    });

    const reply =
      actions.length > 0
        ? turn1Text || buildInstantConfirmation(actions, language === "en-US")
        : turn1Text || "জি বলুন, আমি শুনছি।";

    const sources = extractSources(
      turn1 as { steps?: Array<Record<string, unknown>> }
    );

    res.json({
      reply,
      speechText: stripForSpeech(reply),
      actions,
      sources,
    });
  } catch (err) {
    console.error(
      "[/api/assistant] error:",
      err instanceof Error ? err.message : String(err)
    );
    const info = formatFriendlyError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// Ultra-low-latency streaming raw PCM TTS (audio/l16, 24kHz mono 16-bit LE)
app.post("/api/tts-stream", async (req, res) => {
  try {
    const rawText = typeof req.body?.text === "string" ? req.body.text : "";
    const text = stripForSpeech(rawText).slice(0, 900);
    if (!text) {
      res.status(400).json({ error: "ভয়েস তৈরির জন্য কোনো লেখা পাওয়া যায়নি।" });
      return;
    }

    const requestedVoice =
      typeof req.body?.voice === "string" ? req.body.voice : "Kore";
    const voice = VALID_VOICES.has(requestedVoice) ? requestedVoice : "Kore";
    const language =
      typeof req.body?.language === "string" ? req.body.language : "bn-BD";

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Audio-Sample-Rate", "24000");

    let clientClosed = false;
    res.on("close", () => {
      if (!res.writableEnded) clientClosed = true;
    });

    if (Date.now() < ttsRateLimitUntil) {
      res.status(429).json({
        error: "ভয়েস সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে।",
        rateLimited: true,
        fallback: "browser",
      });
      return;
    }

    const stream = await openTtsStream(text, voice, language);

    for await (const event of stream as unknown as AsyncIterable<{
      event_type: string;
      delta?: { type?: string; data?: string };
    }>) {
      if (clientClosed) break;
      if (
        event.event_type === "step.delta" &&
        event.delta?.type === "audio" &&
        event.delta.data
      ) {
        res.write(Buffer.from(event.delta.data, "base64"));
      }
    }
    res.end();
  } catch (err) {
    const rateLimited =
      isRateLimitError(err) ||
      (err instanceof Error && err.message === "TTS_RATE_LIMITED");
    if (rateLimited) {
      markTtsRateLimited(err);
      if (!res.headersSent) {
        res.status(429).json({
          error: "ভয়েস সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে।",
          rateLimited: true,
          fallback: "browser",
        });
      } else {
        res.end();
      }
      return;
    }
    console.warn("[/api/tts-stream] fallback:", err instanceof Error ? err.message : String(err));
    if (!res.headersSent) {
      const info = formatFriendlyError(err);
      res.status(info.status).json({ error: info.message, fallback: "browser" });
    } else {
      res.end();
    }
  }
});

// High-quality human-like WAV TTS endpoint using gemini-3.8-flash-lite-tts (v1beta)
app.post("/api/tts", async (req, res) => {
  try {
    const rawText = typeof req.body?.text === "string" ? req.body.text : "";
    const text = stripForSpeech(rawText).slice(0, 900);
    if (!text) {
      res.status(400).json({ error: "ভয়েস তৈরির জন্য কোনো লেখা পাওয়া যায়নি।" });
      return;
    }

    if (Date.now() < ttsRateLimitUntil) {
      res.status(429).json({
        error: "ভয়েস সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে।",
        rateLimited: true,
        fallback: "browser",
      });
      return;
    }

    const requestedVoice =
      typeof req.body?.voice === "string" ? req.body.voice : "Kore";
    const voice = VALID_VOICES.has(requestedVoice) ? requestedVoice : "Kore";
    const language =
      typeof req.body?.language === "string" ? req.body.language : "bn-BD";

    const style = buildVoiceStyle(voice, language);
    const inputPayload = [
      {
        type: "text",
        text,
        annotations: [{ type: "speech_metadata", style }],
      },
    ] as never;

    const callTts = (withLang: boolean) => {
      const sdkPromise = audioAi.interactions.create({
        model: TTS_MODEL,
        input: inputPayload,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [withLang ? { language, voice } : { voice }],
        } as never,
        store: false,
      });
      sdkPromise.catch((lateErr) => {
        if (isRateLimitError(lateErr)) {
          markTtsRateLimited(lateErr);
        }
      });
      let t: ReturnType<typeof setTimeout> | null = null;
      return Promise.race([
        sdkPromise,
        new Promise<never>((_, rej) => {
          t = setTimeout(() => rej(new Error("TTS_TIMEOUT")), 4500);
        }),
      ]).finally(() => {
        if (t) clearTimeout(t);
      });
    };

    let interaction;
    if (ttsLanguageSupport.get(language) !== false) {
      try {
        interaction = await callTts(true);
        ttsLanguageSupport.set(language, true);
      } catch (err) {
        if (isRateLimitError(err)) {
          markTtsRateLimited(err);
          throw err;
        }
        if (isTimeoutError(err)) {
          throw err;
        }
        ttsLanguageSupport.set(language, false);
        interaction = await callTts(false);
      }
    } else {
      interaction = await callTts(false);
    }

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "ভয়েস অডিও তৈরি করা যায়নি।", fallback: "browser" });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
    });
  } catch (err) {
    if (isRateLimitError(err)) {
      markTtsRateLimited(err);
      res.status(429).json({
        error: "ভয়েস সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে।",
        rateLimited: true,
        fallback: "browser",
      });
      return;
    }
    console.warn("[/api/tts] fallback:", err instanceof Error ? err.message : String(err));
    const info = formatFriendlyError(err);
    res.status(info.status).json({ error: info.message, fallback: "browser" });
  }
});

// High-accuracy audio transcription endpoint using gemini-3.5-transcribe (v1beta)
app.post("/api/transcribe", async (req, res) => {
  try {
    const audioBase64 =
      typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
    const mimeType =
      typeof req.body?.mimeType === "string"
        ? req.body.mimeType.split(";")[0].trim()
        : "audio/webm";
    const language =
      typeof req.body?.language === "string" ? req.body.language : "bn-BD";

    if (!audioBase64) {
      res.status(400).json({ error: "অডিও ডেটা পাওয়া যায়নি।" });
      return;
    }

    const promptText =
      language === "en-US"
        ? "Transcribe the spoken words accurately in plain text only. Do not add commentary."
        : "এই অডিওতে যা বলা হয়েছে তা হুবহু বাংলায় (বা যে ভাষায় বলা হয়েছে) শুধু মূল কথাটি লিখুন। কোনো বাড়তি ব্যাখ্যা দেবেন না।";

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: mimeType || "audio/webm",
        },
        {
          type: "text",
          text: promptText,
        },
      ] as never,
      store: false,
    });

    const text = (interaction.output_text || "").trim();
    res.json({ text });
  } catch (err) {
    console.error(
      "[/api/transcribe] error:",
      err instanceof Error ? err.message : String(err)
    );
    const info = formatFriendlyError(err);
    res.status(info.status).json({ error: info.message });
  }
});

async function start() {
  if (!isProduction) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kontho server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
