import type {
  AppDefinition,
  AuditLogEntry,
  HardwarePermissionName,
  HardwarePermissionState,
  PermissionPolicy,
} from "../types/assistant";

export function buildDefaultPolicies(
  apps: AppDefinition[]
): Record<string, PermissionPolicy> {
  const map: Record<string, PermissionPolicy> = {};
  for (const app of apps) {
    map[app.id] = app.defaultPolicy;
  }
  return map;
}

export function policyLabelBn(policy: PermissionPolicy): string {
  switch (policy) {
    case "allow":
      return "সরাসরি অনুমতি";
    case "ask":
      return "আগে জিজ্ঞেস করবে";
    case "block":
      return "বন্ধ";
  }
}

export function decisionLabelBn(decision: AuditLogEntry["decision"]): string {
  switch (decision) {
    case "auto_allowed":
      return "স্বয়ংক্রিয়ভাবে অনুমোদিত";
    case "approved_once":
      return "একবার অনুমোদিত";
    case "approved_always":
      return "সবসময় অনুমোদিত";
    case "denied":
      return "প্রত্যাখ্যাত";
    case "blocked":
      return "নীতি দ্বারা বন্ধ";
    case "launched":
      return "ডিপ-লিংক চালু হয়েছে";
  }
}

export async function queryHardwarePermissions(): Promise<
  Record<HardwarePermissionName, HardwarePermissionState>
> {
  const states: Record<HardwarePermissionName, HardwarePermissionState> = {
    microphone: "prompt",
    notifications: "prompt",
    geolocation: "prompt",
    clipboard: "prompt",
    camera: "prompt",
  };

  if (typeof window === "undefined") return states;

  // Notifications
  if ("Notification" in window) {
    states.notifications =
      Notification.permission === "default"
        ? "prompt"
        : Notification.permission;
  } else {
    states.notifications = "unsupported";
  }

  // Permissions API queries (safe per-browser try/catch)
  if ("permissions" in navigator && navigator.permissions?.query) {
    const queryOne = async (
      name: string,
      target: HardwarePermissionName
    ) => {
      try {
        const res = await navigator.permissions.query({
          name: name as PermissionName,
        });
        states[target] = res.state as HardwarePermissionState;
      } catch {
        // Leave as prompt when browser does not expose query name
      }
    };

    await Promise.all([
      queryOne("microphone", "microphone"),
      queryOne("geolocation", "geolocation"),
      queryOne("camera", "camera"),
      queryOne("clipboard-write", "clipboard"),
    ]);
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    states.microphone = "unsupported";
    states.camera = "unsupported";
  }
  if (!("geolocation" in navigator)) {
    states.geolocation = "unsupported";
  }
  if (!navigator.clipboard) {
    states.clipboard = "unsupported";
  }

  return states;
}

export async function requestHardwarePermission(
  name: HardwarePermissionName
): Promise<HardwarePermissionState> {
  if (typeof window === "undefined") return "unsupported";

  try {
    if (name === "microphone") {
      if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return "granted";
    }
    if (name === "camera") {
      if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      return "granted";
    }
    if (name === "notifications") {
      if (!("Notification" in window)) return "unsupported";
      const res = await Notification.requestPermission();
      return res === "default" ? "prompt" : res;
    }
    if (name === "geolocation") {
      if (!("geolocation" in navigator)) return "unsupported";
      await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 8000,
        });
      });
      return "granted";
    }
    if (name === "clipboard") {
      if (!navigator.clipboard?.writeText) return "unsupported";
      await navigator.clipboard.writeText("কণ্ঠ অ্যাসিস্ট্যান্ট সংযুক্ত");
      return "granted";
    }
  } catch {
    return "denied";
  }

  return "prompt";
}

export function createAuditEntry(
  appId: string,
  appName: string,
  actionType: string,
  decision: AuditLogEntry["decision"],
  detail: string,
  uri?: string
): AuditLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    appId,
    appName,
    actionType,
    decision,
    detail,
    uri,
  };
}
