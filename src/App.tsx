import {
  ChevronDown,
  Clock,
  Download,
  FileDown,
  Filter,
  Flag,
  Layers,
  Play,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChapterSidebar } from './components/ChapterSidebar';
import { ClassroomQuizView } from './components/ClassroomQuizView';
import { OfflineBanner } from './components/OfflineBanner';
import { PaperSyncPanel } from './components/PaperSyncPanel';
import { PracticeTimerDeck } from './components/PracticeTimerDeck';
import { QuestionCard } from './components/QuestionCard';
import { TopBar, type ActiveWorkspaceTab } from './components/TopBar';
import {
  getChapterBranch,
  SUBJECT_BRANCHES,
  type ApkBuildStatus,
  type ChemistrySubjectBranch,
  type ExamType,
  type ExtractedQuestion,
  type ExtractionBatchState,
  type ExtractionStreamEvent,
  type PaperCatalogItem,
  type ProgressMap,
  type QuestionAnswer,
  type QuizAttemptRecord,
} from './types/chemistry';
import { groupQuestionsByChapterAndTopic } from './utils/grouping';
import { downloadStandaloneOfflineHtml } from './utils/offlineBundleHtml';
import { offlineDb } from './utils/offlineDb';
import { compileChemistryPdf } from './utils/pdfCompiler';

const DEFAULT_BATCH: ExtractionBatchState = {
  active: false,
  total: 0,
  completed: 0,
  failed: 0,
  currentPaperIds: [],
};

