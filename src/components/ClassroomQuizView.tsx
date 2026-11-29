import { Award, CheckCircle2, Clock, Eye, EyeOff, Flag, Image as ImageIcon, Loader2, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getVisualSheetForChapter,
  isDefinitionQuestion,
  SUBJECT_BRANCHES,
  type ChemistrySubjectBranch,
  type ExtractedQuestion,
  type QuestionAnswer,
  type QuizAttemptRecord,
} from '../types/chemistry';
import { renderAnswerSheetImage } from '../utils/answerImageRenderer';
import type { ChapterBucket } from '../utils/grouping';

interface ClassroomQuizViewProps {
  chapters: ChapterBucket[];
  answers: Record<string, QuestionAnswer>;
  typedAnswers: Record<string, string>;
  quizAttempts: QuizAttemptRecord[];
  onChangeTypedAnswer: (questionId: string, text: string) => void;
  onRequestAnswer: (question: ExtractedQuestion) => Promise<QuestionAnswer>;
  onSaveQuizAttempt: (attempt: QuizAttemptRecord) => void;
}

type PaceMode = 'auto_marks' | 'fixed_60' | 'fixed_180' | 'untimed';

function getQuestionPaceSeconds(q: ExtractedQuestion, mode: PaceMode): number | null {
  if (mode === 'untimed') return null;
  if (mode === 'fixed_60') return 60;
  if (mode === 'fixed_180') return 180;
  if (q.marks <= 1) return 90;
  if (q.marks === 2) return 180;
  if (q.marks === 3) return 300;
  return 480;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ClassroomQuizView({
  chapters,
  answers,
  typedAnswers,
  quizAttempts,
  onChangeTypedAnswer,
  onRequestAnswer,
  onSaveQuizAttempt,
}: ClassroomQuizViewProps) {
  const [selectedBranch, setSelectedBranch] = useState<ChemistrySubjectBranch | 'All'>('All');
  const [selectedChapterName, setSelectedChapterName] = useState<string>('');
  const [selectedTopicName, setSelectedTopicName] = useState<string>('ALL_TOPICS');
  const [paceMode, setPaceMode] = useState<PaceMode>('auto_marks');

  // Active quiz session state
  const [quizQuestions, setQuizQuestions] = useState<ExtractedQuestion[]>([]);
  const [quizTitle, setQuizTitle] = useState<string>('');
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [selectedMcqOptions, setSelectedMcqOptions] = useState<Record<string, string>>({});
  const [awardedMarks, setAwardedMarks] = useState<Record<string, number>>({});
  const [perQuestionSeconds, setPerQuestionSeconds] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showChapterVisual, setShowChapterVisual] = useState<boolean>(false);
  const [loadingAnsId, setLoadingAnsId] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState<boolean>(false);

  const branchChapters = useMemo(() => {
    if (selectedBranch === 'All') return chapters;
    return chapters.filter((c) => c.branch === selectedBranch);
  }, [chapters, selectedBranch]);

  const activeChapterObj = useMemo(() => {
    return (
      branchChapters.find((c) => c.chapter === selectedChapterName) || branchChapters[0] || null
    );
  }, [branchChapters, selectedChapterName]);

  const availableTopics = useMemo(
    () => activeChapterObj?.topics || [],
    [activeChapterObj],
  );

  const setupQuestions = useMemo(() => {
    if (!activeChapterObj) return [];
    if (selectedTopicName === 'ALL_TOPICS') {
      return activeChapterObj.topics.flatMap((t) => t.questions);
    }
    const topicBucket = activeChapterObj.topics.find((t) => t.topic === selectedTopicName);
    return topicBucket ? topicBucket.questions : [];
  }, [activeChapterObj, selectedTopicName]);

  const activeQuestion = quizQuestions[currentIdx] || null;
  const isQuizActive = quizQuestions.length > 0 && !isFinished;

  // Tick per-question elapsed time every second while quiz is active
  useEffect(() => {
    if (!isQuizActive || !activeQuestion) return;
    const qId = activeQuestion.id;
    const interval = window.setInterval(() => {
      setPerQuestionSeconds((prev) => ({
        ...prev,
        [qId]: (prev[qId] || 0) + 1,
      }));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isQuizActive, activeQuestion]);

  const startQuiz = () => {
    if (setupQuestions.length === 0 || !activeChapterObj) return;
    const title =
      selectedTopicName === 'ALL_TOPICS'
        ? `${activeChapterObj.chapter} — Full Chapter Quiz`
        : `${activeChapterObj.chapter} · ${selectedTopicName}`;
    setQuizQuestions(setupQuestions);
    setQuizTitle(title);
    setCurrentIdx(0);
    setSelectedMcqOptions({});
    setAwardedMarks({});
    setPerQuestionSeconds({});
    setFlaggedIds({});
    setRevealedIds({});
    setShowChapterVisual(false);
    setAnswerError(null);
    setIsFinished(false);
  };

  const handleRevealQuizAnswer = async (q: ExtractedQuestion) => {
    if (revealedIds[q.id]) {
      setRevealedIds((prev) => ({ ...prev, [q.id]: false }));
      return;
    }
    setAnswerError(null);
    let ans = answers[q.id];
    if (!ans) {
      setLoadingAnsId(q.id);
      try {
        ans = await onRequestAnswer(q);
      } catch (err) {
        setAnswerError(
          err instanceof Error ? err.message : 'Unable to fetch answer while offline',
        );
        setLoadingAnsId(null);
        return;
      }
      setLoadingAnsId(null);
    }
    setRevealedIds((prev) => ({ ...prev, [q.id]: true }));

    // Auto-suggest MCQ score if option was picked
    if (ans.correctOption && selectedMcqOptions[q.id] && awardedMarks[q.id] === undefined) {
      const pickedLetter = selectedMcqOptions[q.id].trim().slice(0, 3).toUpperCase();
      const correctLetter = ans.correctOption.trim().slice(0, 3).toUpperCase();
      const isMatch =
        pickedLetter === correctLetter ||
        ans.correctOption.toLowerCase().includes(selectedMcqOptions[q.id].toLowerCase().slice(0, 12));
      setAwardedMarks((prev) => ({ ...prev, [q.id]: isMatch ? q.marks : 0 }));
    }
  };

  const handleFinishQuiz = () => {
    const maxMarks = quizQuestions.reduce((s, q) => s + q.marks, 0);
    const scoredMarks = quizQuestions.reduce((s, q) => s + (awardedMarks[q.id] ?? 0), 0);
    const totalSeconds = quizQuestions.reduce(
      (s, q) => s + (perQuestionSeconds[q.id] || 0),
      0,
    );

    const record: QuizAttemptRecord = {
      id: `quiz_${Date.now()}`,
      title: quizTitle,
      scopeLabel:
        selectedTopicName === 'ALL_TOPICS' ? 'Chapter Quiz' : `Topic: ${selectedTopicName}`,
      branch: selectedBranch,
      chapter: activeChapterObj?.chapter,
      topic: selectedTopicName === 'ALL_TOPICS' ? undefined : selectedTopicName,
      totalQuestions: quizQuestions.length,
      maxMarks,
      scoredMarks,
      totalSeconds,
      avgSecondsPerQuestion:
        quizQuestions.length > 0 ? Math.round(totalSeconds / quizQuestions.length) : 0,
      completedAt: Date.now(),
    };

    onSaveQuizAttempt(record);
    setIsFinished(true);
  };

  const resetQuiz = () => {
    setQuizQuestions([]);
    setIsFinished(false);
  };

  if (chapters.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Classroom Quiz Ready After Paper Extraction
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Extract at least one Chemistry question paper from Paper Sync to launch timed
          Chapter-wise and Topic-wise Classroom Marks quizzes.
        </p>
      </div>
    );
  }

  // Results Screen
  if (isFinished && quizQuestions.length > 0) {
    const maxMarks = quizQuestions.reduce((s, q) => s + q.marks, 0);
    const scoredMarks = quizQuestions.reduce((s, q) => s + (awardedMarks[q.id] ?? 0), 0);
    const totalSeconds = quizQuestions.reduce(
      (s, q) => s + (perQuestionSeconds[q.id] || 0),
      0,
    );
    const pct = maxMarks > 0 ? Math.round((scoredMarks / maxMarks) * 100) : 0;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs font-mono font-semibold text-sky-700 uppercase">
                Classroom Marks Report
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
                {quizTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={resetQuiz}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Quiz</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-5">
            <div>
              <p className="text-xs text-slate-500">Marks Scored</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {scoredMarks} / {maxMarks}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
                {pct}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Time</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatDuration(totalSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Avg / Question</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatDuration(Math.round(totalSeconds / quizQuestions.length))}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">#</th>
                <th className="py-2.5 px-4">Topic</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4 text-right">Time</th>
                <th className="py-2.5 px-4 text-right">Marks Awarded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {quizQuestions.map((q, idx) => (
                <tr key={q.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900">
                    Q{idx + 1}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{q.topic}</td>
                  <td className="py-2.5 px-4 text-slate-500">{q.questionType}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatDuration(perQuestionSeconds[q.id] || 0)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {awardedMarks[q.id] ?? 0} / {q.marks}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Active Classroom Focus Mode
  if (isQuizActive && activeQuestion) {
    const qElapsed = perQuestionSeconds[activeQuestion.id] || 0;
    const paceLimit = getQuestionPaceSeconds(activeQuestion, paceMode);
    const overPace = paceLimit !== null && qElapsed > paceLimit;
    const totalElapsed = Object.values(perQuestionSeconds).reduce((a, b) => a + b, 0);
    const totalScoredSoFar = quizQuestions.reduce(
      (s, q) => s + (awardedMarks[q.id] ?? 0),
      0,
    );
    const totalMaxMarks = quizQuestions.reduce((s, q) => s + q.marks, 0);

    const isDefinition = isDefinitionQuestion(activeQuestion);
    const isObjective =
      activeQuestion.questionType === 'MCQ' ||
      activeQuestion.questionType === 'Assertion-Reason';
    const currentAnswer = answers[activeQuestion.id];
    const isRevealed = Boolean(revealedIds[activeQuestion.id]);
    const answerPng =
      isRevealed && currentAnswer
        ? renderAnswerSheetImage(activeQuestion, currentAnswer)
        : '';
    const chapterSheet = getVisualSheetForChapter(activeQuestion.chapter);

    const markSteps: number[] = [];
    for (let m = 0; m <= activeQuestion.marks; m += 0.5) {
      markSteps.push(m);
    }

    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">
              {activeQuestion.chapter} · {activeQuestion.topic}
            </p>
            <h1 className="font-display text-lg font-bold text-slate-900">
              Question {currentIdx + 1} of {quizQuestions.length}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-[11px] text-slate-500">Question Time</p>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    overPace ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {formatDuration(qElapsed)}
                </span>
                {paceLimit !== null && (
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    / {formatDuration(paceLimit)} {overPace ? 'Over Pace' : ''}
                  </span>
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] text-slate-500">Quiz Total</p>
              <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                {formatDuration(totalElapsed)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-slate-500">Marks Entered</p>
              <p className="font-mono text-base font-semibold text-sky-700 tabular-nums">
                {totalScoredSoFar} / {totalMaxMarks}
              </p>
            </div>

            <button
              type="button"
              onClick={handleFinishQuiz}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Finish & Score
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 tabular-nums">
                <span>
                  {activeQuestion.year} {activeQuestion.examType}
                </span>
                <span aria-hidden="true">·</span>
                <span>Set {activeQuestion.setCode}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeQuestion.marks} Mark{activeQuestion.marks === 1 ? '' : 's'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{isDefinition ? 'Definition' : activeQuestion.questionType}</span>
              </div>

              <button
                type="button"
                onClick={() =>
                  setFlaggedIds((prev) => ({
                    ...prev,
                    [activeQuestion.id]: !prev[activeQuestion.id],
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border cursor-pointer ${
                  flaggedIds[activeQuestion.id]
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{flaggedIds[activeQuestion.id] ? 'Flagged' : 'Flag'}</span>
              </button>
            </div>

            <div className="max-w-[75ch] text-[15.5px] leading-[1.7] text-slate-900 whitespace-pre-line">
              {activeQuestion.fullText}
            </div>

            {activeQuestion.options && activeQuestion.options.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5">
                {activeQuestion.options.map((opt, idx) => {
                  const isPicked = selectedMcqOptions[activeQuestion.id] === opt;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setSelectedMcqOptions((prev) => ({
                          ...prev,
                          [activeQuestion.id]: opt,
                        }))
                      }
                      className={`w-full text-left px-4 py-3 text-sm rounded-lg border transition-colors cursor-pointer ${
                        isPicked
                          ? 'border-sky-600 bg-sky-50 text-sky-950 font-medium'
                          : 'border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {activeQuestion.subParts && activeQuestion.subParts.length > 0 && (
              <div className="space-y-2 pl-4 border-t border-slate-100 pt-3">
                {activeQuestion.subParts.map((sp, i) => (
                  <div key={i} className="text-sm leading-relaxed text-slate-800">
                    <span className="font-semibold text-slate-900 mr-1.5">{sp.label}</span>
                    <span>{sp.text}</span>
                  </div>
                ))}
              </div>
            )}

            {!isObjective && !isDefinition && (
              <div className="pt-2">
                <label className="block text-xs font-medium text-slate-500 mb-1.5">
                  Classroom Answer Space
                </label>
                <textarea
                  rows={5}
                  value={typedAnswers[activeQuestion.id] || ''}
                  onChange={(e) => onChangeTypedAnswer(activeQuestion.id, e.target.value)}
                  placeholder="Write your full solution here before checking the answer..."
                  className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-600"
                />
              </div>
            )}

            {/* Self-Assessment Classroom Marks Bar */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Award Marks:
                </span>
                {markSteps.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setAwardedMarks((prev) => ({
                        ...prev,
                        [activeQuestion.id]: val,
                      }))
                    }
                    className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                      awardedMarks[activeQuestion.id] === val
                        ? 'border-sky-600 bg-sky-600 text-white font-semibold'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRevealQuizAnswer(activeQuestion)}
                  disabled={loadingAnsId === activeQuestion.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                >
                  {loadingAnsId === activeQuestion.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : isRevealed ? (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{isRevealed ? 'Hide Answer' : 'Show Answer'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowChapterVisual((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chapter Sheet</span>
                </button>
              </div>
            </div>

            {answerError && <p className="text-xs text-rose-700">{answerError}</p>}

            {isRevealed && answerPng && (
              <div className="pt-3 border-t border-slate-100">
                <img
                  src={answerPng}
                  alt={`Answer image for ${activeQuestion.topic}`}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-lg border border-slate-200"
                />
              </div>
            )}

            {showChapterVisual && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-700">{chapterSheet.title}</p>
                <img
                  src={chapterSheet.imagePath}
                  alt={chapterSheet.title}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-lg border border-slate-200"
                />
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>

              {currentIdx < quizQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(quizQuestions.length - 1, i + 1))}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 cursor-pointer"
                >
                  Next Question
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishQuiz}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                >
                  Submit Classroom Quiz
                </button>
              )}
            </div>
          </div>

          <aside className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Question Palette
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {Object.keys(awardedMarks).length}/{quizQuestions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {quizQuestions.map((q, idx) => {
                const isCurrent = idx === currentIdx;
                const isScored = awardedMarks[q.id] !== undefined;
                const isFlagged = Boolean(flaggedIds[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-sky-600 bg-sky-600 text-white font-semibold'
                        : isFlagged
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : isScored
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={resetQuiz}
              className="w-full py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Exit Quiz
            </button>
          </aside>
        </div>
      </div>
    );
  }

  // Classroom Quiz Setup & Recent Attempts
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Classroom Focus Quiz & Marks Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Run a timed per-question quiz by Subject Branch, Chapter, or individual Topic,
            check answers as visual answer sheets, and record your marks offline.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              1. Chemistry Subject Branch
            </label>
            <select
              value={selectedBranch}
              onChange={(e) => {
                setSelectedBranch(e.target.value as ChemistrySubjectBranch | 'All');
                setSelectedChapterName('');
                setSelectedTopicName('ALL_TOPICS');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="All">All Chemistry Branches</option>
              {SUBJECT_BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              2. Chapter (Lesson)
            </label>
            <select
              value={activeChapterObj?.chapter || ''}
              onChange={(e) => {
                setSelectedChapterName(e.target.value);
                setSelectedTopicName('ALL_TOPICS');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              {branchChapters.map((c) => (
                <option key={c.chapter} value={c.chapter}>
                  {c.chapter} ({c.totalQuestions} Qs)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              3. Topic inside Chapter
            </label>
            <select
              value={selectedTopicName}
              onChange={(e) => setSelectedTopicName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="ALL_TOPICS">
                All Topics in Chapter ({activeChapterObj?.totalQuestions || 0} Qs)
              </option>
              {availableTopics.map((t) => (
                <option key={t.topic} value={t.topic}>
                  {t.topic} ({t.questions.length} Qs)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 mr-1">
              Per-Question Timer:
            </span>
            {(
              [
                { id: 'auto_marks', label: 'Auto by Marks (1.5m–8m)' },
                { id: 'fixed_60', label: '60s / Q' },
                { id: 'fixed_180', label: '3m / Q' },
                { id: 'untimed', label: 'Stopwatch Only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaceMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  paceMode === opt.id
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={setupQuestions.length === 0}
            onClick={startQuiz}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>
              Start Classroom Quiz ({setupQuestions.length} Qs ·{' '}
              {setupQuestions.reduce((s, q) => s + q.marks, 0)} Marks)
            </span>
          </button>
        </div>
      </section>

      {quizAttempts.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2">
            <Award className="w-4 h-4 text-sky-700" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Recorded Classroom Quiz Scores (Saved Offline)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Quiz Scope</th>
                  <th className="py-2.5 px-4 text-right">Questions</th>
                  <th className="py-2.5 px-4 text-right">Score</th>
                  <th className="py-2.5 px-4 text-right">Avg Time / Q</th>
                  <th className="py-2.5 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {quizAttempts.slice(0, 15).map((att) => (
                  <tr key={att.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {att.title}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {att.totalQuestions}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {att.scoredMarks}/{att.maxMarks}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatDuration(att.avgSecondsPerQuestion)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {new Date(att.completedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
