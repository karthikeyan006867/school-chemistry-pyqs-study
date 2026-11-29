import {
  BookImage,
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  EyeOff,
  Flag,
  Image as ImageIcon,
  RotateCw,
  Square,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import {
  getChapterBranch,
  getVisualSheetForChapter,
  isDefinitionQuestion,
  type ExtractedQuestion,
  type QuestionAnswer,
  type QuestionProgress,
} from '../types/chemistry';
import { renderAnswerSheetImage } from '../utils/answerImageRenderer';

interface QuestionCardProps {
  question: ExtractedQuestion;
  index: number;
  answer?: QuestionAnswer;
  loadingAnswer?: boolean;
  answerError?: string;
  progress?: QuestionProgress;
  typedAnswer: string;
  onRequestAnswer: (question: ExtractedQuestion) => void;
  onToggleDone: (id: string) => void;
  onToggleFlag: (id: string) => void;
  onTypedAnswerChange: (id: string, text: string) => void;
}

const BRANCH_THEME = {
  'Physical Chemistry': {
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    cardAccent: 'border-sky-200/80 hover:border-sky-300',
    topGlow: 'from-sky-500 via-cyan-500 to-blue-600',
    crumb: 'text-sky-700',
  },
  'Inorganic Chemistry': {
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
    cardAccent: 'border-violet-200/80 hover:border-violet-300',
    topGlow: 'from-violet-500 via-purple-500 to-fuchsia-600',
    crumb: 'text-violet-700',
  },
  'Organic Chemistry': {
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    cardAccent: 'border-amber-200/80 hover:border-amber-300',
    topGlow: 'from-amber-500 via-orange-500 to-rose-600',
    crumb: 'text-amber-700',
  },
} as const;

const TYPE_STYLE: Record<string, string> = {
  MCQ: 'bg-indigo-100 text-indigo-800',
  'Assertion-Reason': 'bg-fuchsia-100 text-fuchsia-800',
  VSA: 'bg-cyan-100 text-cyan-800',
  SA: 'bg-teal-100 text-teal-800',
  'Case-Based': 'bg-orange-100 text-orange-800',
  LA: 'bg-rose-100 text-rose-800',
};

function optionMatchesCorrect(optionText: string, correctOption?: string): boolean {
  if (!correctOption) return false;
  const cleanOpt = optionText.trim().toLowerCase();
  const cleanCorrect = correctOption.trim().toLowerCase();
  if (!cleanCorrect) return false;
  if (cleanOpt === cleanCorrect || cleanOpt.startsWith(cleanCorrect)) return true;
  const optLetter = cleanOpt.match(/^\(?([a-d])\)?[\s.):-]/)?.[1];
  const ansLetter = cleanCorrect.match(/^\(?([a-d])\)?(?:[\s.):-]|$)/)?.[1];
  return Boolean(optLetter && ansLetter && optLetter === ansLetter);
}

