import {
  BookOpen,
  Download,
  FileDown,
  FlaskConical,
  Menu,
  RefreshCw,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { ApkBuildStatus, ExtractionBatchState } from '../types/chemistry';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveWorkspaceTab = 'bank' | 'quiz' | 'sync';

interface TopBarProps {
  activeTab: ActiveWorkspaceTab;
  onSelectTab: (tab: ActiveWorkspaceTab) => void;
  totalQuestions: number;
  completedCount: number;
  cachedAnswersCount: number;
  batch: ExtractionBatchState;
  apkStatus: ApkBuildStatus | null;
  onDownloadCompiledPdf: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  totalQuestions,
  completedCount,
  cachedAnswersCount,
  batch,
  apkStatus,
  onDownloadCompiledPdf,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isNativeAndroid =
    typeof window !== 'undefined' &&
    Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  const apkHref = `${apkStatus?.url || '/downloads/ChemBank12-offline.apk'}?v=${encodeURIComponent(apkStatus?.builtAt || 'latest')}`;

  const tabs: Array<{
    id: ActiveWorkspaceTab;
    label: string;
    shortLabel: string;
    icon: typeof BookOpen;
    gradient: string;
  }> = [
    {
      id: 'bank',
      label: 'Question Bank',
      shortLabel: 'Bank',
      icon: BookOpen,
      gradient: 'from-sky-500 via-blue-600 to-indigo-600',
    },
    {
      id: 'quiz',
      label: 'Classroom Quiz',
      shortLabel: 'Quiz',
      icon: Trophy,
      gradient: 'from-violet-500 via-purple-600 to-fuchsia-600',
    },
    {
      id: 'sync',
      label: 'Papers & APK',
      shortLabel: 'Sync & APK',
      icon: RefreshCw,
      gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    },
  ];

  const handleTabClick = (id: ActiveWorkspaceTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="no-print sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white shadow-lg">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleTabClick('bank')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl pr-1"
        >
          <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-fuchsia-500 flex items-center justify-center text-white shadow-md shadow-sky-500/25 shrink-0">
            <FlaskConical className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="font-display font-extrabold text-base sm:text-lg tracking-tight bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-transparent whitespace-nowrap">
            ChemBank 12
          </span>
        </button>

        {/* Zone 2: Desktop Single-Line Navigation */}
        <nav
          aria-label="Primary Workspace Navigation"
          className="hidden md:flex items-center gap-1.5 bg-slate-800/85 p-1 rounded-2xl border border-slate-700/70"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="topbar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-xl bg-gradient-to-r ${tab.gradient} shadow-md`}
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
                {tab.id === 'sync' && batch.active && (
                  <span className="relative z-10 font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25 tabular-nums">
                    {batch.completed}/{batch.total}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact Mobile Switcher + Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick single-line mobile tab buttons right in bar for thumb switching? Compact Drawer keeps height < 15% and avoids crowding */}
          <div className="hidden sm:flex items-center gap-2">
            {!isNativeAndroid && <PWAInstallButton apkHref={apkHref} />}
            {!isNativeAndroid && (
              <a
                href={apkHref}
                download="ChemBank12-offline.apk"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 rounded-xl hover:from-emerald-600 hover:to-teal-700 shadow-sm whitespace-nowrap shrink-0 transition-transform active:scale-95"
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>APK</span>
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={onDownloadCompiledPdf}
            disabled={totalQuestions === 0}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-sky-500 to-indigo-600 rounded-xl hover:from-sky-600 hover:to-indigo-700 disabled:opacity-40 shadow-sm whitespace-nowrap shrink-0 cursor-pointer transition-transform active:scale-95"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>

          {/* Mobile quick tab pill indicator + menu toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Open workspace navigation menu"
            className="md:hidden inline-flex items-center gap-2 px-3 min-h-[40px] text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span className="truncate max-w-[90px]">
              {tabs.find((t) => t.id === activeTab)?.shortLabel}
            </span>
            {mobileMenuOpen ? (
              <X className="w-4 h-4 text-sky-400" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4 text-sky-400" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="md:hidden border-t border-slate-800 bg-slate-900 px-3 py-3.5 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs text-slate-400 px-1 pb-1.5 border-b border-slate-800/80">
              <span>
                {completedCount}/{totalQuestions} done · {cachedAnswersCount} answers ready
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabClick(tab.id)}
                    className={`w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      isActive
                        ? `bg-gradient-to-r ${tab.gradient} text-white shadow-md`
                        : 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </span>
                    {tab.id === 'bank' && (
                      <span className="font-mono text-xs bg-black/25 px-2 py-0.5 rounded-md tabular-nums">
                        {totalQuestions} Qs
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className={`grid gap-2 pt-1 ${isNativeAndroid ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => {
                  onDownloadCompiledPdf();
                  setMobileMenuOpen(false);
                }}
                disabled={totalQuestions === 0}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-sky-500 to-indigo-600 disabled:opacity-40 cursor-pointer"
              >
                <FileDown className="w-4 h-4" aria-hidden="true" />
                <span>Compile PDF</span>
              </button>

              {!isNativeAndroid && (
                <a
                  href={apkHref}
                  download="ChemBank12-offline.apk"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download APK</span>
                </a>
              )}
            </div>

            {!isNativeAndroid && (
              <div className="pt-1 flex justify-center">
                <PWAInstallButton apkHref={apkHref} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
