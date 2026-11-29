import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CANONICAL_CHAPTERS,
  type ExtractedQuestion,
  type PaperCatalogItem,
  type QuestionAnswer,
  type QuestionType,
} from '../src/types/chemistry.ts';

let cachedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets.',
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

interface RawExtractedQuestion {
  questionNumber: string;
  section: string;
  marks: number;
  questionType: string;
  chapter: string;
  topic: string;
  fullText: string;
  options?: string[];
  subParts?: Array<{ label: string; text: string; marks?: number }>;
  hasOrChoice?: boolean;
  orAlternativeText?: string;
  diagramNote?: string;
}

interface GeminiExtractionPayload {
  isChemistryPaper: boolean;
  subjectDetected: string;
  questions: RawExtractedQuestion[];
}

const VALID_TYPES = new Set<QuestionType>([
  'MCQ',
  'Assertion-Reason',
  'VSA',
  'SA',
  'Case-Based',
  'LA',
]);

function normalizeQuestionType(raw: string): QuestionType {
  const trimmed = (raw || '').trim();
  if (VALID_TYPES.has(trimmed as QuestionType)) {
    return trimmed as QuestionType;
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('assertion')) return 'Assertion-Reason';
  if (lower.includes('mcq') || lower.includes('multiple')) return 'MCQ';
  if (lower.includes('case')) return 'Case-Based';
  if (lower.includes('vsa') || lower.includes('very short')) return 'VSA';
  if (lower.includes('long') || lower === 'la') return 'LA';
  return 'SA';
}