const PAGE_SIZE = 40;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('bank');

  // Core data loaded offline-first from public/offline-chemistry-bank.json & IndexedDB
  const [papers, setPapers] = useState<PaperCatalogItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState<string>(
    'https://nextcloud.sudharshans.me/s/12-question-papers',
  );
  const [papersLoading, setPapersLoading] = useState<boolean>(false);
  const [papersError, setPapersError] = useState<string | null>(null);
  const [batch, setBatch] = useState<ExtractionBatchState>(DEFAULT_BATCH);

  const [questions, setQuestions] = useState<ExtractedQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [loadingAnswerIds, setLoadingAnswerIds] = useState<Record<string, boolean>>({});
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});

  const [progress, setProgress] = useState<ProgressMap>({});
  const [typedAnswers, setTypedAnswers] = useState<Record<string, string>>({});
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [apkStatus, setApkStatus] = useState<ApkBuildStatus | null>(null);
  const [preCachingAnswers, setPreCachingAnswers] = useState(false);

  // Filters
  const [selectedBranch, setSelectedBranch] = useState<ChemistrySubjectBranch | 'All'>('All');
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedExam, setSelectedExam] = useState<'all' | ExamType>('all');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'remaining' | 'completed' | 'flagged'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  // Mobile drawers & utility toggles
  const [mobileChapterDrawerOpen, setMobileChapterDrawerOpen] = useState(false);
  const [showTimerDeck, setShowTimerDeck] = useState(false);
  const [quizFlaggedOnly, setQuizFlaggedOnly] = useState(false);
  const [confirmClearFlags, setConfirmClearFlags] = useState(false);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);

  const applyNavigationTarget = useCallback((rawTarget: string | null) => {
    if (!rawTarget) return;
    try {
      const qs = rawTarget.includes('?') ? rawTarget.slice(rawTarget.indexOf('?')) : rawTarget;
      const params = new URLSearchParams(qs);
      const tab = params.get('tab');
      const status = params.get('status');
      const qid = params.get('qid');

      if (tab === 'quiz' || tab === 'sync' || tab === 'bank') {
        setActiveTab(tab);
      }
      if (status === 'flagged' || status === 'completed' || status === 'remaining' || status === 'all') {
        setActiveTab('bank');
        setSelectedBranch('All');
        setSelectedChapter(null);
        setSelectedTopic(null);
        setSelectedYear('all');
        setSelectedExam('all');
        setSelectedType('All');
        setSearchQuery('');
        setFocusedQuestionId(null);
        setStatusFilter(status);
      }
      if (qid) {
        setActiveTab('bank');
        setSelectedBranch('All');
        setSelectedChapter(null);
        setSelectedTopic(null);
        setSelectedYear('all');
        setSelectedExam('all');
        setSelectedType('All');
        setStatusFilter('all');
        setSearchQuery('');
        setFocusedQuestionId(qid);
      }
    } catch {
      // ignore malformed route
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyNavigationTarget(window.location.search);
    const nativeRoute = (
      window as { ChemBankNative?: { consumePendingRoute?: () => string } }
    ).ChemBankNative?.consumePendingRoute?.();
    if (nativeRoute) {
      applyNavigationTarget(nativeRoute);
    }
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      applyNavigationTarget(detail);
    };
    window.addEventListener('chembank-navigate', handler);
    return () => window.removeEventListener('chembank-navigate', handler);
  }, [applyNavigationTarget]);

  // 1. Offline-first bootstrap (IndexedDB + bundled offline-chemistry-bank.json)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [idbPapers, idbQuestions, idbAnswers, idbProgress, idbTyped, idbQuizzes] =
        await Promise.all([
          offlineDb.getPapers(),
          offlineDb.getQuestions(),
          offlineDb.getAnswers(),
          offlineDb.getProgress(),
          offlineDb.getTypedAnswers(),
          offlineDb.getQuizAttempts(),
        ]);

      if (cancelled) return;
      if (idbPapers.length > 0) setPapers(idbPapers);
      if (idbQuestions.length > 0) setQuestions(idbQuestions);
      if (Object.keys(idbAnswers).length > 0) setAnswers(idbAnswers);
      setProgress(idbProgress);
      setTypedAnswers(idbTyped);
      setQuizAttempts(idbQuizzes);

      try {
        const res = await fetch('/offline-chemistry-bank.json', { cache: 'no-cache' });
        if (res.ok) {
          const bundle = (await res.json()) as {
            questions?: ExtractedQuestion[];
            answers?: Record<string, QuestionAnswer>;
          };
          if (cancelled) return;
          if (Array.isArray(bundle.questions) && bundle.questions.length > 0) {
            setQuestions((prev) =>
              bundle.questions!.length >= prev.length ? bundle.questions! : prev,
            );
            void offlineDb.saveQuestions(bundle.questions);
          }
          if (bundle.answers && typeof bundle.answers === 'object') {
            setAnswers((prev) => {
              const merged = { ...bundle.answers, ...prev };
              void offlineDb.saveAnswers(merged);
              return merged;
            });
          }
        }
      } catch {
        // Offline bundle optional fallback
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Background online sync with Express backend (silently ignored when inside offline APK)
  const refreshBackendData = useCallback(async (forceCatalog = false) => {
    try {
      const [qRes, aRes, apkRes] = await Promise.all([
        fetch('/api/questions'),
        fetch('/api/answers'),
        fetch('/api/apk/status'),
      ]);
      if (qRes.ok) {
        const qData = (await qRes.json()) as {
          questions?: ExtractedQuestion[];
          batch?: ExtractionBatchState;
        };
        if (Array.isArray(qData.questions) && qData.questions.length > 0) {
          setQuestions(qData.questions);
          void offlineDb.saveQuestions(qData.questions);
        }
        if (qData.batch) setBatch(qData.batch);
      }
      if (aRes.ok) {
        const aData = (await aRes.json()) as { answers?: Record<string, QuestionAnswer> };
        if (aData.answers && Object.keys(aData.answers).length > 0) {
          setAnswers((prev) => {
            const merged = { ...prev, ...aData.answers };
            void offlineDb.saveAnswers(merged);
            return merged;
          });
        }
      }
      if (apkRes.ok) {
        const apk = (await apkRes.json()) as ApkBuildStatus;
        setApkStatus(apk);
      }
    } catch {
      // Offline / static APK environment
    }

    try {
      setPapersLoading(true);
      const pRes = await fetch(`/api/papers${forceCatalog ? '?refresh=true' : ''}`);
      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          sourceUrl?: string;
          papers?: PaperCatalogItem[];
          batch?: ExtractionBatchState;
        };
        if (pData.sourceUrl) setSourceUrl(pData.sourceUrl);
        if (Array.isArray(pData.papers)) {
          setPapers(pData.papers);
          void offlineDb.savePapers(pData.papers);
        }
        if (pData.batch) setBatch(pData.batch);
        setPapersError(null);
      }
    } catch {
      // Offline / static APK environment
    } finally {
      setPapersLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBackendData(false);
  }, [refreshBackendData]);

  // SSE stream when online
  useEffect(() => {
    if (typeof window === 'undefined' || !('EventSource' in window)) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/extract/stream');
      es.onmessage = (ev) => {
        try {
          const event = JSON.parse(ev.data) as ExtractionStreamEvent;
          if (event.batch) setBatch(event.batch);
          if (event.type === 'paper_done' || event.type === 'batch_complete') {
            void refreshBackendData(false);
          }
        } catch {
          // ignore malformed event
        }
      };
      es.onerror = () => {
        es?.close();
      };
    } catch {
      // Offline APK
    }
    return () => es?.close();
  }, [refreshBackendData]);

  // Progress / Draft handlers
  const handleToggleDone = useCallback((id: string) => {
    setProgress((prev) => {
      const current = prev[id] ?? { completed: false, flagged: false, updatedAt: 0 };
      const next: ProgressMap = {
        ...prev,
        [id]: { ...current, completed: !current.completed, updatedAt: Date.now() },
      };
      void offlineDb.saveProgress(next);
      return next;
    });
  }, []);

  const handleToggleFlag = useCallback((id: string) => {
    setProgress((prev) => {
      const current = prev[id] ?? { completed: false, flagged: false, updatedAt: 0 };
      const next: ProgressMap = {
        ...prev,
        [id]: { ...current, flagged: !current.flagged, updatedAt: Date.now() },
      };
      void offlineDb.saveProgress(next);
      return next;
    });
  }, []);

  const handleTypedAnswerChange = useCallback((id: string, text: string) => {
    setTypedAnswers((prev) => {
      const next = { ...prev, [id]: text };
      void offlineDb.saveTypedAnswers(next);
      return next;
    });
  }, []);

  const handleSaveQuizAttempt = useCallback((attempt: QuizAttemptRecord) => {
    setQuizAttempts((prev) => {
      const next = [attempt, ...prev];
      void offlineDb.saveQuizAttempts(next);
      return next;
    });
  }, []);

  const handleRequestAnswer = useCallback(async (question: ExtractedQuestion) => {
    setLoadingAnswerIds((prev) => ({ ...prev, [question.id]: true }));
    setAnswerErrors((prev) => {
      const copy = { ...prev };
      delete copy[question.id];
      return copy;
    });
    try {
      const res = await fetch(`/api/questions/${encodeURIComponent(question.id)}/answer`, {
        method: 'POST',
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Unable to load answer while offline.');
      }
      const data = (await res.json()) as { answer: QuestionAnswer };
      setAnswers((prev) => {
        const next = { ...prev, [question.id]: data.answer };
        void offlineDb.saveAnswers(next);
        return next;
      });
    } catch (err) {
      setAnswerErrors((prev) => ({
        ...prev,
        [question.id]:
          err instanceof Error
            ? err.message
            : 'Answer not available offline for this question.',
      }));
    } finally {
      setLoadingAnswerIds((prev) => ({ ...prev, [question.id]: false }));
    }
  }, []);

  // Backend extraction / APK actions
  const handleStartBatch = async (options: {
    paperIds?: string[];
    year?: number;
    includeVI?: boolean;
    force?: boolean;
  }) => {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setPapersError(data.error || 'Failed to start extraction');
    } else {
      void refreshBackendData(false);
    }
  };

  const handleCancelBatch = async () => {
    await fetch('/api/extract/cancel', { method: 'POST' });
    void refreshBackendData(false);
  };

  const handleClearPaperCache = async (paperId: string) => {
    await fetch(`/api/cache/${encodeURIComponent(paperId)}`, { method: 'DELETE' });
    void refreshBackendData(false);
  };

  const handlePreCacheAnswers = async () => {
    setPreCachingAnswers(true);
    try {
      await fetch('/api/answers/prebake', { method: 'POST' });
      const poll = window.setInterval(async () => {
        try {
          const r = await fetch('/api/answers/prebake/status');
          if (r.ok) {
            const st = (await r.json()) as { active?: boolean };
            void refreshBackendData(false);
            if (!st.active) {
              window.clearInterval(poll);
              setPreCachingAnswers(false);
            }
          }
        } catch {
          window.clearInterval(poll);
          setPreCachingAnswers(false);
        }
      }, 4000);
    } catch {
      setPreCachingAnswers(false);
    }
  };

  const handleBuildApk = async () => {
    const res = await fetch('/api/apk/build', { method: 'POST' });
    if (res.ok) {
      const status = (await res.json()) as ApkBuildStatus;
      setApkStatus(status);
    }
  };

  // Years & Filtered Lists
  const availableYears = useMemo(() => {
    return Array.from(new Set(questions.map((q) => q.year))).sort((a, b) => b - a);
  }, [questions]);

  const chapterBuckets = useMemo(() => {
    return groupQuestionsByChapterAndTopic(questions, progress);
  }, [questions, progress]);

  const filteredQuestions = useMemo(() => {
    if (focusedQuestionId) {
      const exact = questions.filter((q) => q.id === focusedQuestionId);
      if (exact.length > 0) return exact;
    }
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (selectedBranch !== 'All' && getChapterBranch(q.chapter) !== selectedBranch) {
        return false;
      }
      if (selectedChapter && q.chapter !== selectedChapter) return false;
      if (selectedTopic && q.topic !== selectedTopic) return false;
      if (selectedYear !== 'all' && String(q.year) !== selectedYear) return false;
      if (selectedExam !== 'all' && q.examType !== selectedExam) return false;
      if (selectedType !== 'All' && q.questionType !== selectedType) return false;

      const p = progress[q.id];
      if (statusFilter === 'completed' && !p?.completed) return false;
      if (statusFilter === 'remaining' && p?.completed) return false;
      if (statusFilter === 'flagged' && !p?.flagged) return false;

      if (qLower) {
        const ansText = answers[q.id]?.shortAnswer ?? '';
        const haystack =
          `${q.chapter} ${q.topic} ${q.fullText} ${q.setCode} ${q.year} ${ansText}`.toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      return true;
    });
  }, [
    focusedQuestionId,
    questions,
    selectedBranch,
    selectedChapter,
    selectedTopic,
    selectedYear,
    selectedExam,
    selectedType,
    statusFilter,
    searchQuery,
    progress,
    answers,
  ]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [
    focusedQuestionId,
    selectedBranch,
    selectedChapter,
    selectedTopic,
    selectedYear,
    selectedExam,
    selectedType,
    statusFilter,
    searchQuery,
  ]);

  const visibleQuestions = useMemo(
    () => filteredQuestions.slice(0, visibleLimit),
    [filteredQuestions, visibleLimit],
  );

  const completedCount = useMemo(
    () => questions.filter((q) => Boolean(progress[q.id]?.completed)).length,
    [questions, progress],
  );
  const flaggedCount = useMemo(
    () => questions.filter((q) => Boolean(progress[q.id]?.flagged)).length,
    [questions, progress],
  );
  const flaggedBreakdown = useMemo(() => {
    let pending = 0;
    let done = 0;
    let physical = 0;
    let inorganic = 0;
    let organic = 0;
    for (const q of questions) {
      const p = progress[q.id];
      if (!p?.flagged) continue;
      if (p.completed) done += 1;
      else pending += 1;
      const b = getChapterBranch(q.chapter);
      if (b === 'Physical Chemistry') physical += 1;
      else if (b === 'Inorganic Chemistry') inorganic += 1;
      else organic += 1;
    }
    return { total: pending + done, pending, done, physical, inorganic, organic };
  }, [questions, progress]);
  const remainingCount = questions.length - completedCount;

  // Sync live stats to Android home-screen widget when inside APK
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bridge = (
      window as {
        ChemBankNative?: { syncProgress?: (done: number, flagged: number, total: number) => void };
      }
    ).ChemBankNative;
    bridge?.syncProgress?.(completedCount, flaggedCount, questions.length);
  }, [completedCount, flaggedCount, questions.length]);

  const hasNonStatusFilters =
    focusedQuestionId !== null ||
    selectedBranch !== 'All' ||
    selectedChapter !== null ||
    selectedTopic !== null ||
    selectedYear !== 'all' ||
    selectedExam !== 'all' ||
    selectedType !== 'All' ||
    searchQuery.trim().length > 0;

  const hasActiveFilters = hasNonStatusFilters || statusFilter !== 'all';

  const clearNonStatusFilters = () => {
    setFocusedQuestionId(null);
    setSelectedBranch('All');
    setSelectedChapter(null);
    setSelectedTopic(null);
    setSelectedYear('all');
    setSelectedExam('all');
    setSelectedType('All');
    setSearchQuery('');
  };

  const resetAllFilters = () => {
    clearNonStatusFilters();
    setStatusFilter('all');
  };

  const handleClearAllFlags = () => {
    setProgress((prev) => {
      const next: ProgressMap = {};
      for (const [id, rec] of Object.entries(prev)) {
        next[id] = { ...rec, flagged: false };
      }
      void offlineDb.saveProgress(next);
      return next;
    });
    setConfirmClearFlags(false);
  };

  const handleDownloadCompiledPdf = () => {
    const groupedFiltered = groupQuestionsByChapterAndTopic(filteredQuestions, progress);
    compileChemistryPdf({
      chapters: groupedFiltered.length > 0 ? groupedFiltered : chapterBuckets,
      title:
        statusFilter === 'flagged'
          ? 'Class 12 Chemistry — Flagged Revision Questions'
          : selectedChapter
            ? `Class 12 Chemistry — ${selectedChapter}`
            : 'Class 12 Chemistry — Complete Question Bank',
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        totalQuestions={questions.length}
        completedCount={completedCount}
        cachedAnswersCount={Object.keys(answers).length}
        batch={batch}
        apkStatus={apkStatus}
        onDownloadCompiledPdf={handleDownloadCompiledPdf}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-7">
        <OfflineBanner />

        {activeTab === 'sync' ? (
          <PaperSyncPanel
            papers={papers}
            sourceUrl={sourceUrl}
            loading={papersLoading}
            error={papersError}
            batch={batch}
            cachedAnswerCount={Object.keys(answers).length}
            totalExtractedQuestions={questions.length}
            preCachingAnswers={preCachingAnswers}
            apkStatus={apkStatus}
            onRefreshCatalog={() => void refreshBackendData(true)}
            onStartBatch={handleStartBatch}
            onCancelBatch={handleCancelBatch}
            onClearPaperCache={handleClearPaperCache}
            onPreCacheAnswers={handlePreCacheAnswers}
            onDownloadOfflineHtml={() => downloadStandaloneOfflineHtml(questions, answers)}
            onBuildApk={handleBuildApk}
          />
        ) : activeTab === 'quiz' ? (
          <ClassroomQuizView
            questions={questions}
            answers={answers}
            progress={progress}
            initialFlaggedOnly={quizFlaggedOnly}
            onConsumeInitialFlaggedOnly={() => setQuizFlaggedOnly(false)}
            quizAttempts={quizAttempts}
            onSaveAttempt={handleSaveQuizAttempt}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Desktop Chapter & Branch Sidebar */}
            <aside className="hidden lg:block w-80 shrink-0 sticky top-20">
              <ChapterSidebar
                chapters={chapterBuckets}
                selectedBranch={selectedBranch}
                selectedChapter={selectedChapter}
                selectedTopic={selectedTopic}
                progress={progress}
                onSelectBranch={setSelectedBranch}
                onSelectChapter={(ch) => {
                  setSelectedChapter(ch);
                  setSelectedTopic(null);
                }}
                onSelectTopic={(ch, tp) => {
                  setSelectedChapter(ch);
                  setSelectedTopic(tp);
                }}
              />
            </aside>

            {/* Main Content Column */}
            <div className="flex-1 min-w-0 w-full space-y-5">
              {/* Mobile-First QP / PYQ Filter Deck */}
              <section
                aria-label="Question Paper and PYQ Filters"
                className="no-print bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-slate-200/90 shadow-xs space-y-3"
              >
                {/* Row 1: Search + Mobile Chapters Trigger */}
                <div className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search questions, laws, reagents, answers..."
                      className="w-full min-h-[42px] pl-10 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  {/* Mobile Chapters Sheet Trigger */}
                  <button
                    type="button"
                    onClick={() => setMobileChapterDrawerOpen(true)}
                    className="lg:hidden min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 shadow-xs shrink-0 cursor-pointer"
                  >
                    <Layers className="w-4 h-4" aria-hidden="true" />
                    <span className="max-w-[96px] truncate">
                      {selectedChapter ? selectedChapter : 'Chapters'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                  </button>
                </div>

                {/* Row 2: Mobile 2-Col Grid / Desktop Inline Selects for Branch, Year, Type, Exam */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <select
                    value={selectedBranch}
                    onChange={(e) => {
                      setSelectedBranch(e.target.value as ChemistrySubjectBranch | 'All');
                      setSelectedChapter(null);
                      setSelectedTopic(null);
                    }}
                    aria-label="Filter by Chemistry branch"
                    className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="All">All Branches</option>
                    {SUBJECT_BRANCHES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    aria-label="Filter by exam year"
                    className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="all">All Years</option>
                    {availableYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y} PYQ
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    aria-label="Filter by question type"
                    className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="All">All Types</option>
                    <option value="MCQ">MCQ (1M)</option>
                    <option value="Assertion-Reason">Assertion-Reason</option>
                    <option value="VSA">VSA (2M)</option>
                    <option value="SA">SA (3M)</option>
                    <option value="Case-Based">Case-Based (4M)</option>
                    <option value="LA">LA (5M)</option>
                  </select>

                  {/* Segmented Exam Control (Single-Line Guaranteed on Mobile) */}
                  <div className="col-span-2 sm:col-span-1 flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(['all', 'Main', 'Compartment'] as const).map((ex) => {
                      const active = selectedExam === ex;
                      return (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => setSelectedExam(ex)}
                          className={`flex-1 sm:flex-initial min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {ex === 'all' ? 'All Papers' : ex === 'Compartment' ? 'Comp' : 'Main'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Row 3: Scrollable Vivid Status Tabs + Utility Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
                    {(
                      [
                        {
                          id: 'all',
                          label: 'All',
                          count: questions.length,
                          activeClass: 'from-slate-800 to-slate-900 text-white',
                        },
                        {
                          id: 'remaining',
                          label: 'Remaining',
                          count: remainingCount,
                          activeClass: 'from-sky-500 to-blue-600 text-white',
                        },
                        {
                          id: 'completed',
                          label: 'Completed',
                          count: completedCount,
                          activeClass: 'from-emerald-500 to-teal-600 text-white',
                        },
                        {
                          id: 'flagged',
                          label: 'Flagged',
                          count: flaggedCount,
                          activeClass: 'from-amber-500 to-orange-600 text-white',
                        },
                      ] as const
                    ).map((st) => {
                      const isSelected = statusFilter === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStatusFilter(st.id)}
                          className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? `bg-gradient-to-r ${st.activeClass} shadow-xs`
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                          }`}
                        >
                          <span>{st.label}</span>
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                            }`}
                          >
                            {st.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowTimerDeck((v) => !v)}
                      className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                        showTimerDeck
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Timer</span>
                    </button>

                    {!(
                      typeof window !== 'undefined' &&
                      Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())
                    ) && (
                      <a
                        href={`${apkStatus?.url || '/downloads/ChemBank12-offline.apk'}?v=${encodeURIComponent(apkStatus?.builtAt || 'latest')}`}
                        download="ChemBank12-offline.apk"
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 whitespace-nowrap shadow-xs"
                      >
                        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Offline APK</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleDownloadCompiledPdf}
                      disabled={filteredQuestions.length === 0}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PDF</span>
                    </button>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Scope & Totals Line */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                  <span className="truncate">
                    Scope: <strong className="text-slate-800">{selectedBranch}</strong>
                    {selectedChapter ? ` › ${selectedChapter}` : ''}
                    {selectedTopic ? ` › ${selectedTopic}` : ''}
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums shrink-0">
                    Showing <strong>{visibleQuestions.length}</strong> of{' '}
                    <strong>{filteredQuestions.length}</strong> ({questions.length} total)
                  </span>
                </div>
              </section>

              {showTimerDeck && (
                <PracticeTimerDeck onClose={() => setShowTimerDeck(false)} />
              )}

              {/* Focused Question Banner (when opened directly from Android Widget) */}
              {focusedQuestionId && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-900">
                    Viewing pinned question opened from home widget
                  </span>
                  <button
                    type="button"
                    onClick={() => setFocusedQuestionId(null)}
                    className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    Show Full Question Bank
                  </button>
                </div>
              )}

              {/* Dedicated Flagged Question Revision Area */}
              {statusFilter === 'flagged' && flaggedBreakdown.total > 0 && (
                <section
                  aria-label="Flagged Revision Area"
                  className="bg-gradient-to-br from-amber-50 via-orange-50/70 to-white border border-amber-300 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                        <Flag className="w-4 h-4 fill-amber-500 text-amber-600" aria-hidden="true" />
                        <span>Flagged Revision Deck</span>
                      </div>
                      <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                        {flaggedBreakdown.total} Flagged Question
                        {flaggedBreakdown.total === 1 ? '' : 's'} ·{' '}
                        <span className="text-amber-700">{flaggedBreakdown.pending} pending review</span>
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 pt-0.5">
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 font-semibold font-mono tabular-nums">
                          Physical: {flaggedBreakdown.physical}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-900 font-semibold font-mono tabular-nums">
                          Inorganic: {flaggedBreakdown.inorganic}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold font-mono tabular-nums">
                          Organic: {flaggedBreakdown.organic}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-semibold font-mono tabular-nums">
                          Done: {flaggedBreakdown.done}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {hasNonStatusFilters && filteredQuestions.length < flaggedBreakdown.total && (
                        <button
                          type="button"
                          onClick={clearNonStatusFilters}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 cursor-pointer"
                        >
                          Show All {flaggedBreakdown.total} Flagged
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setQuizFlaggedOnly(true);
                          setActiveTab('quiz');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 shadow-xs cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                        <span>Practice Flagged Quiz</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadCompiledPdf}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                        <span>Export PDF</span>
                      </button>

                      {!confirmClearFlags ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClearFlags(true)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Clear Flags</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 bg-rose-100 border border-rose-300 px-2.5 py-1 rounded-xl">
                          <button
                            type="button"
                            onClick={handleClearAllFlags}
                            className="text-xs font-extrabold text-rose-800 hover:underline cursor-pointer"
                          >
                            Confirm Clear
                          </button>
                          <span className="text-rose-400">·</span>
                          <button
                            type="button"
                            onClick={() => setConfirmClearFlags(false)}
                            className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Question Stream */}
              {questions.length === 0 ? (
                <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-3">
                  <p className="font-display text-lg font-bold text-slate-800">
                    Loading Chemistry Question Bank...
                  </p>
                  <p className="text-sm text-slate-500">
                    Reading bundled offline papers and answers.
                  </p>
                </div>
              ) : filteredQuestions.length === 0 ? (
                statusFilter === 'flagged' ? (
                  <div className="bg-gradient-to-br from-amber-50 to-white rounded-3xl p-8 sm:p-10 text-center border border-amber-200 space-y-3">
                    <Flag className="w-9 h-9 text-amber-500 mx-auto" aria-hidden="true" />
                    {flaggedBreakdown.total > 0 ? (
                      <>
                        <p className="font-display text-lg font-bold text-slate-900">
                          {flaggedBreakdown.total} flagged question
                          {flaggedBreakdown.total === 1 ? ' is' : 's are'} outside your active filters
                        </p>
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                          Clear your current chapter, year, type, or search filter to view all flagged questions.
                        </p>
                        <button
                          type="button"
                          onClick={clearNonStatusFilters}
                          className="min-h-[42px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold text-xs shadow-sm hover:brightness-105 cursor-pointer"
                        >
                          Show All {flaggedBreakdown.total} Flagged Questions
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="font-display text-lg font-bold text-slate-900">
                          No Flagged Questions Yet
                        </p>
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                          Tap the <strong className="text-amber-700">Flag</strong> button on any tough Chemistry question to build your custom offline revision & quiz list.
                        </p>
                        <button
                          type="button"
                          onClick={() => setStatusFilter('all')}
                          className="min-h-[42px] px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs shadow-sm hover:bg-indigo-700 cursor-pointer"
                        >
                          Browse Questions to Flag
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-3">
                    <Filter className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                    <p className="font-display text-lg font-bold text-slate-800">
                      No questions match your current filters.
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-4 sm:space-y-5">
                  {visibleQuestions.map((q, idx) => (
                    <QuestionCard
                      key={q.id}
                      question={q}
                      index={idx}
                      answer={answers[q.id]}
                      loadingAnswer={Boolean(loadingAnswerIds[q.id])}
                      answerError={answerErrors[q.id]}
                      progress={progress[q.id]}
                      typedAnswer={typedAnswers[q.id] ?? ''}
                      onRequestAnswer={handleRequestAnswer}
                      onToggleDone={handleToggleDone}
                      onToggleFlag={handleToggleFlag}
                      onTypedAnswerChange={handleTypedAnswerChange}
                    />
                  ))}

                  {visibleQuestions.length < filteredQuestions.length && (
                    <div className="pt-2 pb-6 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                        className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-sky-500 via-indigo-600 to-violet-600 hover:brightness-105 shadow-md cursor-pointer transition-transform active:scale-98"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>
                          Load Next {Math.min(PAGE_SIZE, filteredQuestions.length - visibleQuestions.length)} Questions (
                          {filteredQuestions.length - visibleQuestions.length} remaining)
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Animated Chapter & Topic Bottom/Side Drawer */}
      <AnimatePresence>
        {mobileChapterDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end sm:items-center justify-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileChapterDrawerOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="relative z-10 w-full max-w-lg max-h-[85vh] bg-slate-50 rounded-t-3xl sm:rounded-3xl p-4 shadow-2xl overflow-y-auto chem-scroll"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between mb-3 px-1">
                <h2 className="font-display font-bold text-base text-slate-900">
                  Browse by Branch & Chapter
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileChapterDrawerOpen(false)}
                  aria-label="Close chapter drawer"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <ChapterSidebar
                chapters={chapterBuckets}
                selectedBranch={selectedBranch}
                selectedChapter={selectedChapter}
                selectedTopic={selectedTopic}
                progress={progress}
                onSelectBranch={setSelectedBranch}
                onSelectChapter={(ch) => {
                  setSelectedChapter(ch);
                  setSelectedTopic(null);
                  if (ch === null) setMobileChapterDrawerOpen(false);
                }}
                onSelectTopic={(ch, tp) => {
                  setSelectedChapter(ch);
                  setSelectedTopic(tp);
                  setMobileChapterDrawerOpen(false);
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
