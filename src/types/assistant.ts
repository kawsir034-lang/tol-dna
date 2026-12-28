export type PermissionPolicy = "allow" | "ask" | "block";

export type DevicePlatform = "android" | "ios" | "desktop";

export type DeepLinkMode = "auto" | "web" | "scheme" | "intent";

export type AppCategory =
  | "builtin"
  | "social"
  | "media"
  | "communication"
  | "productivity"
  | "system"
  | "custom";

export type BuiltInViewId =
  | "home"
  | "apps"
  | "permissions"
  | "notes"
  | "tasks"
  | "calendar"
  | "calculator"
  | "clock"
  | "weather"
  | "contacts"
  | "compose"
  | "settings";

export type AssistantVoice = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type HardwarePermissionName =
  | "microphone"
  | "notifications"
  | "geolocation"
  | "clipboard"
  | "camera";

export type HardwarePermissionState =
  | "granted"
  | "denied"
  | "prompt"
  | "unsupported";

export interface AppDefinition {
  id: string;
  name: string;
  bnName: string;
  description: string;
  category: AppCategory;
  isBuiltIn: boolean;
  builtInView?: BuiltInViewId;
  defaultPolicy: PermissionPolicy;
  scopes: string[];
  keywords: string[];
  webUrl?: string;
  nativeScheme?: string;
  androidPackage?: string;
  isCustom?: boolean;
  accentColor: string;
}

export interface CustomAppInput {
  id: string;
  name: string;
  bnName: string;
  keywords: string[];
  webUrl: string;
  nativeScheme?: string;
  androidPackage?: string;
  policy: PermissionPolicy;
}

export interface AssistantAction {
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

export interface DeepLinkBundle {
  primaryUrl: string;
  webUrl: string;
  schemeUrl: string | null;
  intentUrl: string | null;
  platform: DevicePlatform;
  modeUsed: DeepLinkMode;
}

export interface PendingActionCard {
  id: string;
  action: AssistantAction;
  status: "pending" | "approved" | "denied" | "executed" | "blocked";
  deepLink: DeepLinkBundle | null;
  isBuiltIn: boolean;
  summaryText: string;
  createdAt: string;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  speechText?: string;
  timestamp: string;
  actions?: PendingActionCard[];
  sources?: SourceCitation[];
  error?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  appId: string;
  appName: string;
  actionType: string;
  decision: "auto_allowed" | "approved_once" | "approved_always" | "denied" | "blocked" | "launched";
  uri?: string;
  detail: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  dueTime?: string;
  completed: boolean;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  notes?: string;
}

export interface ContactItem {
  id: string;
  name: string;
  phone: string;
}

export interface CalcHistoryItem {
  id: string;
  expression: string;
  result: string;
  timestamp: string;
}

export interface DraftComposeState {
  platform: "whatsapp" | "sms" | "gmail";
  recipient: string;
  subject: string;
  message: string;
}

export interface TimerPresetRequest {
  minutes: number;
  seconds: number;
  label: string;
  triggerId: number;
}

export interface AssistantSettings {
  voice: AssistantVoice;
  autoSpeak: boolean;
  handsFreeMode: boolean;
  language: "bn-BD" | "en-US";
  listenEngine: "browser" | "gemini";
  ttsMode: "stream" | "browser";
  deepLinkMode: DeepLinkMode;
  theme: "dark" | "light";
  speechRate: number; // 0.7 - 1.5
  voiceVolume: number; // 0.2 - 1.0
  listenPauseMs: number; // 600 - 2500
}

export interface WeatherData {
  city: string;
  country: string;
  lat: number;
  lon: number;
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  windSpeed: number | null;
  conditionCode: number;
  conditionText: string;
  forecast: Array<{
    date: string;
    max: number;
    min: number;
    conditionCode: number;
    conditionText: string;
  }>;
}