function normalizeChapterName(raw: string): string {
  const cleaned = (raw || '').trim();
  const lower = cleaned.toLowerCase();
  for (const canonical of CANONICAL_CHAPTERS) {
    if (canonical.toLowerCase() === lower) return canonical;
  }
  // Fuzzy match core chapter keywords
  if (lower.includes('solution')) return 'Solutions';
  if (lower.includes('electrochem')) return 'Electrochemistry';
  if (lower.includes('kinetic')) return 'Chemical Kinetics';
  if (lower.includes('d-') || lower.includes('d and f') || lower.includes('f-block')) {
    return 'The d- and f-Block Elements';
  }
  if (lower.includes('coordination')) return 'Coordination Compounds';
  if (lower.includes('haloalkane') || lower.includes('haloarene')) {
    return 'Haloalkanes and Haloarenes';
  }
  if (lower.includes('alcohol') || lower.includes('phenol') || lower.includes('ether')) {
    return 'Alcohols, Phenols and Ethers';
  }
  if (lower.includes('aldehyde') || lower.includes('ketone') || lower.includes('carboxylic')) {
    return 'Aldehydes, Ketones and Carboxylic Acids';
  }
  if (lower.includes('amine') || lower.includes('diazonium')) return 'Amines';
  if (lower.includes('biomolecule') || lower.includes('carbohydrate') || lower.includes('protein') || lower.includes('nucleic')) {
    return 'Biomolecules';
  }
  if (lower.includes('solid state')) return 'The Solid State';
  if (lower.includes('surface')) return 'Surface Chemistry';
  if (lower.includes('isolation') || lower.includes('metallurgy')) {
    return 'General Principles and Processes of Isolation of Elements';
  }
  if (lower.includes('p-block')) return 'The p-Block Elements';
  if (lower.includes('polymer')) return 'Polymers';
  if (lower.includes('everyday life')) return 'Chemistry in Everyday Life';
  return cleaned || 'General Chemistry';
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class GeminiRateLimitError extends Error {
  readonly retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'GeminiRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

function parseRetryAfterMs(rawMsg: string, attempt: number): number {
  const secMatch = rawMsg.match(/retry\s*(?:in|after)?\s*[:=]?\s*"?(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const parsedMs = Math.ceil(Number(secMatch[1]) * 1000) + 2000;
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(Math.max(parsedMs, 10_000), 75_000);
    }
  }
  return Math.min(20_000 * attempt, 65_000);
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatGeminiError(err: unknown, attempt: number): {
  message: string;
  retryable: boolean;
  isRateLimit: boolean;
  retryAfterMs: number;
} {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      message: 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
      retryable: false,
      isRateLimit: false,
      retryAfterMs: 0,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      message: 'Gemini API rate limit reached. Waiting briefly before retrying.',
      retryable: true,
      isRateLimit: true,
      retryAfterMs: parseRetryAfterMs(rawMsg, attempt),
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('fetch failed') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('econnreset')
  ) {
    return {
      message: `Temporary service error: ${rawMsg}`,
      retryable: true,
      isRateLimit: false,
      retryAfterMs: Math.min(2500 * Math.pow(2, attempt - 1), 20_000),
    };
  }
  return { message: rawMsg, retryable: false, isRateLimit: false, retryAfterMs: 0 };
}

export async function extractQuestionsFromPdf(
  paper: PaperCatalogItem,
  pdfBuffer: Buffer,
): Promise<ExtractedQuestion[]> {
  const ai = getAiClient();
  const base64Pdf = pdfBuffer.toString('base64');

  const systemInstruction = `You are a meticulous Class 12 Chemistry question paper parser.
Your sole task is to read the ENTIRE Chemistry question paper PDF from the first question to the very last question, and extract EVERY single question verbatim in full, classifying each by NCERT Class 12 Chemistry Chapter and Topic.

CRITICAL RULES:
1. Read EVERY page and EVERY section (Section A, B, C, D, E) completely from Question 1 to the very last question (typically Q33 or Q35, or Q12–Q14 in 2022 Term-2). Do NOT skip, summarize, truncate, or omit ANY question number or sub-part.
2. Extract ONLY the questions and their Chapter/Topic classification. NEVER generate answers, solutions, hints, marking-scheme points, or study plans.
3. Preserve full verbatim question wording, chemical formulas/equations in readable plain Unicode/text (e.g., H₂SO₄ or H2SO4, E°cell, ΔG°, →, ⇌), numerical values, units, and constants provided in the prompt.
4. For MCQs, put the question stem in "fullText" and the 4 choices in "options" (keeping "(A) ...", "(B) ...", "(C) ...", "(D) ...").
5. For Assertion-Reason questions, put both the Assertion (A) and Reason (R) statements in "fullText" and the 4 standard choices in "options".
6. For Case-Based / Passage questions, include the complete case passage in "fullText" and each sub-question in "subParts".
7. For multi-part questions (e.g. (a), (b), (c) or (i), (ii), (iii)), put the intro context (if any) in "fullText" and EVERY sub-part in "subParts" (never drop any sub-part).
8. When a question has an internal "OR" choice: if the OR choice is a full alternative question, emit it either as its own question entry (e.g. questionNumber "23_OR") classified under its exact Chapter & Topic, OR set "hasOrChoice": true with the complete verbatim alternative text in "orAlternativeText" — never omit any OR choice.
9. Use canonical NCERT Class 12 Chemistry chapter names:
   - Solutions
   - Electrochemistry
   - Chemical Kinetics
   - The d- and f-Block Elements
   - Coordination Compounds
   - Haloalkanes and Haloarenes
   - Alcohols, Phenols and Ethers
   - Aldehydes, Ketones and Carboxylic Acids
   - Amines
   - Biomolecules
   (For older 2022 Term-2 / full-syllabus papers if applicable: The Solid State, Surface Chemistry, General Principles and Processes of Isolation of Elements, The p-Block Elements, Polymers, Chemistry in Everyday Life.)
10. Keep "topic" concise, standard, and specific to the core concept tested (e.g., "Nernst Equation & Cell Potential", "Raoult's Law & Ideal/Non-Ideal Solutions", "SN1 and SN2 Reaction Mechanisms", "Aldol & Cannizzaro Reactions", "Crystal Field Theory", "Order & Rate Constant Calculations", "Carbohydrates & Glucose Structure").
11. This PDF is a pre-verified CBSE Class 12 Chemistry question paper (English & Hindi bilingual). Extract ALL Chemistry questions from the English section across all pages.`;

  const userPrompt = `Parse this entire CBSE Class 12 Chemistry question paper PDF (${paper.year} ${paper.examType}, Set ${paper.setCode}, file "${paper.filename}"). Extract EVERY single question from first to last (all sections, all sub-parts, and all OR choices) verbatim in full, and classify each into its exact Chapter and Topic.`;

  let lastError: Error | null = null;
  const modelsToTry: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.LOW },
  ];

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const { model, thinkingLevel } = modelsToTry[attempt];
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: base64Pdf,
                },
              },
              { text: userPrompt },
            ],
          },
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isChemistryPaper: {
                type: Type.BOOLEAN,
                description: 'True if this PDF is a Chemistry question paper.',
              },
              subjectDetected: {
                type: Type.STRING,
                description: 'Detected subject name from the PDF cover/header.',
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionNumber: {
                      type: Type.STRING,
                      description: 'Question number as printed, e.g. "1", "14", "31".',
                    },
                    section: {
                      type: Type.STRING,
                      description: 'Section name, e.g. "Section A", "Section B".',
                    },
                    marks: {
                      type: Type.NUMBER,
                      description: 'Total marks allocated to this question.',
                    },
                    questionType: {
                      type: Type.STRING,
                      description: 'One of: MCQ, Assertion-Reason, VSA, SA, Case-Based, LA.',
                    },
                    chapter: {
                      type: Type.STRING,
                      description: 'Canonical NCERT Class 12 Chemistry chapter name.',
                    },
                    topic: {
                      type: Type.STRING,
                      description: 'Concise specific topic name under that chapter.',
                    },
                    fullText: {
                      type: Type.STRING,
                      description: 'Complete verbatim question text (or passage/stem for multi-part/MCQ).',
                    },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Full option strings if MCQ or Assertion-Reason.',
                    },
                    subParts: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          text: { type: Type.STRING },
                          marks: { type: Type.NUMBER },
                        },
                        required: ['label', 'text'],
                      },
                      description: 'Individual sub-parts (a)/(b)/(i)/(ii) if the question has sub-parts.',
                    },
                    hasOrChoice: {
                      type: Type.BOOLEAN,
                      description: 'True if the question contains an internal OR alternative.',
                    },
                    orAlternativeText: {
                      type: Type.STRING,
                      description: 'Complete verbatim text of the OR alternative question if present.',
                    },
                    diagramNote: {
                      type: Type.STRING,
                      description: 'Brief description if the printed question includes a figure, graph, or chemical structure diagram.',
                    },
                  },
                  required: [
                    'questionNumber',
                    'section',
                    'marks',
                    'questionType',
                    'chapter',
                    'topic',
                    'fullText',
                  ],
                },
              },
            },
            required: ['isChemistryPaper', 'subjectDetected', 'questions'],
          },
        },
        }),
        90_000,
        `Extraction for ${paper.filename}`,
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as GeminiExtractionPayload;

      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
      if (rawQuestions.length === 0) {
        throw new Error(
          `Temporary service error: Empty question extraction returned for ${paper.filename}`,
        );
      }
      return rawQuestions.map((q, idx) => {
        const cleanQNum = String(q.questionNumber || idx + 1).trim();
        return {
          id: `${paper.id}__q_${cleanQNum.replace(/[^a-zA-Z0-9_-]/g, '_')}_${idx}`,
          paperId: paper.id,
          year: paper.year,
          examType: paper.examType,
          setCode: paper.setCode,
          questionNumber: cleanQNum,
          section: (q.section || 'Section A').trim(),
          marks: Number(q.marks) || 1,
          questionType: normalizeQuestionType(q.questionType),
          chapter: normalizeChapterName(q.chapter),
          topic: (q.topic || 'General Concepts').trim(),
          fullText: (q.fullText || '').trim(),
          options: Array.isArray(q.options) && q.options.length > 0 ? q.options : undefined,
          subParts:
            Array.isArray(q.subParts) && q.subParts.length > 0 ? q.subParts : undefined,
          hasOrChoice: Boolean(q.hasOrChoice && q.orAlternativeText?.trim()),
          orAlternativeText: q.orAlternativeText?.trim() || undefined,
          diagramNote: q.diagramNote?.trim() || undefined,
        };
      });
    } catch (err) {
      const info = formatGeminiError(err, attempt + 1);
      if (info.isRateLimit) {
        lastError = new GeminiRateLimitError(info.message, info.retryAfterMs);
        if (attempt < modelsToTry.length - 1) {
          await sleep(1000);
          continue;
        }
        throw lastError;
      }
      lastError = new Error(info.message);
      if (!info.retryable || attempt === modelsToTry.length - 1) {
        throw lastError;
      }
      await sleep(info.retryAfterMs);
    }
  }

  throw lastError || new Error('Failed to extract questions from PDF');
}

