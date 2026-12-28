import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  AppDefinition,
  AssistantSettings,
  AuditLogEntry,
  DeepLinkMode,
  HardwarePermissionName,
  HardwarePermissionState,
  PermissionPolicy,
} from "../types/assistant";
import { buildDeepLink, detectPlatform } from "../lib/deepLinks";
import { decisionLabelBn, policyLabelBn } from "../lib/permissions";
import { AppIcon } from "./AppIcon";

interface PermissionsViewProps {
  allApps: AppDefinition[];
  policies: Record<string, PermissionPolicy>;
  hardwarePermissions: Record<HardwarePermissionName, HardwarePermissionState>;
  auditLogs: AuditLogEntry[];
  settings: AssistantSettings;
  onSetPolicy: (appId: string, policy: PermissionPolicy) => void;
  onResetPolicies: () => void;
  onRequestHardware: (name: HardwarePermissionName) => void;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onClearLogs: () => void;
  onLogLaunch: (app: AppDefinition, uri: string) => void;
}

const HARDWARE_ITEMS: Array<{
  name: HardwarePermissionName;
  title: string;
  desc: string;
}> = [
  {
    name: "microphone",
    title: "মাইক্রোফোন",
    desc: "সরাসরি আপনার কথা শুনে তাৎক্ষণিক উত্তর দেওয়ার জন্য প্রয়োজন।",
  },
  {
    name: "notifications",
    title: "নোটিফিকেশন",
    desc: "টাইমার শেষ হলে বা রিমাইন্ডারের সময় হলে সতর্ক করার জন্য।",
  },
  {
    name: "geolocation",
    title: "লোকেশন",
    desc: "আপনার বর্তমান এলাকার আবহাওয়া ও গুগল ম্যাপস দিকনির্দেশনার জন্য।",
  },
  {
    name: "clipboard",
    title: "ক্লিপবোর্ড",
    desc: "উত্তর ও তৈরি করা ডিপ-লিংক URI এক ক্লিকে কপি করার জন্য।",
  },
  {
    name: "camera",
    title: "ক্যামেরা",
    desc: "ডিভাইস ক্যামেরা অনুমতির অবস্থা যাচাই করার জন্য।",
  },
];

function hardwareStateText(state: HardwarePermissionState): string {
  switch (state) {
    case "granted":
      return "অনুমোদিত";
    case "denied":
      return "বাতিল";
    case "prompt":
      return "জিজ্ঞেস করবে";
    case "unsupported":
      return "সমর্থিত নয়";
  }
}

