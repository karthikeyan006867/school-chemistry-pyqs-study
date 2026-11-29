import { CheckSquare, Download, Eye, EyeOff, Flag, Image as ImageIcon, Sparkles, Square } from 'lucide-react';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  getVisualSheetForChapter,
  isDefinitionQuestion,
  type ExtractedQuestion,
  type QuestionAnswer,
  type QuestionProgress,
} from '../types/chemistry';
import { renderAnswerSheetImage } from '../utils/answerImageRenderer';
import { getPredefinedAnswer } from '../utils/predefinedAnswers';

interface QuestionCardProps {
  question: ExtractedQuestion;
  indexInTopic: number;
  progress?: QuestionProgress;
  typedAnswer: string;
  cachedAnswer?: QuestionAnswer;
  onChangeTypedAnswer: (questionId: string, text: string) => void;
  onRequestAnswer: (question: ExtractedQuestion) => Promise<QuestionAnswer>;
  onToggleDone: (questionId: string) => void;
  onToggleFlag: (questionId: string) => void;
}

export function QuestionCard({
  question,
  indexInTopic,
  progress,
  typedAnswer,
  cachedAnswer,
  onChangeTypedAnswer,
  onToggleDone,
  onToggleFlag,
}: QuestionCardProps) {
  const [showAnswer, setShowAnswer] = useState(false);
  const [showChapterSheet, setShowChapterSheet] = useState(false);

  const isDone = Boolean(progress?.completed);
  const isFlagged = Boolean(progress?.flagged);
  const isDefinition = isDefinitionQuestion(question);
  const isObjective =
    question.questionType === 'MCQ' || question.questionType === 'Assertion-Reason';
  const showTypingSpace = !isObjective && !isDefinition;

  // Use cached answer or instantly fall back to pre-defined structured answer
  const activeAnswer = useMemo(() => {
    return cachedAnswer || getPredefinedAnswer(question);
  }, [cachedAnswer, question]);

  const answerPngUrl = useMemo(() => {
    if (!showAnswer || !activeAnswer) return '';
    return renderAnswerSheetImage(question, activeAnswer);
  }, [showAnswer, activeAnswer, question]);

  const chapterVisualSheet = useMemo(
    () => getVisualSheetForChapter(question.chapter),
    [question.chapter],
  );

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: indexInTopic * 0.03 }}
      className={`question-print-item bg-white border rounded-2xl p-5 sm:p-6 transition-all shadow-xs hover:shadow-md ${
        isDone ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/40 to-white' : 'border-slate-200/80'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
          <span className="font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200/60">
            Q{indexInTopic + 1}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-slate-800">
            {question.year} {question.examType}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="text-indigo-700 font-medium">Set {question.setCode}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Paper Q{question.questionNumber}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md border border-amber-200/60 font-semibold">
            {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="bg-violet-50 text-violet-800 px-2 py-0.5 rounded-md border border-violet-200/60 font-semibold">
            {isDefinition ? 'Definition' : question.questionType}
          </span>
        </div>

        <div className="no-print flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFlag(question.id)}
            aria-pressed={isFlagged}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              isFlagged
                ? 'border-amber-400 bg-amber-100 text-amber-900 shadow-xs'
                : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Flag className={`w-3.5 h-3.5 ${isFlagged ? 'fill-amber-600 text-amber-600' : ''}`} aria-hidden="true" />
            <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDone(question.id)}
            aria-pressed={isDone}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              isDone
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isDone ? (
              <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isDone ? 'Completed' : 'Mark Done'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-[78ch] text-base leading-[1.7] text-slate-900 whitespace-pre-line font-medium">
        {question.fullText}
      </div>

      {question.options && question.options.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm text-slate-800">
          {question.options.map((opt, i) => (
            <li
              key={i}
              className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/60 hover:bg-slate-100/70 transition-colors leading-relaxed"
            >
              {opt}
            </li>
          ))}
        </ul>
      )}

      {question.subParts && question.subParts.length > 0 && (
        <div className="mt-4 space-y-2.5 pl-4 border-l-2 border-indigo-500 pt-2">
          {question.subParts.map((part, idx) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-4 text-[14.5px] leading-relaxed text-slate-800"
            >
              <div className="whitespace-pre-line">
                <span className="font-bold text-indigo-900 mr-2 bg-indigo-50 px-2 py-0.5 rounded">
                  {part.label}
                </span>
                <span>{part.text}</span>
              </div>
              {part.marks !== undefined && part.marks > 0 && (
                <span className="font-mono text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded shrink-0 tabular-nums">
                  [{part.marks}M]
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {question.hasOrChoice && question.orAlternativeText && (
        <div className="mt-5 p-4 rounded-xl bg-amber-50/60 border border-amber-200/80">
          <p className="text-xs font-bold text-amber-800 mb-1 tracking-wider uppercase">OR (Alternative Question)</p>
          <p className="max-w-[78ch] text-[14.5px] leading-[1.65] text-slate-800 whitespace-pre-line">
            {question.orAlternativeText}
          </p>
        </div>
      )}

      {question.diagramNote && (
        <p className="mt-3 text-xs italic text-slate-500 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/50">
          Figure / Diagram note: {question.diagramNote}
        </p>
      )}

      {showTypingSpace && (
        <div className="no-print mt-5 pt-4 border-t border-slate-100">
          <label
            htmlFor={`ans-input-${question.id}`}
            className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5"
          >
            <span>Your Answer Workspace</span>
            <span className="text-[10px] text-emerald-700 font-normal bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Saved Offline
            </span>
          </label>
          <textarea
            id={`ans-input-${question.id}`}
            rows={4}
            value={typedAnswer}
            onChange={(e) => onChangeTypedAnswer(question.id, e.target.value)}
            placeholder="Write your answer, chemical reactions, formulas, and step-by-step derivation here..."
            className="w-full px-4 py-3 text-sm leading-relaxed text-slate-900 bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-600 resize-y transition-all"
          />
        </div>
      )}

      <div className="no-print mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAnswer((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer ${
              showAnswer
                ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-rose-500/20'
                : 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sky-500/20 hover:from-sky-700 hover:to-indigo-700'
            }`}
          >
            {showAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showAnswer ? 'Hide Answer' : 'Show Answer (Instant)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowChapterSheet((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            <span>{showChapterSheet ? 'Hide Chapter Sheet' : 'Chapter Answer Sheet'}</span>
          </button>
        </div>

        {answerPngUrl && showAnswer && (
          <a
            href={answerPngUrl}
            download={`Answer_${question.year}_${question.setCode}_Q${question.questionNumber}.png`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Answer Image</span>
          </a>
        )}
      </div>

      {/* Predefined Instant Answer Section */}
      <AnimatePresence>
        {showAnswer && activeAnswer && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="no-print mt-4 pt-4 border-t border-slate-200 space-y-4 overflow-hidden"
          >
            <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-50/70 via-sky-50/40 to-white border border-indigo-100 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-indigo-900 font-display font-bold text-sm">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Predefined Chemistry Solution & Marking Scheme</span>
              </div>

              <p className="text-sm font-medium text-slate-900 leading-relaxed">
                {activeAnswer.shortAnswer}
              </p>

              {activeAnswer.keyFormulaOrEquation && (
                <div className="p-3 bg-white rounded-lg border border-indigo-200/70 font-mono text-xs text-indigo-950 shadow-xs">
                  <span className="font-bold text-indigo-700 mr-2">Key Formula / Equation:</span>
                  {activeAnswer.keyFormulaOrEquation}
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Step-by-Step Explanation:
                </p>
                <ol className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                  {activeAnswer.explanationSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed flex items-start gap-2 bg-white/70 p-2 rounded-lg border border-slate-200/60">
                      <span className="font-bold text-indigo-600 shrink-0">{idx + 1}.</span>
                      <span>{step.replace(/^\d+\.\s*/, '')}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {answerPngUrl && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Visual Answer Sheet Preview:</p>
                <img
                  src={answerPngUrl}
                  alt={`Answer sheet for Q${question.questionNumber}`}
                  referrerPolicy="no-referrer"
                  className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-sm"
                />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showChapterSheet && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="no-print mt-4 pt-4 border-t border-slate-200 space-y-2.5 overflow-hidden"
          >
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
              <span>{chapterVisualSheet.title}</span>
            </p>
            <img
              src={chapterVisualSheet.imagePath}
              alt={chapterVisualSheet.title}
              referrerPolicy="no-referrer"
              className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