export async function generateQuestionAnswer(
  question: ExtractedQuestion,
): Promise<QuestionAnswer> {
  const ai = getAiClient();

  const questionContext = [
    `Chapter: ${question.chapter}`,
    `Topic: ${question.topic}`,
    `Question Type: ${question.questionType} (${question.marks} Mark${question.marks === 1 ? '' : 's'})`,
    `Question: ${question.fullText}`,
    question.options?.length ? `Options:\n${question.options.join('\n')}` : '',
    question.subParts?.length
      ? `Sub-parts:\n${question.subParts.map((sp) => `${sp.label} ${sp.text}`).join('\n')}`
      : '',
    question.hasOrChoice && question.orAlternativeText
      ? `OR Alternative:\n${question.orAlternativeText}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  let rawJson = '{}';
  let lastAnsErr: Error | null = null;
  const answerModels: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  for (let attempt = 0; attempt < answerModels.length; attempt++) {
    const { model, thinkingLevel } = answerModels[attempt];
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: `Give ONLY the exact, direct actual answer for this specific CBSE Class 12 Chemistry question (no filler, no commentary):\n\n${questionContext}`,
          config: {
            systemInstruction:
              'You are a CBSE Class 12 Chemistry board examiner. Output ONLY the exact actual answer unique to this specific question. Keep MCQ/Assertion-Reason answers to the exact option plus 1 direct scientific reason. For numericals include substitution and final answer with units. For multi-part or OR questions answer every part directly. Never write generic templates or meta remarks.',
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                correctOption: {
                  type: Type.STRING,
                  description: 'For MCQs or Assertion-Reason, e.g. "(B) ...". Empty string for subjective.',
                },
                shortAnswer: {
                  type: Type.STRING,
                  description: 'Direct, unique actual answer for this question (exact value/statement/all sub-part answers).',
                },
                keyFormulaOrEquation: {
                  type: Type.STRING,
                  description: 'Exact balanced equation or mathematical formula used, if applicable.',
                },
                explanationSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Direct key steps or sub-part solutions (leave empty array if shortAnswer already gives the complete 1-mark answer).',
                },
              },
              required: ['shortAnswer', 'explanationSteps'],
            },
          },
        }),
        45_000,
        `Answer generation for ${question.id}`,
      );
      rawJson = (response.text ?? '{}').trim();
      lastAnsErr = null;
      break;
    } catch (err) {
      const info = formatGeminiError(err, attempt + 1);
      lastAnsErr = new Error(info.message);
      if (!info.retryable || attempt === answerModels.length - 1) {
        throw lastAnsErr;
      }
      await sleep(info.isRateLimit && attempt === 0 ? 1000 : info.retryAfterMs);
    }
  }
  if (lastAnsErr) throw lastAnsErr;
  const parsed = JSON.parse(rawJson) as {
    correctOption?: string;
    shortAnswer?: string;
    keyFormulaOrEquation?: string;
    explanationSteps?: string[];
  };

  return {
    questionId: question.id,
    correctOption: parsed.correctOption?.trim() || undefined,
    shortAnswer: (parsed.shortAnswer || 'Answer unavailable.').trim(),
    keyFormulaOrEquation: parsed.keyFormulaOrEquation?.trim() || undefined,
    explanationSteps: Array.isArray(parsed.explanationSteps)
      ? parsed.explanationSteps.map((s) => String(s).trim()).filter(Boolean)
      : [],
    generatedAt: new Date().toISOString(),
  };
}

export async function generateQuestionAnswersBatch(
  questions: ExtractedQuestion[],
): Promise<QuestionAnswer[]> {
  if (questions.length === 0) return [];
  const ai = getAiClient();

  const itemsPayload = questions.map((q) => ({
    questionId: q.id,
    chapter: q.chapter,
    topic: q.topic,
    marks: q.marks,
    type: q.questionType,
    question: q.fullText,
    options: q.options ?? [],
    subParts: (q.subParts ?? []).map((sp) => `${sp.label} ${sp.text}`),
    orAlternative: q.hasOrChoice && q.orAlternativeText ? q.orAlternativeText : '',
  }));

  const modelsToTry: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const { model, thinkingLevel } = modelsToTry[attempt];
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: `Generate the exact, unique, actual CBSE Class 12 Chemistry board-exam answer for EVERY question in the JSON array below. Return one answer object per input questionId, matching exact chemistry facts, calculations with units, balanced equations, and all sub-parts / OR alternatives. Do NOT include any filler, study tips, or generic text — ONLY the actual answer.\n\nQuestions JSON:\n${JSON.stringify(itemsPayload)}`,
          config: {
            systemInstruction:
              'You are a CBSE Class 12 Chemistry official marking-scheme author. For each questionId, return ONLY the unique, exact actual answer: for MCQ/Assertion-Reason give the exact correctOption and 1-sentence actual chemical reason in shortAnswer; for 2-5M questions give exact values/formulas/balanced reactions/sub-part answers cleanly. Never omit any questionId.',
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answers: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionId: { type: Type.STRING },
                      correctOption: { type: Type.STRING },
                      shortAnswer: { type: Type.STRING },
                      keyFormulaOrEquation: { type: Type.STRING },
                      explanationSteps: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['questionId', 'shortAnswer', 'explanationSteps'],
                  },
                },
              },
              required: ['answers'],
            },
          },
        }),
        90_000,
        `Batch answer generation (${questions.length} Qs)`,
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        answers?: Array<{
          questionId?: string;
          correctOption?: string;
          shortAnswer?: string;
          keyFormulaOrEquation?: string;
          explanationSteps?: string[];
        }>;
      };

      const rawList = Array.isArray(parsed.answers) ? parsed.answers : [];
      const validIds = new Set(questions.map((q) => q.id));
      const nowIso = new Date().toISOString();
      const results: QuestionAnswer[] = [];

      for (const item of rawList) {
        const qId = String(item.questionId || '').trim();
        if (!validIds.has(qId)) continue;
        const shortAnswer = String(item.shortAnswer || '').trim();
        if (!shortAnswer) continue;
        results.push({
          questionId: qId,
          correctOption: item.correctOption?.trim() || undefined,
          shortAnswer,
          keyFormulaOrEquation: item.keyFormulaOrEquation?.trim() || undefined,
          explanationSteps: Array.isArray(item.explanationSteps)
            ? item.explanationSteps.map((s) => String(s).trim()).filter(Boolean)
            : [],
          generatedAt: nowIso,
        });
      }

      if (results.length === 0) {
        throw new Error('Batch answer model returned zero valid mapped answers');
      }

      return results;
    } catch (err) {
      const info = formatGeminiError(err, attempt + 1);
      if (info.isRateLimit) {
        throw new GeminiRateLimitError(info.message, info.retryAfterMs);
      }
      lastErr = new Error(info.message);
      if (!info.retryable || attempt === modelsToTry.length - 1) {
        throw lastErr;
      }
      await sleep(info.retryAfterMs);
    }
  }

  throw lastErr || new Error('Failed to batch generate answers');
}


