import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import {
  CANONICAL_CHAPTERS,
  type ExtractedQuestion,
  type ProgressMap,
  type QuestionAnswer,
  type QuizAttemptRecord,
} from '../types/chemistry';

interface ClassroomQuizViewProps {
  questions: ExtractedQuestion[];
  answers: Record<string, QuestionAnswer>;
  progress?: ProgressMap;
  initialFlaggedOnly?: boolean;
  onConsumeInitialFlaggedOnly?: () => void;
  quizAttempts: QuizAttemptRecord[];
  onSaveAttempt: (attempt: QuizAttemptRecord) => void;
}

function optionLetter(val: string | undefined): string {
  if (!val) return '';
  const m = val.trim().match(/^\(?([A-Da-d])\)?(?:[\s.):-]|$)/);
  return m ? m[1].toUpperCase() : '';
}

export function ClassroomQuizView({
  questions,
  answers,
  progress = {},
  initialFlaggedOnly = false,
  onConsumeInitialFlaggedOnly,
  quizAttempts,
  onSaveAttempt,
}: ClassroomQuizViewProps) {
  const [selectedChapter, setSelectedChapter] = useState<string>('All');
  const [selectedTopic, setSelectedTopic] = useState<string>('All');
  const [modeFilter, setModeFilter] = useState<'objective' | 'all'>('objective');
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(initialFlaggedOnly);
  const [questionLimit, setQuestionLimit] = useState<number>(10);

  useEffect(() => {
    if (initialFlaggedOnly) {
      setFlaggedOnly(true);
      setModeFilter('all');
      setSelectedChapter('All');
      setSelectedTopic('All');
      setQuizActive(false);
      setQuizCompleted(false);
      onConsumeInitialFlaggedOnly?.();
    }
  }, [initialFlaggedOnly, onConsumeInitialFlaggedOnly]);

  const [quizActive, setQuizActive] = useState(false);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [quizPool, setQuizPool] = useState<ExtractedQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userSelections, setUserSelections] = useState<Record<string, string>>({});
  const [selfMarked, setSelfMarked] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);

  const availableChapters = useMemo(() => {
    const present = new Set(questions.map((q) => q.chapter));
    return CANONICAL_CHAPTERS.filter((ch) => present.has(ch));
  }, [questions]);

  const availableTopics = useMemo(() => {
    const subset =
      selectedChapter === 'All'
        ? questions
        : questions.filter((q) => q.chapter === selectedChapter);
    return Array.from(new Set(subset.map((q) => q.topic))).sort();
  }, [questions, selectedChapter]);

  const flaggedTotal = useMemo(
    () => questions.filter((q) => Boolean(progress[q.id]?.flagged)).length,
    [questions, progress],
  );

  const matchingCount = useMemo(() => {
    return questions.filter((q) => {
      if (flaggedOnly && !progress[q.id]?.flagged) return false;
      if (selectedChapter !== 'All' && q.chapter !== selectedChapter) return false;
      if (selectedTopic !== 'All' && q.topic !== selectedTopic) return false;
      if (
        modeFilter === 'objective' &&
        q.questionType !== 'MCQ' &&
        q.questionType !== 'Assertion-Reason'
      ) {
        return false;
      }
      return true;
    }).length;
  }, [questions, progress, flaggedOnly, selectedChapter, selectedTopic, modeFilter]);

  useEffect(() => {
    if (!quizActive || quizCompleted) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [quizActive, quizCompleted]);

  const startQuiz = () => {
    const candidates = questions.filter((q) => {
      if (flaggedOnly && !progress[q.id]?.flagged) return false;
      if (selectedChapter !== 'All' && q.chapter !== selectedChapter) return false;
      if (selectedTopic !== 'All' && q.topic !== selectedTopic) return false;
      if (
        modeFilter === 'objective' &&
        q.questionType !== 'MCQ' &&
        q.questionType !== 'Assertion-Reason'
      ) {
        return false;
      }
      return true;
    });
    const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, questionLimit);
    setQuizPool(shuffled);
    setUserSelections({});
    setSelfMarked({});
    setCurrentIdx(0);
    setElapsedSec(0);
    setQuizCompleted(false);
    setQuizActive(true);
  };

  const finishQuiz = () => {
    let earnedMarks = 0;
    let totalMarks = 0;
    for (const q of quizPool) {
      totalMarks += q.marks;
      const ans = answers[q.id];
      const isObj = q.questionType === 'MCQ' || q.questionType === 'Assertion-Reason';
      if (isObj) {
        const picked = optionLetter(userSelections[q.id]);
        const target = optionLetter(ans?.correctOption);
        if (picked && target && picked === target) {
          earnedMarks += q.marks;
        }
      } else if (selfMarked[q.id]) {
        earnedMarks += q.marks;
      }
    }

    onSaveAttempt({
      id: `quiz_${Date.now()}`,
      completedAt: new Date().toISOString(),
      chapter: selectedChapter === 'All' ? 'Mixed Chemistry' : selectedChapter,
      questionCount: quizPool.length,
      totalMarks,
      earnedMarks,
      durationSec: elapsedSec,
    });

    setQuizCompleted(true);
    setQuizActive(false);
  };

  const currentQ = quizPool[currentIdx];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {!quizActive && !quizCompleted && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950 text-white rounded-3xl p-5 sm:p-8 border border-indigo-500/30 shadow-xl space-y-6"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>Offline Classroom Timed Quiz</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              CBSE Class 12 Chemistry Test Arena
            </h1>
            <p className="text-sm text-slate-300">
              Practice MCQs, Assertion-Reason, or full-marks questions offline with instant actual answer verification.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Chapter</label>
              <select
                value={selectedChapter}
                onChange={(e) => {
                  setSelectedChapter(e.target.value);
                  setSelectedTopic('All');
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="All">All Chapters</option>
                {availableChapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Topic</label>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="All">All Topics</option>
                {availableTopics.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Format</label>
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'objective' | 'all')}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="objective">MCQ & Assertion-Reason</option>
                <option value="all">All Question Types</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Questions</label>
              <select
                value={questionLimit}
                onChange={(e) => setQuestionLimit(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                {[5, 10, 15, 20, 30].map((n) => (
                  <option key={n} value={n}>
                    {n} Questions
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-mono text-slate-300 tabular-nums">
                Available pool: <strong className="text-sky-300">{matchingCount}</strong> questions
              </p>
              {flaggedTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setFlaggedOnly((prev) => !prev)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    flaggedOnly
                      ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                      : 'bg-slate-800 border-slate-700 text-amber-300 hover:bg-slate-700'
                  }`}
                >
                  {flaggedOnly ? `Flagged Only (${flaggedTotal}) ✓` : `Use Flagged (${flaggedTotal})`}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={startQuiz}
              disabled={matchingCount === 0}
              className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-600 hover:brightness-110 disabled:opacity-40 shadow-lg cursor-pointer transition-transform active:scale-98"
            >
              <Play className="w-4 h-4 fill-white" aria-hidden="true" />
              <span>Start Quiz ({Math.min(questionLimit, matchingCount)} Qs)</span>
            </button>
          </div>
        </motion.div>
      )}

      {quizActive && currentQ && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold px-3 py-1 rounded-xl bg-indigo-600 text-white text-xs tabular-nums">
                Q{currentIdx + 1} / {quizPool.length}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {currentQ.chapter} · {currentQ.marks}M · {currentQ.year} Set {currentQ.setCode}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-mono text-xs font-bold tabular-nums">
              <Clock className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
              <span>{formatTimer(elapsedSec)}</span>
            </div>
          </div>

          <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed whitespace-pre-line">
            {currentQ.fullText}
          </p>

          {currentQ.options && currentQ.options.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5">
              {currentQ.options.map((opt, oIdx) => {
                const selected = userSelections[currentQ.id] === opt;
                return (
                  <button
                    key={oIdx}
                    type="button"
                    onClick={() =>
                      setUserSelections((prev) => ({ ...prev, [currentQ.id]: opt }))
                    }
                    className={`min-h-[44px] w-full text-left p-3.5 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/25'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-amber-900">
                Subjective prompt — check your steps mentally or on paper before grading.
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(selfMarked[currentQ.id])}
                  onChange={(e) =>
                    setSelfMarked((prev) => ({ ...prev, [currentQ.id]: e.target.checked }))
                  }
                  className="rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Solved Correctly (+{currentQ.marks}M)</span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => i - 1)}
              className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>

            {currentIdx < quizPool.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={finishQuiz}
                className="min-h-[42px] px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 cursor-pointer"
              >
                Submit & View Answers
              </button>
            )}
          </div>
        </div>
      )}

      {quizCompleted && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Quiz Summary
              </p>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                Score: {quizAttempts[0]?.earnedMarks ?? 0} / {quizAttempts[0]?.totalMarks ?? 0} Marks ({formatTimer(elapsedSec)})
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setQuizCompleted(false);
                setQuizActive(false);
              }}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>New Quiz</span>
            </button>
          </div>

          <div className="space-y-3.5">
            {quizPool.map((q, idx) => {
              const ans = answers[q.id];
              const isObj = q.questionType === 'MCQ' || q.questionType === 'Assertion-Reason';
              const picked = optionLetter(userSelections[q.id]);
              const target = optionLetter(ans?.correctOption);
              const isCorrect = isObj ? Boolean(picked && target && picked === target) : Boolean(selfMarked[q.id]);

              return (
                <div
                  key={q.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-800">
                      Q{idx + 1} · {q.chapter} ({q.marks}M)
                    </span>
                    {isCorrect ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Needs Review</span>
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-medium text-slate-900 whitespace-pre-line">
                    {q.fullText}
                  </p>

                  {ans ? (
                    <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-xs sm:text-sm space-y-1.5">
                      {ans.correctOption && (
                        <p className="font-bold text-emerald-300">
                          Correct Option: {ans.correctOption}
                        </p>
                      )}
                      <p className="whitespace-pre-line leading-relaxed">{ans.shortAnswer}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Answer loading...</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {quizAttempts.length > 0 && !quizActive && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Recent Offline Quiz Attempts
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {quizAttempts.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <div className="min-w-0 pr-2">
                  <p className="font-bold text-slate-800 truncate">{a.chapter}</p>
                  <p className="text-slate-500">
                    {a.questionCount} Qs · {formatTimer(a.durationSec)}
                  </p>
                </div>
                <span className="font-mono font-bold text-indigo-700 tabular-nums shrink-0">
                  {a.earnedMarks}/{a.totalMarks}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
