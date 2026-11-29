import {
  BookOpen,
  Download,
  FileText,
  FolderSync,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChapterSidebar } from './components/ChapterSidebar';
import { ClassroomQuizView } from './components/ClassroomQuizView';
import { OfflineBanner } from './components/OfflineBanner';
import { PaperSyncPanel } from './components/PaperSyncPanel';
import { PracticeTimerDeck } from './components/PracticeTimerDeck';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuestionCard } from './components/QuestionCard';
import { TopBar, type ActiveWorkspaceTab } from './components/TopBar';
import { Capacitor } from '@capacitor/core';
import {
  CHAPTER_VISUAL_SHEETS,
  getChapterBranch,
  getVisualSheetForChapter,
  SUBJECT_BRANCHES,
  type ApkBuildStatus,
  type ChemistrySubjectBranch,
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

export default function App() {
  const isNativeApk = Capacitor.isNativePlatform();
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('bank');
  const [showTimer, setShowTimer] = useState<boolean>(false);
  const [showAllSheetsModal, setShowAllSheetsModal] = useState<boolean>(false);

  const [papers, setPapers] = useState<PaperCatalogItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState<string>(
    'https://nextcloud.sudharshans.me/s/12-question-papers',
  );
  const [papersLoading, setPapersLoading] = useState<boolean>(true);
  const [papersError, setPapersError] = useState<string | null>(null);

  const [questions, setQuestions] = useState<ExtractedQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [typedAnswers, setTypedAnswers] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<ProgressMap>({});
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const [preCachingAnswers, setPreCachingAnswers] = useState<boolean>(false);
  const [apkStatus, setApkStatus] = useState<ApkBuildStatus | null>(null);

  const [batch, setBatch] = useState<ExtractionBatchState>({
    active: false,
    total: 0,
    completed: 0,
    failed: 0,
    currentPaperIds: [],
  });

  const [selectedBranch, setSelectedBranch] = useState<ChemistrySubjectBranch | 'All'>('All');
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'remaining' | 'done' | 'flagged'
  >('all');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Hydrate offline IndexedDB cache (and pre-bundled static offline JSON) immediately so app works without internet
  useEffect(() => {
    let active = true;
    void (async () => {
      const [
        cachedPapers,
        cachedQuestions,
        cachedAnswers,
        cachedTyped,
        cachedProgress,
        cachedAttempts,
      ] = await Promise.all([
        offlineDb.getPapers(),
        offlineDb.getQuestions(),
        offlineDb.getAnswers(),
        offlineDb.getTypedAnswers(),
        offlineDb.getProgress(),
        offlineDb.getQuizAttempts(),
      ]);

      if (!active) return;
      if (cachedPapers.length > 0) setPapers(cachedPapers);
      if (cachedQuestions.length > 0) {
        setQuestions(cachedQuestions);
      }

      try {
        const bundleRes = await fetch('/offline-chemistry-bank.json');
        if (bundleRes.ok) {
          const bundle = await bundleRes.json();
          if (
            active &&
            Array.isArray(bundle.questions) &&
            bundle.questions.length > cachedQuestions.length
          ) {
            setQuestions(bundle.questions);
            void offlineDb.saveQuestions(bundle.questions);
          }
          if (active && bundle.answers && typeof bundle.answers === 'object') {
            setAnswers((prev) => {
              const merged = { ...bundle.answers, ...cachedAnswers, ...prev };
              void offlineDb.saveAnswers(merged);
              return merged;
            });
          }
        }
      } catch {
        // Static bundle optional when empty
      }

      if (Object.keys(cachedAnswers).length > 0) {
        setAnswers((prev) => ({ ...prev, ...cachedAnswers }));
      }
      if (Object.keys(cachedTyped).length > 0) setTypedAnswers(cachedTyped);
      if (Object.keys(cachedProgress).length > 0) setProgress(cachedProgress);
      if (cachedAttempts.length > 0) setQuizAttempts(cachedAttempts);
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const fetchApkStatus = useCallback(async () => {
    if (isNativeApk) return;
    try {
      const res = await fetch('/api/apk/status');
      if (res.ok) {
        const data = (await res.json()) as ApkBuildStatus;
        setApkStatus(data);
      }
    } catch {
      // Ignore while offline
    }
  }, [isNativeApk]);

  const handleBuildApk = useCallback(async () => {
    if (isNativeApk) return;
    try {
      const res = await fetch('/api/apk/build', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as ApkBuildStatus;
        setApkStatus(data);
      }
    } catch {
      // Ignore while offline
    }
  }, [isNativeApk]);

  const fetchPapers = useCallback(async (refresh = false) => {
    if (isNativeApk) {
      setPapersLoading(false);
      return;
    }
    setPapersLoading(true);
    setPapersError(null);
    try {
      const res = await fetch(`/api/papers${refresh ? '?refresh=true' : ''}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load Nextcloud Chemistry catalog');
      }
      const nextPapers = data.papers || [];
      setPapers(nextPapers);
      void offlineDb.savePapers(nextPapers);
      if (data.sourceUrl) setSourceUrl(data.sourceUrl);
      if (data.batch) setBatch(data.batch);
    } catch (err) {
      if (navigator.onLine) {
        setPapersError(err instanceof Error ? err.message : 'Failed to connect to server');
      }
    } finally {
      setPapersLoading(false);
    }
  }, [isNativeApk]);

  const fetchQuestionsAndAnswers = useCallback(async () => {
    if (isNativeApk) return;
    try {
      const [qRes, aRes] = await Promise.all([
        fetch('/api/questions'),
        fetch('/api/answers'),
      ]);
      if (qRes.ok) {
        const qData = await qRes.json();
        if (Array.isArray(qData.questions) && qData.questions.length > 0) {
          setQuestions(qData.questions);
          void offlineDb.saveQuestions(qData.questions);
        }
        if (qData.batch) setBatch(qData.batch);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        if (aData.answers && typeof aData.answers === 'object') {
          setAnswers((prev) => {
            const merged = { ...prev, ...aData.answers };
            void offlineDb.saveAnswers(merged);
            return merged;
          });
        }
      }
    } catch {
      // Offline fallback already hydrated from IndexedDB
    }
  }, [isNativeApk]);

  useEffect(() => {
    if (isNativeApk) {
      setPapersLoading(false);
      return;
    }
    void fetchPapers();
    void fetchQuestionsAndAnswers();
    void fetchApkStatus();
  }, [isNativeApk, fetchPapers, fetchQuestionsAndAnswers, fetchApkStatus]);

  useEffect(() => {
    if (isNativeApk || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/extract/stream');

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as ExtractionStreamEvent;
        if (payload.batch) setBatch(payload.batch);

        if (payload.paper) {
          setPapers((prev) => {
            const next = prev.map((p) =>
              p.id === payload.paper!.id ? payload.paper! : p,
            );
            void offlineDb.savePapers(next);
            return next;
          });
        }

        if (payload.type === 'batch_start' || payload.type === 'paper_done') {
          setPapersError(null);
        }

        if (
          payload.type === 'paper_done' ||
          payload.type === 'batch_complete' ||
          payload.type === 'batch_cancelled'
        ) {
          void fetchQuestionsAndAnswers();
          if (payload.type === 'batch_complete') {
            void fetchPapers();
          }
        }

        if (payload.type === 'paper_error' && payload.error) {
          setPapersError(payload.error);
        }
      } catch {
        // Ignore malformed SSE frames
      }
    };

    return () => {
      es.close();
    };
  }, [isNativeApk, fetchQuestionsAndAnswers, fetchPapers]);

  useEffect(() => {
    if (isNativeApk || !batch.active) return;
    const timer = window.setInterval(() => {
      void fetchQuestionsAndAnswers();
      void fetchPapers();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [isNativeApk, batch.active, fetchQuestionsAndAnswers, fetchPapers]);

  useEffect(() => {
    if (isNativeApk || !apkStatus?.building) return;
    const timer = window.setInterval(() => {
      void fetchApkStatus();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isNativeApk, apkStatus?.building, fetchApkStatus]);

  useEffect(() => {
    if (!hydrated) return;
    void offlineDb.saveProgress(progress);
  }, [progress, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void offlineDb.saveTypedAnswers(typedAnswers);
  }, [typedAnswers, hydrated]);

  const handleToggleDone = useCallback((questionId: string) => {
    setProgress((prev) => {
      const current = prev[questionId] || { completed: false, flagged: false, updatedAt: 0 };
      return {
        ...prev,
        [questionId]: {
          ...current,
          completed: !current.completed,
          updatedAt: Date.now(),
        },
      };
    });
  }, []);

  const handleToggleFlag = useCallback((questionId: string) => {
    setProgress((prev) => {
      const current = prev[questionId] || { completed: false, flagged: false, updatedAt: 0 };
      return {
        ...prev,
        [questionId]: {
          ...current,
          flagged: !current.flagged,
          updatedAt: Date.now(),
        },
      };
    });
  }, []);

  const handleChangeTypedAnswer = useCallback((questionId: string, text: string) => {
    setTypedAnswers((prev) => ({
      ...prev,
      [questionId]: text,
    }));
  }, []);

  const handleRequestAnswer = useCallback(
    async (question: ExtractedQuestion): Promise<QuestionAnswer> => {
      const existing = answers[question.id];
      if (existing) return existing;

      const res = await fetch(`/api/questions/${encodeURIComponent(question.id)}/answer`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Failed to generate Chemistry answer');
      }

      const nextAnswer = data.answer as QuestionAnswer;
      setAnswers((prev) => {
        const merged = { ...prev, [question.id]: nextAnswer };
        void offlineDb.saveAnswers(merged);
        return merged;
      });
      return nextAnswer;
    },
    [answers],
  );

  const handlePreCacheAnswers = useCallback(async () => {
    if (preCachingAnswers || questions.length === 0) return;
    const missing = questions.filter((q) => !answers[q.id]);
    if (missing.length === 0) {
      setStatusMessage('All extracted question answers are already cached offline.');
      window.setTimeout(() => setStatusMessage(null), 4000);
      return;
    }

    setPreCachingAnswers(true);
    let cachedNow = 0;
    try {
      const targetSlice = missing.slice(0, 25);
      for (const q of targetSlice) {
        try {
          await handleRequestAnswer(q);
          cachedNow += 1;
        } catch {
          // Continue caching remaining questions
        }
      }
      setStatusMessage(
        `Cached ${cachedNow} answer sheets locally for offline study (${
          missing.length - cachedNow > 0
            ? `${missing.length - cachedNow} remaining — click again to continue`
            : 'all complete'
        }).`,
      );
      window.setTimeout(() => setStatusMessage(null), 5000);
    } finally {
      setPreCachingAnswers(false);
    }
  }, [preCachingAnswers, questions, answers, handleRequestAnswer]);

  const handleSaveQuizAttempt = useCallback((attempt: QuizAttemptRecord) => {
    setQuizAttempts((prev) => {
      const next = [attempt, ...prev];
      void offlineDb.saveQuizAttempts(next);
      return next;
    });
  }, []);

  const handleStartBatch = useCallback(
    async (options: {
      paperIds?: string[];
      year?: number;
      includeVI?: boolean;
      force?: boolean;
    }) => {
      setPapersError(null);
      try {
        const res = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to start extraction');
        }
        if (data.batch) setBatch(data.batch);
        if (data.queued === 0) {
          setStatusMessage('Selected Chemistry papers are already extracted and up to date.');
          window.setTimeout(() => setStatusMessage(null), 4000);
        }
      } catch (err) {
        setPapersError(err instanceof Error ? err.message : 'Failed to start extraction');
      }
    },
    [],
  );

  const handleCancelBatch = useCallback(async () => {
    await fetch('/api/extract/cancel', { method: 'POST' });
  }, []);

  const handleClearPaperCache = useCallback(
    async (paperId: string) => {
      await fetch(`/api/cache/${encodeURIComponent(paperId)}`, { method: 'DELETE' });
      await fetchPapers();
      await fetchQuestionsAndAnswers();
    },
    [fetchPapers, fetchQuestionsAndAnswers],
  );

  const allChapters = useMemo(
    () => groupQuestionsByChapterAndTopic(questions, progress),
    [questions, progress],
  );

  const availableYears = useMemo(
    () => Array.from(new Set(questions.map((q) => q.year))).sort((a, b) => b - a),
    [questions],
  );

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (selectedBranch !== 'All' && getChapterBranch(q.chapter) !== selectedBranch) {
        return false;
      }
      if (yearFilter !== 'all' && String(q.year) !== yearFilter) return false;
      if (examFilter !== 'all' && q.examType !== examFilter) return false;
      if (typeFilter !== 'all' && q.questionType !== typeFilter) return false;

      const p = progress[q.id];
      if (statusFilter === 'remaining' && p?.completed) return false;
      if (statusFilter === 'done' && !p?.completed) return false;
      if (statusFilter === 'flagged' && !p?.flagged) return false;

      if (query) {
        const haystack = [
          q.chapter,
          q.topic,
          q.fullText,
          q.setCode,
          q.orAlternativeText || '',
          ...(q.options || []),
          ...(q.subParts?.map((sp) => sp.text) || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [
    questions,
    selectedBranch,
    yearFilter,
    examFilter,
    typeFilter,
    statusFilter,
    searchQuery,
    progress,
  ]);

  const filteredChapters = useMemo(
    () => groupQuestionsByChapterAndTopic(filteredQuestions, progress),
    [filteredQuestions, progress],
  );

  const displayedChapters = useMemo(() => {
    return filteredChapters
      .filter((ch) => !selectedChapter || ch.chapter === selectedChapter)
      .map((ch) => ({
        ...ch,
        topics: selectedTopic ? ch.topics.filter((t) => t.topic === selectedTopic) : ch.topics,
      }))
      .filter((ch) => ch.topics.length > 0);
  }, [filteredChapters, selectedChapter, selectedTopic]);

  const totalCompletedAll = useMemo(
    () => questions.filter((q) => progress[q.id]?.completed).length,
    [questions, progress],
  );

  const handleDownloadFullPdf = useCallback(() => {
    const targetChapters = displayedChapters.length > 0 ? displayedChapters : allChapters;
    if (targetChapters.length === 0) return;

    const subtitle = selectedChapter
      ? `${selectedChapter}${selectedTopic ? ` — ${selectedTopic}` : ''} | ${targetChapters.reduce((s, c) => s + c.topics.reduce((ts, t) => ts + t.questions.length, 0), 0)} Questions`
      : selectedBranch !== 'All'
        ? `${selectedBranch} | ${targetChapters.length} Chapters`
        : undefined;

    compileChemistryPdf({
      chapters: targetChapters,
      subtitle,
    });
  }, [displayedChapters, allChapters, selectedChapter, selectedTopic, selectedBranch]);

  const standardPaperCount = useMemo(
    () => papers.filter((p) => !p.isVisuallyImpaired).length,
    [papers],
  );

  const pendingStandardPapers = useMemo(
    () => papers.filter((p) => !p.isVisuallyImpaired && p.status !== 'extracted'),
    [papers],
  );

  const extractedStandardCount = standardPaperCount - pendingStandardPapers.length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        showTimer={showTimer}
        onToggleTimer={() => setShowTimer((t) => !t)}
        onDownloadPdf={handleDownloadFullPdf}
        canDownloadPdf={allChapters.length > 0}
        questionCount={filteredQuestions.length}
      />

      <main className="max-w-[1440px] mx-auto px-6 py-6">
        <OfflineBanner />
        {showTimer && <PracticeTimerDeck onClose={() => setShowTimer(false)} />}

        {statusMessage && (
          <div className="no-print mb-5 px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-700">
            {statusMessage}
          </div>
        )}

        {batch.active && activeTab !== 'sync' && (
          <div className="no-print mb-5 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-900">
                  Syncing All Chemistry Papers (2022–2026):
                </span>{' '}
                <span className="font-mono tabular-nums">
                  {extractedStandardCount} / {standardPaperCount} papers loaded ({questions.length} questions)
                </span>{' '}
                — chapters and topics update live.
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('sync')}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Progress
                </button>
                <button
                  type="button"
                  onClick={() => void handleCancelBatch()}
                  className="text-xs font-medium text-rose-700 hover:text-rose-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pause
                </button>
              </div>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 transition-all duration-300"
                style={{
                  width: `${
                    standardPaperCount > 0
                      ? Math.round((extractedStandardCount / standardPaperCount) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {!batch.active && pendingStandardPapers.length > 0 && questions.length > 0 && activeTab !== 'sync' && (
          <div className="no-print mb-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-700">
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {extractedStandardCount} of {standardPaperCount}
              </span>{' '}
              Chemistry papers extracted ({pendingStandardPapers.length} remaining across 2022–2026).
            </div>
            <button
              type="button"
              onClick={() => void handleStartBatch({ includeVI: false })}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Extract Remaining {pendingStandardPapers.length} Papers (All Years)
            </button>
          </div>
        )}

        {showAllSheetsModal && (
          <div className="no-print fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto p-4 md:p-8">
            <div className="max-w-5xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    All Chapters Visual Answer & Formula Sheets
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Offline-ready Chemistry reference answer diagrams covering Physical,
                    Inorganic, and Organic Chemistry.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllSheetsModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {CHAPTER_VISUAL_SHEETS.map((sheet) => (
                  <div
                    key={sheet.imagePath}
                    className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-slate-50/50"
                  >
                    <p className="text-xs font-semibold text-slate-900">{sheet.title}</p>
                    <img
                      src={sheet.imagePath}
                      alt={sheet.title}
                      referrerPolicy="no-referrer"
                      className="w-full rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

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
            onRefreshCatalog={() => void fetchPapers(true)}
            onStartBatch={handleStartBatch}
            onCancelBatch={handleCancelBatch}
            onClearPaperCache={handleClearPaperCache}
            onPreCacheAnswers={handlePreCacheAnswers}
            onDownloadOfflineHtml={() => downloadStandaloneOfflineHtml(questions, answers)}
            onBuildApk={handleBuildApk}
          />
        ) : activeTab === 'quiz' ? (
          <ClassroomQuizView
            chapters={allChapters}
            answers={answers}
            typedAnswers={typedAnswers}
            quizAttempts={quizAttempts}
            onChangeTypedAnswer={handleChangeTypedAnswer}
            onRequestAnswer={handleRequestAnswer}
            onSaveQuizAttempt={handleSaveQuizAttempt}
          />
        ) : questions.length === 0 ? (
          <section className="bg-white border border-slate-200 rounded-xl p-10 max-w-3xl mx-auto mt-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-3 text-sky-700">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Class 12 Chemistry Question Bank
                </span>
              </div>
              <PWAInstallButton />
            </div>

            <h1 className="font-display text-2xl font-bold text-slate-900 text-balance">
              Fetch & Organize Chemistry Question Papers by Subject, Chapter & Topic
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Connected to{' '}
              <span className="font-mono text-xs text-slate-800">{sourceUrl}</span>.{' '}
              {papersLoading
                ? 'Scanning Nextcloud for Chemistry question papers...'
                : `${standardPaperCount} standard Chemistry question papers (2022–2026 Main & Compartment) are ready to extract verbatim into Physical, Inorganic, and Organic Chemistry chapters.`}
            </p>

            {papersError && (
              <div className="mt-4 p-3 border border-rose-200 bg-rose-50 rounded-lg text-xs text-rose-800">
                {papersError}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {pendingStandardPapers.length > 0 && (
                <button
                  type="button"
                  disabled={batch.active || papersLoading}
                  onClick={() => void handleStartBatch({ includeVI: false })}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Extract All Chemistry Papers ({pendingStandardPapers.length} PDFs · 2022–2026)
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('sync')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderSync className="w-4 h-4" aria-hidden="true" />
                <span>Browse & Select All Papers</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAllSheetsModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                <span>All Chapter Answer Sheets</span>
              </button>
            </div>
          </section>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <ChapterSidebar
              chapters={allChapters}
              selectedBranch={selectedBranch}
              selectedChapter={selectedChapter}
              selectedTopic={selectedTopic}
              onSelectBranch={setSelectedBranch}
              onSelectChapter={(ch) => {
                setSelectedChapter(ch);
                setSelectedTopic(null);
              }}
              onSelectTopic={(ch, tp) => {
                setSelectedChapter(ch);
                setSelectedTopic(tp);
              }}
              totalQuestions={questions.length}
              totalCompleted={totalCompletedAll}
            />

            <div className="flex-1 min-w-0 w-full space-y-6">
              <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search questions, topics, chemical terms, or set code..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedBranch}
                      onChange={(e) => {
                        setSelectedBranch(e.target.value as ChemistrySubjectBranch | 'All');
                        setSelectedChapter(null);
                        setSelectedTopic(null);
                      }}
                      aria-label="Filter by Chemistry subject branch"
                      className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    >
                      <option value="All">All Subject Branches</option>
                      {SUBJECT_BRANCHES.map((branch) => (
                        <option key={branch} value={branch}>
                          {branch}
                        </option>
                      ))}
                    </select>

                    <select
                      value={yearFilter}
                      onChange={(e) => setYearFilter(e.target.value)}
                      aria-label="Filter by year"
                      className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    >
                      <option value="all">All Years</option>
                      {availableYears.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>

                    <select
                      value={examFilter}
                      onChange={(e) => setExamFilter(e.target.value)}
                      aria-label="Filter by exam"
                      className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    >
                      <option value="all">Main & Comp</option>
                      <option value="Main">Main</option>
                      <option value="Compartment">Compartment</option>
                    </select>

                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      aria-label="Filter by question type"
                      className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    >
                      <option value="all">All Types</option>
                      <option value="MCQ">MCQ</option>
                      <option value="Assertion-Reason">Assertion-Reason</option>
                      <option value="VSA">VSA (1-2M)</option>
                      <option value="SA">SA (3M)</option>
                      <option value="Case-Based">Case-Based (4M)</option>
                      <option value="LA">LA (5M)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'remaining', label: 'Remaining' },
                          { id: 'done', label: 'Completed' },
                          { id: 'flagged', label: 'Flagged' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStatusFilter(item.id)}
                          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            statusFilter === item.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAllSheetsModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chapter Answer Sheets</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadStandaloneOfflineHtml(questions, answers)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Offline App (.html)</span>
                    </button>

                    {!isNativeApk && apkStatus?.ready && (
                      <a
                        href={apkStatus.url}
                        download="ChemBank12-offline.apk"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download APK</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-500 font-mono tabular-nums">
                    <span>
                      {displayedChapters.length} chapters ·{' '}
                      {displayedChapters.reduce(
                        (sum, ch) =>
                          sum + ch.topics.reduce((tSum, t) => tSum + t.questions.length, 0),
                        0,
                      )}{' '}
                      questions shown
                    </span>

                    {selectedChapter && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChapter(null);
                          setSelectedTopic(null);
                        }}
                        className="font-sans text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
                      >
                        Clear Chapter Filter
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {displayedChapters.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No questions match your current filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedBranch('All');
                      setYearFilter('all');
                      setExamFilter('all');
                      setTypeFilter('all');
                      setStatusFilter('all');
                      setSelectedChapter(null);
                      setSelectedTopic(null);
                    }}
                    className="mt-3 px-4 py-2 text-xs font-semibold text-sky-700 border border-sky-200 rounded-lg hover:bg-sky-50 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="space-y-10">
                  {displayedChapters.map((chapterBucket, cIdx) => {
                    const sheet = getVisualSheetForChapter(chapterBucket.chapter);
                    return (
                      <section
                        key={chapterBucket.chapter}
                        className="chapter-print-section space-y-6"
                      >
                        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b-2 border-slate-900">
                          <div>
                            <p className="text-xs font-mono font-semibold text-sky-700 uppercase tracking-wider">
                              {chapterBucket.branch} · Chapter {cIdx + 1}
                            </p>
                            <h2 className="font-display text-2xl font-bold text-slate-900 mt-0.5 text-balance">
                              {chapterBucket.chapter}
                            </h2>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono text-xs text-slate-500 tabular-nums">
                              {chapterBucket.topics.length} topics ·{' '}
                              {chapterBucket.topics.reduce(
                                (s, t) => s + t.questions.length,
                                0,
                              )}{' '}
                              questions
                            </span>

                            <button
                              type="button"
                              onClick={() => setShowAllSheetsModal(true)}
                              title={`Open visual sheet: ${sheet.title}`}
                              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Visual Sheet</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                compileChemistryPdf({
                                  chapters: [chapterBucket],
                                  title: `${chapterBucket.chapter} — Question Bank`,
                                })
                              }
                              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chapter PDF</span>
                            </button>
                          </div>
                        </div>

                        <div className="space-y-8">
                          {chapterBucket.topics.map((topicBucket) => (
                            <div key={topicBucket.topic} className="space-y-3">
                              <div className="flex items-baseline justify-between gap-4 px-1">
                                <h3 className="font-display text-base font-semibold text-slate-900">
                                  {topicBucket.topic}
                                </h3>
                                <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                                  {topicBucket.completedCount}/{topicBucket.questions.length} done
                                </span>
                              </div>

                              <div className="space-y-3">
                                {topicBucket.questions.map((question, qIdx) => (
                                  <QuestionCard
                                    key={question.id}
                                    question={question}
                                    indexInTopic={qIdx}
                                    progress={progress[question.id]}
                                    typedAnswer={typedAnswers[question.id] || ''}
                                    cachedAnswer={answers[question.id]}
                                    onChangeTypedAnswer={handleChangeTypedAnswer}
                                    onRequestAnswer={handleRequestAnswer}
                                    onToggleDone={handleToggleDone}
                                    onToggleFlag={handleToggleFlag}
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