export function PermissionsView({
  allApps,
  policies,
  hardwarePermissions,
  auditLogs,
  settings,
  onSetPolicy,
  onResetPolicies,
  onRequestHardware,
  onUpdateSettings,
  onClearLogs,
  onLogLaunch,
}: PermissionsViewProps) {
  const [search, setSearch] = useState("");
  const [filterPolicy, setFilterPolicy] = useState<"all" | PermissionPolicy>(
    "all"
  );
  const [testAppId, setTestAppId] = useState("youtube");
  const [testQuery, setTestQuery] = useState("Bangla music");
  const [testTarget, setTestTarget] = useState("");
  const [testMessage, setTestMessage] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const platform = detectPlatform();

  const filteredApps = useMemo(() => {
    return allApps.filter((app) => {
      const current = policies[app.id] || app.defaultPolicy;
      if (filterPolicy !== "all" && current !== filterPolicy) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        app.name.toLowerCase().includes(q) ||
        app.bnName.toLowerCase().includes(q) ||
        app.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [allApps, policies, filterPolicy, search]);

  const externalApps = useMemo(
    () => allApps.filter((a) => !a.isBuiltIn || a.webUrl),
    [allApps]
  );

  const testApp =
    externalApps.find((a) => a.id === testAppId) || externalApps[0];

  const previewLink = testApp
    ? buildDeepLink(
        testApp,
        { query: testQuery, target: testTarget, message: testMessage },
        settings.deepLinkMode
      )
    : null;

  const copyUri = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const allowCount = allApps.filter(
    (a) => (policies[a.id] || a.defaultPolicy) === "allow"
  ).length;
  const askCount = allApps.filter(
    (a) => (policies[a.id] || a.defaultPolicy) === "ask"
  ).length;
  const blockCount = allApps.filter(
    (a) => (policies[a.id] || a.defaultPolicy) === "block"
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 pb-8">
      {/* Intro & Summary */}
      <section className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 dark:border-white/[0.08] md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            অনুমতি ও ডিপ-লিংক কেন্দ্র
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            কণ্ঠ কোন অ্যাপ সরাসরি খুলবে, কোনটিতে আগে জিজ্ঞেস করবে এবং কোন ডিভাইস অনুমতি ব্যবহার করবে তা নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-slate-300">
          <span>
            সরাসরি: <strong className="font-mono">{allowCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            জিজ্ঞেস করবে: <strong className="font-mono">{askCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            বন্ধ: <strong className="font-mono">{blockCount}</strong>
          </span>
        </div>
      </section>

      {/* Hardware Permissions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck size={18} className="text-blue-600 dark:text-blue-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            ডিভাইস ও ব্রাউজার অনুমতি
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HARDWARE_ITEMS.map((item) => {
            const st = hardwarePermissions[item.name];
            return (
              <div
                key={item.name}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-white/[0.08]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    <span
                      className={`text-xs font-medium ${
                        st === "granted"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : st === "denied"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {hardwareStateText(st)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={st === "unsupported"}
                  onClick={() => onRequestHardware(item.name)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
                >
                  {st === "granted" ? "পুনরায় যাচাই করুন" : "অনুমতি চান"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Deep-Link Engine Config & Live Tester */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              ডিপ-লিংক রাউটিং ও লাইভ পরীক্ষক
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              শনাক্তকৃত প্ল্যাটফর্ম: <span className="font-mono uppercase">{platform}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/[0.06]">
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "web", label: "Web URL" },
                { id: "scheme", label: "Scheme" },
                { id: "intent", label: "Android Intent" },
              ] as Array<{ id: DeepLinkMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ deepLinkMode: opt.id })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.deepLinkMode === opt.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-[#1F2532] dark:text-slate-50"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                লক্ষ্য অ্যাপ
              </label>
              <select
                value={testAppId}
                onChange={(e) => setTestAppId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
              >
                {externalApps.map((app) => (
                  <option
                    key={app.id}
                    value={app.id}
                    className="bg-white text-slate-900 dark:bg-[#141820] dark:text-slate-100"
                  >
                    {app.bnName} ({app.name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                সার্চ কোয়েরি / স্থান
              </label>
              <input
                type="text"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="যেমন: Dhaka, Bangla song"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                ফোন নম্বর বা ইমেইল
              </label>
              <input
                type="text"
                value={testTarget}
                onChange={(e) => setTestTarget(e.target.value)}
                placeholder="+88017... বা email@example.com"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                বার্তা (WhatsApp/SMS/Gmail)
              </label>
              <input
                type="text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="হ্যালো, কেমন আছেন?"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
              />
            </div>
          </div>

          {previewLink && testApp && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.08] dark:bg-[#0C0F14]">
              {[
                { label: "Web Fallback URL", value: previewLink.webUrl, key: "web" },
                {
                  label: "Native App Scheme",
                  value: previewLink.schemeUrl || "প্রযোজ্য নয়",
                  key: "scheme",
                },
                {
                  label: "Android Intent URI",
                  value: previewLink.intentUrl || "প্রযোজ্য নয়",
                  key: "intent",
                },
              ].map((row) => (
                <div key={row.key} className="min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span>{row.label}</span>
                    {row.value !== "প্রযোজ্য নয়" && (
                      <button
                        type="button"
                        onClick={() => copyUri(row.key, row.value)}
                        className="flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {copiedKey === row.key ? (
                          <Check size={12} />
                        ) : (
                          <Copy size={12} />
                        )}
                        কপি
                      </button>
                    )}
                  </div>
                  <code className="mt-0.5 block truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                    {row.value}
                  </code>
                </div>
              ))}

              <div className="mt-1 flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                <a
                  href={previewLink.primaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onLogLaunch(testApp, previewLink.primaryUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                >
                  ডিপ-লিংক পরীক্ষা করুন
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Per-App Permission Policies Table */}
      <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 dark:border-white/[0.08] md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              অ্যাপভিত্তিক অনুমতি নীতি
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ভয়েস নির্দেশে প্রতিটি অ্যাপ কীভাবে সাড়া দেবে তা নির্ধারণ করুন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="অ্যাপ খুঁজুন..."
                className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
              />
            </div>

            <select
              value={filterPolicy}
              onChange={(e) =>
                setFilterPolicy(e.target.value as "all" | PermissionPolicy)
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
            >
              <option value="all">সব নীতি</option>
              <option value="allow">সরাসরি</option>
              <option value="ask">জিজ্ঞেস করবে</option>
              <option value="block">বন্ধ</option>
            </select>

            <button
              type="button"
              onClick={onResetPolicies}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05] whitespace-nowrap"
            >
              <RotateCcw size={13} />
              রিসেট
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">অ্যাপ</th>
                <th className="px-5 py-3 font-medium">ধরন ও স্কোপ</th>
                <th className="px-5 py-3 font-medium">স্কিম / মাধ্যম</th>
                <th className="px-5 py-3 text-right font-medium">অনুমতি নীতি</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {filteredApps.map((app) => {
                const current = policies[app.id] || app.defaultPolicy;
                return (
                  <tr
                    key={app.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-white/[0.07] dark:text-slate-200">
                          <AppIcon appId={app.id} size={16} />
                        </div>
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {app.bnName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {app.name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {app.scopes.join(" · ")}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {app.isBuiltIn
                        ? "internal://"
                        : app.nativeScheme || "https://"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-white/[0.06]">
                        {(["allow", "ask", "block"] as PermissionPolicy[]).map(
                          (pol) => (
                            <button
                              key={pol}
                              type="button"
                              onClick={() => onSetPolicy(app.id, pol)}
                              title={policyLabelBn(pol)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                current === pol
                                  ? pol === "allow"
                                    ? "bg-emerald-600 text-white"
                                    : pol === "ask"
                                    ? "bg-amber-600 text-white"
                                    : "bg-rose-600 text-white"
                                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                              }`}
                            >
                              {pol === "allow"
                                ? "সরাসরি"
                                : pol === "ask"
                                ? "জিজ্ঞেস"
                                : "বন্ধ"}
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Access Audit Log */}
      <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#141820]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              অ্যাক্সেস ও ডিপ-লিংক লগ
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              সকল অনুমতি যাচাই ও অ্যাপ খোলার ইতিহাস
            </p>
          </div>
          {auditLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-white/[0.1] dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <Trash2 size={13} />
              লগ মুছুন
            </button>
          )}
        </div>

        {auditLogs.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            এখনো কোনো অ্যাপ অ্যাক্সেস লগ নেই। ভয়েস নির্দেশ দিয়ে কোনো অ্যাপ খুললে এখানে তার পূর্ণ বিবরণ দেখাবে।
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
            {auditLogs.slice(0, 30).map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 px-5 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {log.appName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        log.decision === "denied" || log.decision === "blocked"
                          ? "text-rose-600 dark:text-rose-400"
                          : log.decision === "launched" ||
                            log.decision === "auto_allowed" ||
                            log.decision === "approved_always"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-blue-600 dark:text-blue-400"
                      }
                    >
                      {decisionLabelBn(log.decision)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400">
                    {log.detail}
                    {log.uri ? ` · ${log.uri}` : ""}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-slate-400">
                  {new Date(log.timestamp).toLocaleTimeString("bn-BD", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
