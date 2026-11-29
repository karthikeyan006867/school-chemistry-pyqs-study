import { BookOpen, Calendar, Clock, Download, FileText, Menu, Sparkles, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export type ActiveWorkspaceTab = 'bank' | 'quiz' | 'sync';

interface TopBarProps {
  activeTab: ActiveWorkspaceTab;
  onSelectTab: (tab: ActiveWorkspaceTab) => void;
  showTimer: boolean;
  onToggleTimer: () => void;
  onDownloadPdf: () => void;
  canDownloadPdf: boolean;
  questionCount: number;
}

export function TopBar({
  activeTab,
  onSelectTab,
  showTimer,
  onToggleTimer,
  onDownloadPdf,
  canDownloadPdf,
  questionCount,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tabs = [
    { id: 'bank' as const, label: 'Question Bank', icon: BookOpen, color: 'from-sky-500 to-indigo-600' },
    { id: 'quiz' as const, label: 'Classroom Quiz', icon: Trophy, color: 'from-amber-500 to-rose-600' },
    { id: 'sync' as const, label: 'Paper Sync (2022–2026)', icon: Calendar, color: 'from-emerald-500 to-teal-600' },
  ];

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('bank');
            setMobileMenuOpen(false);
          }}
          className="group flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-lg cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-sky-500/25 group-hover:scale-105 transition-transform">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-left">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight bg-gradient-to-r from-slate-900 via-sky-900 to-indigo-900 bg-clip-text text-transparent">
              ChemBank 12
            </span>
            <span className="block text-[10px] font-medium text-sky-700 uppercase tracking-widest">
              Chemistry Master
            </span>
          </div>
        </button>

        {/* Desktop Nav Tabs */}
        <nav className="hidden md:flex items-center gap-2 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTabPill"
                    className={`absolute inset-0 rounded-lg bg-gradient-to-r ${tab.color} shadow-sm`}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <Icon className={`w-3.5 h-3.5 relative z-10 ${isActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onToggleTimer}
            className={`relative flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
              showTimer
                ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Practice Timer</span>
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={!canDownloadPdf}
            title={
              canDownloadPdf
                ? `Export ${questionCount} questions by Chapter and Topic as PDF`
                : 'Extract at least one paper to compile PDF'
            }
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-indigo-600 rounded-xl hover:from-sky-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all shadow-sky-500/20 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>

          {/* Mobile Hamburger Toggle Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle mobile menu"
            className="md:hidden p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Dropdown */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </div>
                  {isActive && <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">Active</span>}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onToggleTimer();
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                showTimer
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white'
                  : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <Clock className="w-4 h-4" />
                <span>Practice Timer</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onDownloadPdf();
                setMobileMenuOpen(false);
              }}
              disabled={!canDownloadPdf}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-indigo-600 rounded-xl hover:from-sky-700 hover:to-indigo-700 disabled:opacity-50 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF ({questionCount} Qs)</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