export function QuestionCard({
  question,
  index,
  answer,
  loadingAnswer,
  answerError,
  progress,
  typedAnswer,
  onRequestAnswer,
  onToggleDone,
  onToggleFlag,
  onTypedAnswerChange,
}: QuestionCardProps) {
  const [showAnswer, setShowAnswer] = useState(false);
  const [showVisualSheet, setShowVisualSheet] = useState(false);

  const isDone = Boolean(progress?.completed);
  const isFlagged = Boolean(progress?.flagged);
  const branch = getChapterBranch(question.chapter);
  const theme = BRANCH_THEME[branch];
  const isObjective =
    question.questionType === 'MCQ' || question.questionType === 'Assertion-Reason';
  const showTypingBox = !isObjective && !isDefinitionQuestion(question);
  const visualSheet = getVisualSheetForChapter(question.chapter);

  const handleToggleAnswer = () => {
    const next = !showAnswer;
    setShowAnswer(next);
    if (next && !answer && !loadingAnswer) {
      onRequestAnswer(question);
    }
  };

  const handleDownloadAnswerImage = () => {
    if (!answer) return;
    const dataUrl = renderAnswerSheetImage(question, answer);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `ChemBank12_${question.year}_Q${question.questionNumber}_Answer.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`relative rounded-2xl sm:rounded-3xl border transition-shadow duration-200 shadow-xs hover:shadow-md overflow-hidden ${
        isFlagged && !isDone
          ? 'bg-gradient-to-br from-amber-50/85 via-white to-orange-50/40 border-amber-300 shadow-sm'
          : isDone
            ? 'bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/40 border-emerald-300'
            : `bg-white ${theme.cardAccent}`
      }`}
    >
      {/* Top vivid chromatic accent hairline */}
      <div
        className={`h-1.5 w-full bg-gradient-to-r ${
          isFlagged && !isDone
            ? 'from-amber-400 via-orange-500 to-rose-500'
            : isDone
              ? 'from-emerald-400 via-teal-500 to-cyan-500'
              : theme.topGlow
        }`}
      />

      <div className="p-4 sm:p-6">
        {/* Compact Metadata & Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 mb-3 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <span className="font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-white tabular-nums">
              Q{index + 1}
            </span>
            <span
              className={`font-semibold px-2 py-0.5 rounded-md border text-[11px] ${theme.badge}`}
            >
              {branch.replace(' Chemistry', '')}
            </span>
            <span
              className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${
                TYPE_STYLE[question.questionType] ?? 'bg-slate-100 text-slate-700'
              }`}
            >
              {question.questionType}
            </span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {question.year} {question.examType === 'Compartment' ? 'Comp' : 'Main'} · Set{' '}
              {question.setCode} · Paper Q{question.questionNumber}
            </span>
            <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 tabular-nums">
              {question.marks}M
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFlag(question.id)}
              aria-label={isFlagged ? 'Remove flag' : 'Flag question'}
              aria-pressed={isFlagged}
              className={`min-h-[38px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                isFlagged
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 border-amber-500 text-white shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-amber-700 hover:border-amber-300 hover:bg-amber-50/60'
              }`}
            >
              <Flag
                className={`w-3.5 h-3.5 ${isFlagged ? 'fill-white text-white' : ''}`}
                aria-hidden="true"
              />
              <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleDone(question.id)}
              className={`min-h-[38px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                isDone
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isDone ? (
                <CheckSquare className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Square className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isDone ? 'Done' : 'Mark Done'}</span>
            </button>
          </div>
        </div>

        {/* Chapter & Topic text breadcrumb */}
        <div className="text-xs font-medium text-slate-500 mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className={`font-bold ${theme.crumb}`}>{question.chapter}</span>
          <span aria-hidden="true">›</span>
          <span className="text-slate-600">{question.topic}</span>
        </div>

        {/* Question Prompt */}
        <div className="text-[15px] sm:text-base font-medium text-slate-900 leading-relaxed whitespace-pre-line">
          {question.fullText}
        </div>

        {/* MCQ / Assertion-Reason Options */}
        {question.options && question.options.length > 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {question.options.map((opt, optIdx) => {
              const isHighlighted =
                showAnswer && answer && optionMatchesCorrect(opt, answer.correctOption);
              return (
                <div
                  key={optIdx}
                  className={`p-3 rounded-xl border text-sm font-medium transition-colors ${
                    isHighlighted
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950 ring-2 ring-emerald-500/20'
                      : 'bg-slate-50/80 border-slate-200/80 text-slate-800'
                  }`}
                >
                  {opt}
                </div>
              );
            })}
          </div>
        )}

        {/* Sub-parts */}
        {question.subParts && question.subParts.length > 0 && (
          <div className="mt-4 space-y-2 pl-3 sm:pl-4 border-l-2 border-indigo-200">
            {question.subParts.map((sp, spIdx) => (
              <div
                key={`${sp.label}-${spIdx}`}
                className="text-sm text-slate-800 leading-relaxed flex flex-wrap items-baseline gap-1.5"
              >
                <span className="font-mono font-bold text-indigo-700">{sp.label}</span>
                <span className="flex-1 whitespace-pre-line">{sp.text}</span>
                {sp.marks !== undefined && sp.marks > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                    ({sp.marks}M)
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Internal OR Choice */}
        {question.hasOrChoice && question.orAlternativeText && (
          <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
              OR Alternative
            </span>
            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {question.orAlternativeText}
            </p>
          </div>
        )}

        {/* Diagram note if printed figure existed */}
        {question.diagramNote && (
          <p className="mt-3 text-xs italic text-slate-500 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70">
            Figure note: {question.diagramNote}
          </p>
        )}

        {/* Local Typing Practice Box for Subjective Questions */}
        {showTypingBox && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold">Your Practice Answer</span>
              <span className="text-[11px] text-emerald-700 font-medium">
                Saved offline automatically
              </span>
            </div>
            <textarea
              rows={3}
              value={typedAnswer}
              onChange={(e) => onTypedAnswerChange(question.id, e.target.value)}
              placeholder="Write your equation, calculation, or points here..."
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y transition-colors"
            />
          </div>
        )}

        {/* Bottom Action Buttons */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAnswer}
              className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-xs cursor-pointer active:scale-98 ${
                showAnswer
                  ? 'bg-gradient-to-r from-rose-500 to-pink-600'
                  : 'bg-gradient-to-r from-sky-500 via-indigo-600 to-violet-600 hover:brightness-105'
              }`}
            >
              {showAnswer ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{showAnswer ? 'Hide Answer' : 'Show Answer'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVisualSheet((v) => !v)}
              className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                showVisualSheet
                  ? 'bg-violet-50 border-violet-300 text-violet-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookImage className="w-4 h-4" aria-hidden="true" />
              <span>Chapter Sheet</span>
            </button>

            {answer && (
              <button
                type="button"
                onClick={handleDownloadAnswerImage}
                className="min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-sky-600" aria-hidden="true" />
                <span className="hidden sm:inline">Save Answer Image</span>
                <span className="sm:hidden">Save PNG</span>
              </button>
            )}
          </div>
        </div>

        {/* Predefined Actual Answer Panel */}
        <AnimatePresence initial={false}>
          {showAnswer && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-slate-100 border border-indigo-500/40 shadow-lg space-y-3"
            >
              {loadingAnswer ? (
                <div className="flex items-center gap-2.5 text-xs text-sky-300 py-2">
                  <RotateCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Loading answer...</span>
                </div>
              ) : answerError ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-300">
                  <span>{answerError}</span>
                  <button
                    type="button"
                    onClick={() => onRequestAnswer(question)}
                    className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : answer ? (
                <>
                  {answer.correctOption && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Correct Option: {answer.correctOption}</span>
                    </div>
                  )}

                  <div className="text-sm sm:text-[15px] text-white leading-relaxed whitespace-pre-line font-medium">
                    {answer.shortAnswer}
                  </div>

                  {answer.keyFormulaOrEquation && (
                    <div className="p-3 rounded-xl bg-sky-950/60 border border-sky-400/30 font-mono text-xs sm:text-sm text-sky-200 overflow-x-auto">
                      {answer.keyFormulaOrEquation}
                    </div>
                  )}

                  {answer.explanationSteps && answer.explanationSteps.length > 0 && (
                    <ul className="space-y-1.5 pt-2 border-t border-white/10 text-xs sm:text-sm text-slate-200">
                      {answer.explanationSteps.map((step, sIdx) => (
                        <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                          <span className="font-mono text-[11px] font-bold text-sky-400 mt-0.5 shrink-0">
                            {sIdx + 1}.
                          </span>
                          <span className="whitespace-pre-line">{step}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-300">
                  Answer will appear once synced or generated.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bundled Offline Visual Sheet */}
        <AnimatePresence initial={false}>
          {showVisualSheet && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
                <div>
                  <p className="text-xs font-bold text-slate-900">{visualSheet.title}</p>
                  <p className="text-[11px] text-slate-500">{visualSheet.subtitle}</p>
                </div>
                <a
                  href={visualSheet.imagePath}
                  download={`${question.chapter.replace(/\s+/g, '_')}_Sheet.jpg`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </a>
              </div>
              <div className="bg-slate-100 flex items-center justify-center p-2">
                <img
                  src={visualSheet.imagePath}
                  alt={visualSheet.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[420px] object-contain rounded-lg"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}
