export type ExamType = 'Main' | 'Compartment';

export type QuestionType =
  | 'MCQ'
  | 'Assertion-Reason'
  | 'VSA'
  | 'SA'
  | 'Case-Based'
  | 'LA';

export type ChemistrySubjectBranch =
  | 'Physical Chemistry'
  | 'Inorganic Chemistry'
  | 'Organic Chemistry';

export const SUBJECT_BRANCHES: readonly ChemistrySubjectBranch[] = [
  'Physical Chemistry',
  'Inorganic Chemistry',
  'Organic Chemistry',
];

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
];

export interface ChapterVisualSheet {
  title: string;
  subtitle: string;
  imagePath: string;
}

const SHEET_SOLUTIONS_ELECTRO: ChapterVisualSheet = {
  title: 'Solutions & Electrochemistry Reference Sheet',
  subtitle: 'Raoult’s Law, Colligative Properties, Nernst Equation & Conductance Equations',
  imagePath: '/src/assets/images/chem_solutions_electrochemistry_1795875420213.jpg',
};

const SHEET_KINETICS_DBLOCK: ChapterVisualSheet = {
  title: 'Chemical Kinetics & d/f-Block Elements Reference Sheet',
  subtitle: 'Integrated Rate Laws, Arrhenius Equation, Lanthanoid Contraction & KMnO₄ Reactions',
  imagePath: '/src/assets/images/chem_kinetics_dblock_1795875421887.jpg',
};

const SHEET_COORDINATION: ChapterVisualSheet = {
  title: 'Coordination Compounds Reference Sheet',
  subtitle: 'Werner’s Theory, IUPAC Nomenclature, VBT Hybridisation & Crystal Field Splitting',
  imagePath: '/src/assets/images/chem_coordination_compounds_1795875421516.jpg',
};

const SHEET_HALOALKANES_ALCOHOLS: ChapterVisualSheet = {
  title: 'Haloalkanes, Haloarenes, Alcohols, Phenols & Ethers Sheet',
  subtitle: 'SN1 vs SN2 Mechanisms, Reimer-Tiemann, Kolbe & Williamson Ether Synthesis',
  imagePath: '/src/assets/images/chem_haloalkanes_alcohols_1795875421983.jpg',
};

const SHEET_ALDEHYDES_KETONES: ChapterVisualSheet = {
  title: 'Aldehydes, Ketones & Carboxylic Acids Reference Sheet',
  subtitle: 'Aldol Condensation, Cannizzaro Reaction, Tollens / Fehling & HVZ Conversions',
  imagePath: '/src/assets/images/chem_aldehydes_ketones_1795875422669.jpg',
};

const SHEET_AMINES_BIOMOLECULES: ChapterVisualSheet = {
  title: 'Amines & Biomolecules Reference Sheet',
  subtitle: 'Hoffmann Bromamide, Hinsberg Test, Diazonium Coupling, Glucose & Peptide Structures',
  imagePath: '/src/assets/images/chem_amines_biomolecules_1795875422427.jpg',
};

export const CHAPTER_VISUAL_SHEETS: Record<string, ChapterVisualSheet> = {
  Solutions: SHEET_SOLUTIONS_ELECTRO,
  Electrochemistry: SHEET_SOLUTIONS_ELECTRO,
  'The Solid State': SHEET_SOLUTIONS_ELECTRO,
  'Surface Chemistry': SHEET_SOLUTIONS_ELECTRO,
  'Chemical Kinetics': SHEET_KINETICS_DBLOCK,
  'The d- and f-Block Elements': SHEET_KINETICS_DBLOCK,
  'The p-Block Elements': SHEET_KINETICS_DBLOCK,
  'General Principles and Processes of Isolation of Elements': SHEET_KINETICS_DBLOCK,
  'Coordination Compounds': SHEET_COORDINATION,
  'Haloalkanes and Haloarenes': SHEET_HALOALKANES_ALCOHOLS,
  'Alcohols, Phenols and Ethers': SHEET_HALOALKANES_ALCOHOLS,
  Polymers: SHEET_HALOALKANES_ALCOHOLS,
  'Aldehydes, Ketones and Carboxylic Acids': SHEET_ALDEHYDES_KETONES,
  Amines: SHEET_AMINES_BIOMOLECULES,
  Biomolecules: SHEET_AMINES_BIOMOLECULES,
  'Chemistry in Everyday Life': SHEET_AMINES_BIOMOLECULES,
};

export function getVisualSheetForChapter(chapter: string): ChapterVisualSheet {
  return CHAPTER_VISUAL_SHEETS[chapter] ?? SHEET_SOLUTIONS_ELECTRO;
}

export function getChapterIndex(chapter: string): number {
  const idx = CANONICAL_CHAPTERS.indexOf(chapter);
  return idx === -1 ? CANONICAL_CHAPTERS.length : idx;
}

export function getChapterBranch(chapter: string): ChemistrySubjectBranch {
  const lower = (chapter || '').toLowerCase();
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
    lower.includes('d- and f') ||
    lower.includes('d and f') ||
    lower.includes('coordination') ||
    lower.includes('p-block') ||
    lower.includes('isolation')
  ) {
    return 'Inorganic Chemistry';
  }
  return 'Organic Chemistry';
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

export function isDefinitionQuestion(q: ExtractedQuestion): boolean {
  if (q.questionType === 'MCQ' || q.questionType === 'Assertion-Reason') return false;
  if (q.marks > 2) return false;
  const text = `${q.fullText} ${(q.subParts ?? []).map((s) => s.text).join(' ')}`.toLowerCase();
  return (
    text.includes('define ') ||
    text.includes('what is meant by') ||
    text.includes('what do you mean by') ||
    text.includes('state ')
  );
}

export interface QuestionAnswer {
  questionId: string;
  correctOption?: string;
  shortAnswer: string;
  keyFormulaOrEquation?: string;
  explanationSteps: string[];
  generatedAt: string;
}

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
  status: 'pending' | 'processing' | 'extracted' | 'error';
  questionCount: number;
  extractedAt?: string;
  errorMessage?: string;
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

export interface QuestionProgress {
  completed: boolean;
  flagged: boolean;
  updatedAt: number;
}

export type ProgressMap = Record<string, QuestionProgress>;

export interface QuizAttemptRecord {
  id: string;
  completedAt: string;
  chapter: string;
  questionCount: number;
  totalMarks: number;
  earnedMarks: number;
  durationSec: number;
}

export interface ApkBuildStatus {
  ready: boolean;
  building: boolean;
  url: string;
  sizeBytes: number;
  builtAt: string | null;
  error: string | null;
}
