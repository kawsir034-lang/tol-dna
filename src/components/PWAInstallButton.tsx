import { useState } from "react";
import { Download, Smartphone, WifiOff, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

interface PWAInstallButtonProps {
  variant?: "sidebar" | "card";
}

export function PWAInstallButton({
  variant = "sidebar",
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={handleClick}
          className="mt-2 flex w-full items-center gap-2.5 rounded-lg border border-blue-500/30 bg-blue-50/70 px-3 py-2 text-left text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20 whitespace-nowrap"
        >
          <Download size={15} />
          <span>অ্যাপ ইনস্টল করুন</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
        >
          <Smartphone size={15} />
          {isInstallable ? "অ্যাপ ইনস্টল করুন" : "হোম স্ক্রিনে যোগ করুন"}
        </button>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/[0.12] dark:bg-[#141820]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/[0.08]">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                কণ্ঠ অ্যাপ ইনস্টল করুন
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                aria-label="বন্ধ করুন"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <p>১. Safari ব্রাউজারের নিচের <strong>Share</strong> বাটনে চাপ দিন।</p>
                <p>২. একটু নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</p>
                <p>৩. উপরে <strong>Add</strong> চাপলেই কণ্ঠ আপনার ফোনে অ্যাপ হিসেবে যুক্ত হবে।</p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <p>১. Chrome/Edge ব্রাউজারের উপরের ডানদিকের <strong>মেনু (⋮)</strong> আইকনে চাপ দিন।</p>
                <p>২. <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> অপশনে চাপ দিন।</p>
                <p>৩. ইনস্টল শেষ হলে কণ্ঠ সরাসরি আপনার ফোন বা কম্পিউটারে আলাদা অ্যাপ হিসেবে খুলবে।</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-blue-600 py-2.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 left-4 right-4 z-40 mx-auto flex max-w-md items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500 px-3.5 py-2 text-xs font-medium text-white lg:bottom-4 lg:left-4 lg:right-auto lg:mx-0">
      <WifiOff size={14} />
      <span>অফলাইন মোড — সংরক্ষিত অ্যাপ ও ডেটা চালু আছে</span>
    </div>
  );
}
