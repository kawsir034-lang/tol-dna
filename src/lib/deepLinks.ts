import type {
  AppDefinition,
  DeepLinkBundle,
  DeepLinkMode,
  DevicePlatform,
} from "../types/assistant";

export function detectPlatform(): DevicePlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "android";
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  return "desktop";
}

function cleanPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, "");
}

function buildAndroidIntent(
  scheme: string,
  hostAndPath: string,
  pkg: string,
  fallbackUrl: string
): string {
  const cleanScheme = scheme.replace(/:\/\/$/, "").replace(/:$/, "");
  return `intent://${hostAndPath}#Intent;scheme=${cleanScheme};package=${pkg};S.browser_fallback_url=${encodeURIComponent(
    fallbackUrl
  )};end`;
}

export interface DeepLinkParams {
  query?: string;
  target?: string;
  subject?: string;
  message?: string;
}

export function buildDeepLink(
  app: AppDefinition,
  params: DeepLinkParams = {},
  preferredMode: DeepLinkMode = "auto"
): DeepLinkBundle {
  const platform = detectPlatform();
  const query = (params.query || "").trim();
  const target = (params.target || "").trim();
  const subject = (params.subject || "").trim();
  const message = (params.message || "").trim();

  let webUrl = app.webUrl || "https://www.google.com";
  let schemeUrl: string | null = app.nativeScheme || null;
  let intentUrl: string | null = null;

  switch (app.id) {
    case "youtube": {
      if (query) {
        webUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
          query
        )}`;
        schemeUrl = `youtube://results?search_query=${encodeURIComponent(query)}`;
        intentUrl = buildAndroidIntent(
          "youtube",
          `results?search_query=${encodeURIComponent(query)}`,
          "com.google.android.youtube",
          webUrl
        );
      } else {
        webUrl = "https://www.youtube.com";
        schemeUrl = "youtube://";
        intentUrl = buildAndroidIntent(
          "youtube",
          "",
          "com.google.android.youtube",
          webUrl
        );
      }
      break;
    }

    case "whatsapp": {
      const phone = cleanPhone(target);
      if (phone || message) {
        const qp = new URLSearchParams();
        if (phone) qp.set("phone", phone);
        if (message) qp.set("text", message);
        webUrl = phone
          ? `https://wa.me/${phone.replace(/^\+/, "")}${
              message ? `?text=${encodeURIComponent(message)}` : ""
            }`
          : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
        schemeUrl = `whatsapp://send?${qp.toString()}`;
        intentUrl = buildAndroidIntent(
          "whatsapp",
          `send?${qp.toString()}`,
          "com.whatsapp",
          webUrl
        );
      } else {
        webUrl = "https://web.whatsapp.com";
        schemeUrl = "whatsapp://";
        intentUrl = buildAndroidIntent("whatsapp", "", "com.whatsapp", webUrl);
      }
      break;
    }

    case "facebook": {
      if (query) {
        webUrl = `https://www.facebook.com/search/top?q=${encodeURIComponent(
          query
        )}`;
        schemeUrl = `fb://search/?q=${encodeURIComponent(query)}`;
        intentUrl = buildAndroidIntent(
          "fb",
          `search/?q=${encodeURIComponent(query)}`,
          "com.facebook.katana",
          webUrl
        );
      } else {
        webUrl = "https://www.facebook.com";
        schemeUrl = "fb://feed";
        intentUrl = buildAndroidIntent(
          "fb",
          "feed",
          "com.facebook.katana",
          webUrl
        );
      }
      break;
    }

    case "messenger": {
      webUrl = "https://www.messenger.com";
      schemeUrl = "fb-messenger://threads";
      intentUrl = buildAndroidIntent(
        "fb-messenger",
        "threads",
        "com.facebook.orca",
        webUrl
      );
      break;
    }

    case "gmail": {
      const to = target.includes("@") ? target : "";
      if (to || subject || message) {
        const webParams = new URLSearchParams({ view: "cm", fs: "1" });
        if (to) webParams.set("to", to);
        if (subject) webParams.set("su", subject);
        if (message) webParams.set("body", message);
        webUrl = `https://mail.google.com/mail/?${webParams.toString()}`;

        const mailParams = new URLSearchParams();
        if (subject) mailParams.set("subject", subject);
        if (message) mailParams.set("body", message);
        const mailQs = mailParams.toString();
        schemeUrl = `mailto:${encodeURIComponent(to)}${mailQs ? `?${mailQs}` : ""}`;
        intentUrl = buildAndroidIntent(
          "googlegmail",
          `co?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(
            subject
          )}&body=${encodeURIComponent(message)}`,
          "com.google.android.gm",
          webUrl
        );
      } else {
        webUrl = "https://mail.google.com";
        schemeUrl = "googlegmail://";
        intentUrl = buildAndroidIntent(
          "googlegmail",
          "",
          "com.google.android.gm",
          webUrl
        );
      }
      break;
    }

    case "maps": {
      const dest = query || target;
      if (dest) {
        webUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          dest
        )}`;
        schemeUrl = `comgooglemaps://?q=${encodeURIComponent(dest)}`;
        intentUrl = buildAndroidIntent(
          "geo",
          `0,0?q=${encodeURIComponent(dest)}`,
          "com.google.android.apps.maps",
          webUrl
        );
      } else {
        webUrl = "https://www.google.com/maps";
        schemeUrl = "comgooglemaps://";
        intentUrl = buildAndroidIntent(
          "geo",
          "0,0",
          "com.google.android.apps.maps",
          webUrl
        );
      }
      break;
    }

    case "spotify": {
      if (query) {
        webUrl = `https://open.spotify.com/search/${encodeURIComponent(query)}`;
        schemeUrl = `spotify:search:${encodeURIComponent(query)}`;
        intentUrl = buildAndroidIntent(
          "spotify",
          `search/${encodeURIComponent(query)}`,
          "com.spotify.music",
          webUrl
        );
      } else {
        webUrl = "https://open.spotify.com";
        schemeUrl = "spotify:";
        intentUrl = buildAndroidIntent("spotify", "", "com.spotify.music", webUrl);
      }
      break;
    }

    case "telegram": {
      webUrl = "https://web.telegram.org";
      schemeUrl = "tg://";
      intentUrl = buildAndroidIntent("tg", "", "org.telegram.messenger", webUrl);
      break;
    }

    case "instagram": {
      webUrl = "https://www.instagram.com";
      schemeUrl = "instagram://app";
      intentUrl = buildAndroidIntent(
        "instagram",
        "app",
        "com.instagram.android",
        webUrl
      );
      break;
    }

    case "phone": {
      const phone = cleanPhone(target || query);
      webUrl = phone ? `tel:${phone}` : "tel:";
      schemeUrl = webUrl;
      intentUrl = phone
        ? `intent:${phone}#Intent;action=android.intent.action.DIAL;scheme=tel;end`
        : null;
      break;
    }

    case "sms": {
      const phone = cleanPhone(target);
      const bodyPart = message ? `?body=${encodeURIComponent(message)}` : "";
      webUrl = `sms:${phone}${bodyPart}`;
      schemeUrl = webUrl;
      intentUrl = null;
      break;
    }

    case "chrome": {
      if (query) {
        webUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
        schemeUrl = `googlechrome://www.google.com/search?q=${encodeURIComponent(
          query
        )}`;
      } else {
        webUrl = "https://www.google.com";
        schemeUrl = "googlechrome://";
      }
      intentUrl = buildAndroidIntent(
        "googlechrome",
        query ? `navigate?url=${encodeURIComponent(webUrl)}` : "",
        "com.android.chrome",
        webUrl
      );
      break;
    }

    case "playstore": {
      if (query) {
        webUrl = `https://play.google.com/store/search?q=${encodeURIComponent(
          query
        )}&c=apps`;
        schemeUrl = `market://search?q=${encodeURIComponent(query)}&c=apps`;
        intentUrl = buildAndroidIntent(
          "market",
          `search?q=${encodeURIComponent(query)}&c=apps`,
          "com.android.vending",
          webUrl
        );
      } else {
        webUrl = "https://play.google.com/store";
        schemeUrl = "market://";
        intentUrl = buildAndroidIntent(
          "market",
          "",
          "com.android.vending",
          webUrl
        );
      }
      break;
    }

    default: {
      // Custom apps or standard apps with package/scheme
      if (app.webUrl) {
        webUrl = query
          ? `${app.webUrl}${app.webUrl.includes("?") ? "&" : "?"}q=${encodeURIComponent(
              query
            )}`
          : app.webUrl;
      }
      if (app.nativeScheme) {
        schemeUrl = app.nativeScheme;
        if (app.androidPackage) {
          intentUrl = buildAndroidIntent(
            app.nativeScheme,
            query ? `?q=${encodeURIComponent(query)}` : "",
            app.androidPackage,
            webUrl
          );
        }
      }
      break;
    }
  }

  let primaryUrl = webUrl;
  if (preferredMode === "web") {
    primaryUrl = webUrl;
  } else if (preferredMode === "scheme" && schemeUrl) {
    primaryUrl = schemeUrl;
  } else if (preferredMode === "intent" && intentUrl) {
    primaryUrl = intentUrl;
  } else if (preferredMode === "auto") {
    // On mobile Android/iOS, prefer native intent/scheme for direct app control; on desktop use universal web URL
    if (platform === "android" && intentUrl) {
      primaryUrl = intentUrl;
    } else if (platform === "ios" && schemeUrl) {
      primaryUrl = schemeUrl;
    } else {
      primaryUrl = webUrl;
    }
  }

  return {
    primaryUrl,
    webUrl,
    schemeUrl,
    intentUrl,
    platform,
    modeUsed: preferredMode,
  };
}
