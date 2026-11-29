export type ExamType = 'Main' | 'Compartment';

export type ChemistrySubjectBranch =
  | 'Physical Chemistry'
  | 'Inorganic Chemistry'
  | 'Organic Chemistry';

export type QuestionType =
  | 'MCQ'
  | 'Assertion-Reason'
  | 'VSA'
  | 'SA'
  | 'Case-Based'
  | 'LA';

export type PaperStatus = 'pending' | 'processing' | 'extracted' | 'error';

export interface PaperCatalogItem {
  id: string;
  path: string;
  filename: string;
  year: number;
  examType: ExamType;
  setCode: string;
  isVisuallyImpaired: boolean;
  sizeBytes: number;
  etag: string;
  status: PaperStatus;
  questionCount: number;
  extractedAt?: string;
  errorMessage?: string;
}

export interface QuestionSubPart {
  label: string;
  text: string;
  marks?: number;
}

export interface ExtractedQuestion {
  id: string;
  paperId: string;
  year: number;
  examType: ExamType;
  setCode: string;
  questionNumber: string;
  section: string;
  marks: number;
  questionType: QuestionType;
  chapter: string;
  topic: string;
  fullText: string;
  options?: string[];
  subParts?: QuestionSubPart[];
  hasOrChoice?: boolean;
  orAlternativeText?: string;
  diagramNote?: string;
}

export interface QuestionAnswer {
  questionId: string;
  shortAnswer: string;
  keyFormulaOrEquation?: string;
  explanationSteps: string[];
  correctOption?: string;
  generatedAt: string;
}

export interface QuestionProgress {
  completed: boolean;
  flagged: boolean;
  updatedAt: number;
}

export type ProgressMap = Record<string, QuestionProgress>;

export interface QuizAttemptRecord {
  id: string;
  title: string;
  scopeLabel: string;
  branch?: ChemistrySubjectBranch | 'All';
  chapter?: string;
  topic?: string;
  totalQuestions: number;
  maxMarks: number;
  scoredMarks: number;
  totalSeconds: number;
  avgSecondsPerQuestion: number;
  completedAt: number;
}

export interface ExtractionBatchState {
  active: boolean;
  total: number;
  completed: number;
  failed: number;
  currentPaperIds: string[];
  startedAt?: string;
}

export interface ExtractionStreamEvent {
  type:
    | 'snapshot'
    | 'batch_start'
    | 'paper_start'
    | 'paper_done'
    | 'paper_error'
    | 'batch_complete'
    | 'batch_cancelled';
  batch: ExtractionBatchState;
  paper?: PaperCatalogItem;
  questionsAdded?: number;
  error?: string;
}

export const CANONICAL_CHAPTERS: readonly string[] = [
  'Solutions',
  'Electrochemistry',
  'Chemical Kinetics',
  'The d- and f-Block Elements',
  'Coordination Compounds',
  'Haloalkanes and Haloarenes',
  'Alcohols, Phenols and Ethers',
  'Aldehydes, Ketones and Carboxylic Acids',
  'Amines',
  'Biomolecules',
  'The Solid State',
  'Surface Chemistry',
  'General Principles and Processes of Isolation of Elements',
  'The p-Block Elements',
  'Polymers',
  'Chemistry in Everyday Life',
] as const;

export const SUBJECT_BRANCHES: readonly ChemistrySubjectBranch[] = [
  'Physical Chemistry',
  'Inorganic Chemistry',
  'Organic Chemistry',
] as const;

export function getChapterIndex(chapter: string): number {
  const normalized = chapter.trim().toLowerCase();
  const idx = CANONICAL_CHAPTERS.findIndex(
    (c) => c.toLowerCase() === normalized || normalized.includes(c.toLowerCase()),
  );
  return idx === -1 ? 999 : idx;
}

export function getChapterBranch(chapter: string): ChemistrySubjectBranch {
  const lower = chapter.trim().toLowerCase();
  if (
    lower.includes('solution') ||
    lower.includes('electrochem') ||
    lower.includes('kinetic') ||
    lower.includes('solid state') ||
    lower.includes('surface')
  ) {
    return 'Physical Chemistry';
  }
  if (
    lower.includes('d- and f-block') ||
    lower.includes('d and f') ||
    lower.includes('coordination') ||
    lower.includes('p-block') ||
    lower.includes('isolation')
  ) {
    return 'Inorganic Chemistry';
  }
  return 'Organic Chemistry';
}

export function isDefinitionQuestion(q: ExtractedQuestion): boolean {
  if (q.questionType === 'MCQ' || q.questionType === 'Assertion-Reason') {
    return false;
  }
  if (q.subParts && q.subParts.length > 0) {
    return false;
  }
  const text = q.fullText.trim().toLowerCase();
  const definitionStarters = [
    'define ',
    'what is meant by',
    'state ',
    'what do you understand by',
    'write the definition',
    'name the ',
    'give one example',
  ];
  return (
    q.marks <= 2 &&
    definitionStarters.some((starter) => text.startsWith(starter) || text.includes(` ${starter}`))
  );
}

export interface ChapterVisualSheet {
  title: string;
  imagePath: string;
  chapters: string[];
}

export const CHAPTER_VISUAL_SHEETS: ChapterVisualSheet[] = [
  {
    title: 'Solutions & Electrochemistry — Formulas & Cell Diagrams',
    imagePath: '/src/assets/images/chem_solutions_electrochemistry_1795875420213.jpg',
    chapters: ['Solutions', 'Electrochemistry', 'The Solid State', 'Surface Chemistry'],
  },
  {
    title: 'Chemical Kinetics & d-/f-Block Elements — Rate Laws & Oxidation States',
    imagePath: '/src/assets/images/chem_kinetics_dblock_1795875421887.jpg',
    chapters: ['Chemical Kinetics', 'The d- and f-Block Elements'],
  },
  {
    title: 'Coordination Compounds — CFT Splitting, Spectrochemical Series & Isomers',
    imagePath: '/src/assets/images/chem_coordination_compounds_1795875421516.jpg',
    chapters: [
      'Coordination Compounds',
      'The p-Block Elements',
      'General Principles and Processes of Isolation of Elements',
    ],
  },
  {
    title: 'Haloalkanes, Haloarenes & Alcohols, Phenols, Ethers — Mechanisms',
    imagePath: '/src/assets/images/chem_haloalkanes_alcohols_1795875421983.jpg',
    chapters: ['Haloalkanes and Haloarenes', 'Alcohols, Phenols and Ethers'],
  },
  {
    title: 'Aldehydes, Ketones & Carboxylic Acids — Named Reactions Roadmap',
    imagePath: '/src/assets/images/chem_aldehydes_ketones_1795875422669.jpg',
    chapters: ['Aldehydes, Ketones and Carboxylic Acids'],
  },
  {
    title: 'Amines & Biomolecules — Synthesis, Tests & Structural Diagrams',
    imagePath: '/src/assets/images/chem_amines_biomolecules_1795875422427.jpg',
    chapters: ['Amines', 'Biomolecules', 'Polymers', 'Chemistry in Everyday Life'],
  },
];

export function getVisualSheetForChapter(chapter: string): ChapterVisualSheet {
  const lower = chapter.trim().toLowerCase();
  const match = CHAPTER_VISUAL_SHEETS.find((sheet) =>
    sheet.chapters.some((c) => lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower)),
  );
  return match || CHAPTER_VISUAL_SHEETS[0];
}

export interface ApkBuildStatus {
  ready: boolean;
  building: boolean;
  url: string;
  sizeBytes: number;
  builtAt: string | null;
  error: string | null;
}

