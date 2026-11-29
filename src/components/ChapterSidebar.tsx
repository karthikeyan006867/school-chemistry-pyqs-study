import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { SUBJECT_BRANCHES, type ChemistrySubjectBranch } from '../types/chemistry';
import type { ChapterBucket } from '../utils/grouping';
import { PWAInstallButton } from './PWAInstallButton';

interface ChapterSidebarProps {
  chapters: ChapterBucket[];
  selectedBranch: ChemistrySubjectBranch | 'All';
  selectedChapter: string | null;
  selectedTopic: string | null;
  onSelectBranch: (branch: ChemistrySubjectBranch | 'All') => void;
  onSelectChapter: (chapter: string | null) => void;
  onSelectTopic: (chapter: string, topic: string) => void;
  totalQuestions: number;
  totalCompleted: number;
}

export function ChapterSidebar({
  chapters,
  selectedBranch,
  selectedChapter,
  selectedTopic,
  onSelectBranch,
  onSelectChapter,
  onSelectTopic,
  totalQuestions,
  totalCompleted,
}: ChapterSidebarProps) {
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  const toggleExpand = (chapter: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapter]: !prev[chapter],
    }));
  };

  const branchFilteredChapters =
    selectedBranch === 'All'
      ? chapters
      : chapters.filter((ch) => ch.branch === selectedBranch);

  return (
    <aside className="no-print w-full lg:w-[280px] shrink-0 bg-white border border-slate-200 rounded-xl p-4 h-fit lg:sticky lg:top-22 space-y-4">
      <div>
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Subjects & Chapters
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {totalCompleted}/{totalQuestions}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-3">
          <button
            type="button"
            onClick={() => {
              onSelectBranch('All');
              onSelectChapter(null);
            }}
            className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
              selectedBranch === 'All'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Branches
          </button>
          {SUBJECT_BRANCHES.map((branch) => {
            const shortLabel = branch.replace(' Chemistry', '');
            return (
              <button
                key={branch}
                type="button"
                onClick={() => {
                  onSelectBranch(branch);
                  onSelectChapter(null);
                }}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  selectedBranch === branch
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onSelectChapter(null)}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-sm transition-colors mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
            selectedChapter === null
              ? 'bg-sky-50 text-sky-900 font-semibold'
              : 'text-slate-700 hover:bg-slate-50 font-medium'
          }`}
        >
          <span className="truncate">
            {selectedBranch === 'All' ? 'All Chapters' : `All ${selectedBranch}`}
          </span>
          <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0 ml-2">
            {branchFilteredChapters.reduce((s, c) => s + c.totalQuestions, 0)}
          </span>
        </button>

        {branchFilteredChapters.length === 0 ? (
          <p className="text-xs text-slate-500 px-3 py-4">
            No chapters extracted yet for this branch.
          </p>
        ) : (
          <ul className="space-y-1 max-h-[calc(100vh-340px)] overflow-y-auto pr-1">
            {branchFilteredChapters.map((ch, idx) => {
              const isChapterActive =
                selectedChapter === ch.chapter && selectedTopic === null;
              const isExpanded =
                expandedChapters[ch.chapter] ?? selectedChapter === ch.chapter;

              return (
                <li key={ch.chapter}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={
                        isExpanded ? `Collapse ${ch.chapter}` : `Expand ${ch.chapter}`
                      }
                      onClick={() => toggleExpand(ch.chapter)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectChapter(ch.chapter);
                        if (!isExpanded) toggleExpand(ch.chapter);
                      }}
                      className={`flex-1 min-w-0 flex items-center justify-between px-2 py-1.5 rounded-lg text-left text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                        isChapterActive
                          ? 'bg-sky-50 text-sky-900 font-semibold'
                          : selectedChapter === ch.chapter
                            ? 'text-slate-900 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        {String(idx + 1).padStart(2, '0')}. {ch.chapter}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0 ml-2">
                        {ch.completedCount}/{ch.totalQuestions}
                      </span>
                    </button>
                  </div>

                  {isExpanded && (
                    <ul className="ml-6 mt-1 mb-2 pl-2 border-l border-slate-200 space-y-0.5">
                      {ch.topics.map((tp) => {
                        const isTopicActive =
                          selectedChapter === ch.chapter && selectedTopic === tp.topic;
                        return (
                          <li key={tp.topic}>
                            <button
                              type="button"
                              onClick={() => onSelectTopic(ch.chapter, tp.topic)}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                                isTopicActive
                                  ? 'bg-sky-50 text-sky-900 font-semibold'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">{tp.topic}</span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 ml-2">
                                {tp.completedCount}/{tp.questions.length}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="pt-3 border-t border-slate-200 flex justify-center">
        <PWAInstallButton />
      </div>
    </aside>
  );
}
