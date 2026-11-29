import { Download, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  apkHref?: string;
}

export function PWAInstallButton({ apkHref = '/downloads/ChemBank12-offline.apk' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Install Offline App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Add to Android / Phone</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 text-slate-900 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Install ChemBank 12 for 100% Offline Use
            </h3>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>Tap the Share icon in Safari.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Open from your home screen to study offline without internet.</li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>
                  Download the standalone{' '}
                  <strong className="text-slate-900">ChemBank12-offline.apk</strong> below
                  for full offline Android access + Home-Screen Widget.
                </li>
                <li>
                  Or tap the Chrome browser menu (three dots) and choose{' '}
                  <span className="font-semibold text-slate-900">Install app</span>.
                </li>
                <li>
                  All 1,932 questions, unique actual answers, visual study sheets, and quiz mode work without internet.
                </li>
              </ol>
            )}
            <div className="mt-5 flex flex-col sm:flex-row gap-2">
              {!isIOS && (
                <a
                  href={apkHref}
                  download="ChemBank12-offline.apk"
                  onClick={() => setShowGuide(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 rounded-xl hover:brightness-105 shadow-sm"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download Android APK</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 py-2.5 px-4 text-xs font-bold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
