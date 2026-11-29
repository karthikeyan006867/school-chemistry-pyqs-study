import { Atom, CheckCircle2, ChevronRight, Flag, Layers } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  SUBJECT_BRANCHES,
  type ChemistrySubjectBranch,
  type ProgressMap,
} from '../types/chemistry';
import type { ChapterBucket } from '../utils/grouping';

interface ChapterSidebarProps {
  chapters: ChapterBucket[];
  selectedBranch: ChemistrySubjectBranch | 'All';
  selectedChapter: string | null;
  selectedTopic: string | null;
  progress: ProgressMap;
  onSelectBranch: (branch: ChemistrySubjectBranch | 'All') => void;
  onSelectChapter: (chapter: string | null) => void;
  onSelectTopic: (chapter: string, topic: string | null) => void;
}

const BRANCH_STYLES: Record<
  string,
  {
    active: string;
    ring: string;
    bar: string;
    soft: string;
    text: string;
  }
> = {
  All: {
    active: 'from-slate-800 to-indigo-900',
    ring: 'border-indigo-400 bg-indigo-50/70',
    bar: 'bg-indigo-600',
    soft: 'bg-indigo-100 text-indigo-700',
    text: 'text-indigo-700',
  },
  'Physical Chemistry': {
    active: 'from-sky-500 to-blue-600',
    ring: 'border-sky-400 bg-sky-50/75',
    bar: 'bg-sky-500',
    soft: 'bg-sky-100 text-sky-700',
    text: 'text-sky-700',
  },
  'Inorganic Chemistry': {
    active: 'from-violet-500 to-purple-600',
    ring: 'border-violet-400 bg-violet-50/75',
    bar: 'bg-violet-500',
    soft: 'bg-violet-100 text-violet-700',
    text: 'text-violet-700',
  },
  'Organic Chemistry': {
    active: 'from-amber-500 to-rose-600',
    ring: 'border-amber-400 bg-amber-50/75',
    bar: 'bg-amber-500',
    soft: 'bg-amber-100 text-amber-800',
    text: 'text-amber-800',
  },
};

export function ChapterSidebar({
  chapters,
  selectedBranch,
  selectedChapter,
  selectedTopic,
  progress,
  onSelectBranch,
  onSelectChapter,
  onSelectTopic,
}: ChapterSidebarProps) {
  const branches: Array<ChemistrySubjectBranch | 'All'> = [
    'All',
    ...SUBJECT_BRANCHES,
  ];

  const visibleChapters =
    selectedBranch === 'All'
      ? chapters
      : chapters.filter((c) => c.branch === selectedBranch);

  return (
    <div className="space-y-4">
      {/* Branch Switcher */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Atom className="w-4 h-4 text-sky-600" aria-hidden="true" />
          <span>Subject Branches</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {branches.map((branch) => {
            const isSelected = selectedBranch === branch;
            const style = BRANCH_STYLES[branch] ?? BRANCH_STYLES.All;
            return (
              <button
                key={branch}
                type="button"
                onClick={() => {
                  onSelectBranch(branch);
                  onSelectChapter(null);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-xl text-left font-bold text-xs transition-all cursor-pointer ${
                  isSelected
                    ? `bg-gradient-to-r ${style.active} text-white shadow-sm`
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                }`}
              >
                <span className="block truncate">
                  {branch === 'All' ? 'All Branches' : branch.replace(' Chemistry', '')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapters & Topics Tree */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Layers className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <span>Chapters & Topics</span>
          </div>
          {selectedChapter && (
            <button
              type="button"
              onClick={() => onSelectChapter(null)}
              className="text-xs font-bold text-sky-600 hover:text-sky-800 cursor-pointer whitespace-nowrap"
            >
              Show All
            </button>
          )}
        </div>

        <div className="space-y-2 max-h-[62vh] overflow-y-auto chem-scroll pr-1">
          {visibleChapters.map((ch) => {
            const isChSelected = selectedChapter === ch.chapter;
            const style = BRANCH_STYLES[ch.branch] ?? BRANCH_STYLES.All;
            const completedCount = ch.topics.reduce(
              (acc, t) =>
                acc + t.questions.filter((q) => Boolean(progress[q.id]?.completed)).length,
              0,
            );
            const flaggedInChapter = ch.topics.reduce(
              (acc, t) =>
                acc + t.questions.filter((q) => Boolean(progress[q.id]?.flagged)).length,
              0,
            );
            const pct =
              ch.totalQuestions > 0
                ? Math.round((completedCount / ch.totalQuestions) * 100)
                : 0;
            const allDone = completedCount === ch.totalQuestions && ch.totalQuestions > 0;

            return (
              <div
                key={ch.chapter}
                className={`rounded-xl border transition-all overflow-hidden ${
                  isChSelected
                    ? style.ring
                    : 'border-slate-200/90 hover:border-slate-300 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectChapter(isChSelected ? null : ch.chapter)}
                  className="w-full min-h-[44px] flex flex-col gap-1.5 p-3 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 leading-snug">
                      {ch.chapter}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {flaggedInChapter > 0 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-mono font-bold tabular-nums">
                          <Flag className="w-2.5 h-2.5 fill-amber-500 text-amber-600" aria-hidden="true" />
                          <span>{flaggedInChapter}</span>
                        </span>
                      )}
                      {allDone && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      )}
                      <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                        {completedCount}/{ch.totalQuestions}
                      </span>
                      <ChevronRight
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          isChSelected ? `rotate-90 ${style.text}` : ''
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  {/* Vivid branch progress track */}
                  <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        allDone ? 'bg-emerald-500' : style.bar
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isChSelected && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                      className="px-3 pb-3 pt-1.5 space-y-1.5 border-t border-slate-200/70 bg-white/80"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTopic(ch.chapter, null)}
                        className={`w-full min-h-[36px] text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          selectedTopic === null
                            ? `bg-gradient-to-r ${style.active} text-white shadow-xs`
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        All Topics ({ch.totalQuestions} Questions)
                      </button>

                      {ch.topics.map((tp) => {
                        const isTopicSelected = selectedTopic === tp.topic;
                        const doneInTopic = tp.questions.filter(
                          (q) => Boolean(progress[q.id]?.completed),
                        ).length;

                        return (
                          <button
                            key={tp.topic}
                            type="button"
                            onClick={() => onSelectTopic(ch.chapter, tp.topic)}
                            className={`w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              isTopicSelected
                                ? `bg-gradient-to-r ${style.active} text-white font-bold shadow-xs`
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="truncate text-left">{tp.topic}</span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                                isTopicSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {doneInTopic}/{tp.questions.length}
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
