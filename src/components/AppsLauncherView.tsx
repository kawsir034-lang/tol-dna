import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  AppCategory,
  AppDefinition,
  BuiltInViewId,
  CustomAppInput,
  DeepLinkMode,
  PermissionPolicy,
} from "../types/assistant";
import { buildDeepLink } from "../lib/deepLinks";
import { policyLabelBn } from "../lib/permissions";
import { AppIcon } from "./AppIcon";

interface AppsLauncherViewProps {
  allApps: AppDefinition[];
  policies: Record<string, PermissionPolicy>;
  deepLinkMode: DeepLinkMode;
  onOpenBuiltIn: (view: BuiltInViewId) => void;
  onLogLaunch: (app: AppDefinition, uri: string) => void;
  onAddCustomApp: (app: CustomAppInput) => void;
  onDeleteCustomApp: (appId: string) => void;
}

const CATEGORIES: Array<{ id: "all" | AppCategory; label: string }> = [
  { id: "all", label: "সব অ্যাপ" },
  { id: "builtin", label: "বিল্ট-ইন" },
  { id: "communication", label: "যোগাযোগ" },
  { id: "media", label: "মিডিয়া" },
  { id: "social", label: "সোশ্যাল" },
  { id: "productivity", label: "প্রোডাক্টিভিটি" },
  { id: "system", label: "সিস্টেম" },
  { id: "custom", label: "কাস্টম" },
];

export function AppsLauncherView({
  allApps,
  policies,
  deepLinkMode,
  onOpenBuiltIn,
  onLogLaunch,
  onAddCustomApp,
  onDeleteCustomApp,
}: AppsLauncherViewProps) {
  const [category, setCategory] = useState<"all" | AppCategory>("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [formName, setFormName] = useState("");
  const [formBnName, setFormBnName] = useState("");
  const [formWebUrl, setFormWebUrl] = useState("");
  const [formScheme, setFormScheme] = useState("");
  const [formPkg, setFormPkg] = useState("");
  const [formKeywords, setFormKeywords] = useState("");
  const [formPolicy, setFormPolicy] = useState<PermissionPolicy>("ask");
  const [formError, setFormError] = useState("");

  const filtered = useMemo(() => {
    return allApps.filter((app) => {
      if (category !== "all" && app.category !== category) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        app.name.toLowerCase().includes(q) ||
        app.bnName.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        app.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [allApps, category, search]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = formName.trim();
    const url = formWebUrl.trim();
    if (!name || !url) {
      setFormError("অ্যাপের নাম এবং ওয়েব URL অবশ্যই দিতে হবে।");
      return;
    }
    const normalizedUrl =
      url.startsWith("http://") ||
      url.startsWith("https://") ||
      url.includes("://")
        ? url
        : `https://${url}`;

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const id = slug ? `custom_${slug}` : `custom_${Date.now()}`;

    onAddCustomApp({
      id,
      name,
      bnName: formBnName.trim() || name,
      webUrl: normalizedUrl,
      nativeScheme: formScheme.trim() || undefined,
      androidPackage: formPkg.trim() || undefined,
      keywords: formKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
      policy: formPolicy,
    });

    setFormName("");
    setFormBnName("");
    setFormWebUrl("");
    setFormScheme("");
    setFormPkg("");
    setFormKeywords("");
    setFormPolicy("ask");
    setFormError("");
    setModalOpen(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 pb-8">
      {/* Header Row */}
      <section className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 dark:border-white/[0.08] md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            সকল অ্যাপ ও ডিপ-লিংক
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            বিল্ট-ইন অ্যাপগুলো সরাসরি এই উইন্ডোতেই খোলে এবং বাহ্যিক অ্যাপগুলো নিরাপদ ডিপ-লিংকের মাধ্যমে চালু হয়।
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 md:self-auto"
        >
          <Plus size={15} />
          নতুন অ্যাপ যোগ করুন
        </button>
      </section>

      {/* Search & Category Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/[0.06]">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat.id
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#1F2532] dark:text-slate-50"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="অ্যাপ বা ভয়েস কীওয়ার্ড খুঁজুন..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#141820] dark:text-slate-100"
          />
        </div>
      </div>

      {/* App Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-white/[0.08] dark:bg-[#141820] dark:text-slate-400">
          এই ফিল্টারে কোনো অ্যাপ পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((app) => {
            const pol = policies[app.id] || app.defaultPolicy;
            const link = !app.isBuiltIn
              ? buildDeepLink(app, {}, deepLinkMode)
              : null;

            return (
              <div
                key={app.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#141820] dark:hover:border-white/[0.18]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: app.accentColor }}
                      >
                        <AppIcon appId={app.id} size={19} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {app.bnName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {app.isBuiltIn ? "বিল্ট-ইন" : "ডিপ-লিংক"}
                          <span aria-hidden="true"> · </span>
                          {policyLabelBn(pol)}
                        </p>
                      </div>
                    </div>

                    {app.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomApp(app.id)}
                        className="text-slate-400 transition-colors hover:text-rose-500"
                        title="কাস্টম অ্যাপ মুছুন"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {app.description}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
                  <span className="truncate font-mono text-[11px] text-slate-400 max-w-[160px]">
                    {app.isBuiltIn
                      ? `app://${app.id}`
                      : app.nativeScheme || "https://"}
                  </span>

                  {pol === "block" ? (
                    <button
                      type="button"
                      onClick={() => onOpenBuiltIn("permissions")}
                      className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400 whitespace-nowrap"
                    >
                      অনুমতি বন্ধ
                    </button>
                  ) : app.isBuiltIn && app.builtInView ? (
                    <button
                      type="button"
                      onClick={() => onOpenBuiltIn(app.builtInView!)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
                    >
                      ভিতরে যান
                      <ArrowUpRight size={13} />
                    </button>
                  ) : (
                    link && (
                      <a
                        href={link.primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onLogLaunch(app, link.primaryUrl)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
                      >
                        খুলুন
                        <ExternalLink size={13} />
                      </a>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Custom App Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.12] dark:bg-[#141820]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/[0.08]">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                কাস্টম অ্যাপ / ডিপ-লিংক যোগ করুন
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    নাম (English) *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="bKash"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    বাংলা নাম
                  </label>
                  <input
                    type="text"
                    value={formBnName}
                    onChange={(e) => setFormBnName(e.target.value)}
                    placeholder="বিকাশ"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  ওয়েব URL (Fallback) *
                </label>
                <input
                  type="text"
                  value={formWebUrl}
                  onChange={(e) => setFormWebUrl(e.target.value)}
                  placeholder="https://www.bkash.com"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Native Scheme (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={formScheme}
                    onChange={(e) => setFormScheme(e.target.value)}
                    placeholder="bkash://"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Android Package (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={formPkg}
                    onChange={(e) => setFormPkg(e.target.value)}
                    placeholder="com.bKash.customerapp"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  ভয়েস কীওয়ার্ড (কমা দিয়ে আলাদা করুন)
                </label>
                <input
                  type="text"
                  value={formKeywords}
                  onChange={(e) => setFormKeywords(e.target.value)}
                  placeholder="বিকাশ, bkash, পেমেন্ট"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  ডিফল্ট অনুমতি নীতি
                </label>
                <select
                  value={formPolicy}
                  onChange={(e) =>
                    setFormPolicy(e.target.value as PermissionPolicy)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-100"
                >
                  <option value="ask">আগে অনুমতি জিজ্ঞেস করবে</option>
                  <option value="allow">সরাসরি খুলবে</option>
                  <option value="block">বন্ধ রাখবে</option>
                </select>
              </div>

              {formError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.05]"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
