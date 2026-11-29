import fs from 'fs';
import path from 'path';
import type { Response } from 'express';
import {
  type ExtractedQuestion,
  type ExtractionBatchState,
  type ExtractionStreamEvent,
  type PaperCatalogItem,
  type QuestionAnswer,
} from '../src/types/chemistry.ts';
import { downloadChemistryPdf, fetchChemistryCatalog } from './nextcloud.ts';
import {
  extractQuestionsFromPdf,
  GeminiRateLimitError,
  generateQuestionAnswersBatch,
} from './extractor.ts';

interface CachedPaperRecord {
  paperId: string;
  path: string;
  etag: string;
  extractedAt: string;
  questions: ExtractedQuestion[];
}

interface DiskStoreSchema {
  version: number;
  papers: Record<string, CachedPaperRecord>;
  answers?: Record<string, QuestionAnswer>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CACHE_FILE = path.join(DATA_DIR, 'chemistry-cache.json');
const PUBLIC_OFFLINE_FILE = path.resolve(process.cwd(), 'public', 'offline-chemistry-bank.json');

class ChemistryStore {
  private cache: DiskStoreSchema = { version: 1, papers: {} };
  private catalogCache: Omit<
    PaperCatalogItem,
    'status' | 'questionCount' | 'extractedAt' | 'errorMessage'
  >[] = [];
  private catalogFetchedAt = 0;
  private paperErrors: Record<string, string> = {};
  private processingIds = new Set<string>();
  private sseClients = new Set<Response>();
  private cancelRequested = false;

  private batchState: ExtractionBatchState = {
    active: false,
    total: 0,
    completed: 0,
    failed: 0,
    currentPaperIds: [],
  };

  constructor() {
    this.loadFromDisk();
    this.writePublicOfflineBundle();
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const raw = fs.readFileSync(CACHE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DiskStoreSchema;
        if (parsed && typeof parsed === 'object' && parsed.papers) {
          this.cache = parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read chemistry cache from disk:', err);
      this.cache = { version: 1, papers: {} };
    }

    // Safety recovery: if cache has 0 questions, recover from public/offline-chemistry-bank.json
    if (this.getAllQuestions().length === 0 && fs.existsSync(PUBLIC_OFFLINE_FILE)) {
      try {
        const rawBundle = fs.readFileSync(PUBLIC_OFFLINE_FILE, 'utf8');
        const bundle = JSON.parse(rawBundle) as {
          questions?: ExtractedQuestion[];
          answers?: Record<string, QuestionAnswer>;
          extractedPaperStats?: Array<{ paperId: string; extractedAt: string }>;
        };
        if (Array.isArray(bundle.questions) && bundle.questions.length > 0) {
          const statsMap = new Map(
            (bundle.extractedPaperStats ?? []).map((s) => [s.paperId, s.extractedAt]),
          );
          const grouped = new Map<string, ExtractedQuestion[]>();
          for (const q of bundle.questions) {
            const list = grouped.get(q.paperId) ?? [];
            list.push(q);
            grouped.set(q.paperId, list);
          }
          for (const [paperId, questions] of grouped.entries()) {
            this.cache.papers[paperId] = {
              paperId,
              path: '',
              etag: 'recovered',
              extractedAt: statsMap.get(paperId) ?? new Date().toISOString(),
              questions,
            };
          }
          if (bundle.answers && typeof bundle.answers === 'object') {
            this.cache.answers = { ...(this.cache.answers ?? {}), ...bundle.answers };
          }
          console.log(
            `Recovered ${bundle.questions.length} questions from public/offline-chemistry-bank.json`,
          );
        }
      } catch (err) {
        console.error('Failed to recover from public offline bundle:', err);
      }
    }
  }

  private writePublicOfflineBundle(): void {
    try {
      const publicDir = path.dirname(PUBLIC_OFFLINE_FILE);
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }
      const questions = this.getAllQuestions();
      const answers = this.getAllAnswers();
      const extractedPaperStats = Object.values(this.cache.papers).map((rec) => ({
        paperId: rec.paperId,
        extractedAt: rec.extractedAt,
        questionCount: rec.questions?.length ?? 0,
      }));
      fs.writeFileSync(
        PUBLIC_OFFLINE_FILE,
        JSON.stringify({
          generatedAt: new Date().toISOString(),
          questions,
          answers,
          extractedPaperStats,
        }),
        'utf8',
      );
    } catch (err) {
      console.error('Failed to write public offline bundle:', err);
    }
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(this.cache, null, 2), 'utf8');
      this.writePublicOfflineBundle();
    } catch (err) {
      console.error('Failed to persist chemistry cache to disk:', err);
    }
  }

  async getCatalog(forceRefresh = false): Promise<PaperCatalogItem[]> {
    const now = Date.now();
    if (forceRefresh || this.catalogCache.length === 0 || now - this.catalogFetchedAt > 5 * 60 * 1000) {
      this.catalogCache = await fetchChemistryCatalog();
      this.catalogFetchedAt = now;
    }

    return this.catalogCache.map((item) => {
      const cached = this.cache.papers[item.id];
      const isProcessing = this.processingIds.has(item.id);
      const errMsg = this.paperErrors[item.id];

      if (isProcessing) {
        return {
          ...item,
          status: 'processing',
          questionCount: cached?.questions.length ?? 0,
          extractedAt: cached?.extractedAt,
        };
      }

      if (cached && (cached.etag === item.etag || (cached.etag === 'recovered' && cached.questions.length > 0))) {
        if (cached.etag === 'recovered') {
          cached.etag = item.etag;
        }
        return {
          ...item,
          status: 'extracted',
          questionCount: cached.questions.length,
          extractedAt: cached.extractedAt,
        };
      }

      if (errMsg) {
        return {
          ...item,
          status: 'error',
          questionCount: 0,
          errorMessage: errMsg,
        };
      }

      return {
        ...item,
        status: 'pending',
        questionCount: 0,
      };
    });
  }

  getAllQuestions(): ExtractedQuestion[] {
    const all: ExtractedQuestion[] = [];
    for (const record of Object.values(this.cache.papers)) {
      if (Array.isArray(record.questions)) {
        all.push(...record.questions);
      }
    }
    return all;
  }

  getQuestionById(questionId: string): ExtractedQuestion | undefined {
    for (const record of Object.values(this.cache.papers)) {
      const found = record.questions?.find((q) => q.id === questionId);
      if (found) return found;
    }
    return undefined;
  }

  getCachedAnswer(questionId: string): QuestionAnswer | undefined {
    return this.cache.answers?.[questionId];
  }

  getAllAnswers(): Record<string, QuestionAnswer> {
    return { ...(this.cache.answers ?? {}) };
  }

  saveAnswer(answer: QuestionAnswer): void {
    if (!this.cache.answers) {
      this.cache.answers = {};
    }
    this.cache.answers[answer.questionId] = answer;
    this.saveToDisk();
  }

  saveAnswersBatch(answers: QuestionAnswer[]): void {
    if (answers.length === 0) return;
    if (!this.cache.answers) {
      this.cache.answers = {};
    }
    for (const ans of answers) {
      this.cache.answers[ans.questionId] = ans;
    }
    this.saveToDisk();
  }

  private prebakeState = {
    active: false,
    totalQuestions: 0,
    cachedAnswers: 0,
    newlyGenerated: 0,
    failedBatches: 0,
    lastError: null as string | null,
  };

  getPrebakeStatus() {
    const totalQuestions = this.getAllQuestions().length;
    const cachedAnswers = Object.keys(this.cache.answers ?? {}).length;
    return {
      ...this.prebakeState,
      totalQuestions,
      cachedAnswers,
    };
  }

  async startAnswerPrebake(): Promise<{ started: boolean; status: ReturnType<ChemistryStore['getPrebakeStatus']> }> {
    if (this.prebakeState.active) {
      return { started: false, status: this.getPrebakeStatus() };
    }
    const allQuestions = this.getAllQuestions();
    const existing = this.cache.answers ?? {};
    const missing = allQuestions.filter((q) => !existing[q.id]);

    this.prebakeState = {
      active: missing.length > 0,
      totalQuestions: allQuestions.length,
      cachedAnswers: Object.keys(existing).length,
      newlyGenerated: 0,
      failedBatches: 0,
      lastError: null,
    };

    if (missing.length === 0) {
      return { started: false, status: this.getPrebakeStatus() };
    }

    void this.runPrebakeWorker(missing);
    return { started: true, status: this.getPrebakeStatus() };
  }

  private async runPrebakeWorker(missing: ExtractedQuestion[]): Promise<void> {
    const batchSize = 15;
    const batches: ExtractedQuestion[][] = [];
    for (let i = 0; i < missing.length; i += batchSize) {
      batches.push(missing.slice(i, i + batchSize));
    }

    let cursor = 0;
    const concurrency = 3;
    let cooldownUntil = 0;

    const worker = async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= batches.length) break;

        const now = Date.now();
        if (cooldownUntil > now) {
          await new Promise((r) => setTimeout(r, cooldownUntil - now));
        }

        const chunk = batches[idx];
        let succeeded = false;
        for (let retry = 0; retry < 3 && !succeeded; retry++) {
          try {
            const generated = await generateQuestionAnswersBatch(chunk);
            this.saveAnswersBatch(generated);
            this.prebakeState.newlyGenerated += generated.length;
            this.prebakeState.cachedAnswers = Object.keys(this.cache.answers ?? {}).length;
            succeeded = true;
            if ((idx + 1) % 5 === 0 || idx === batches.length - 1) {
              console.log(
                `[Prebake] Progress: ${this.prebakeState.cachedAnswers}/${this.prebakeState.totalQuestions} answers cached`,
              );
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.prebakeState.lastError = msg;
            if (err instanceof GeminiRateLimitError) {
              cooldownUntil = Math.max(cooldownUntil, Date.now() + err.retryAfterMs);
              await new Promise((r) => setTimeout(r, err.retryAfterMs));
            } else {
              await new Promise((r) => setTimeout(r, 2500 * (retry + 1)));
            }
          }
        }
        if (!succeeded) {
          this.prebakeState.failedBatches += 1;
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.min(concurrency, batches.length) }, () => worker()),
      );
      // Second sweep for any stragglers that a batch skipped
      const remaining = this.getAllQuestions().filter((q) => !(this.cache.answers ?? {})[q.id]);
      if (remaining.length > 0 && remaining.length < missing.length) {
        console.log(`[Prebake] Sweep for ${remaining.length} remaining questions...`);
        for (let i = 0; i < remaining.length; i += 10) {
          try {
            const sub = remaining.slice(i, i + 10);
            const generated = await generateQuestionAnswersBatch(sub);
            this.saveAnswersBatch(generated);
            this.prebakeState.cachedAnswers = Object.keys(this.cache.answers ?? {}).length;
          } catch (err) {
            this.prebakeState.lastError = err instanceof Error ? err.message : String(err);
          }
        }
      }
    } finally {
      this.prebakeState.active = false;
      this.prebakeState.cachedAnswers = Object.keys(this.cache.answers ?? {}).length;
      console.log(
        `[Prebake] Complete: ${this.prebakeState.cachedAnswers}/${this.prebakeState.totalQuestions} answers saved.`,
      );
    }
  }

  getBatchState(): ExtractionBatchState {
    return { ...this.batchState, currentPaperIds: [...this.batchState.currentPaperIds] };
  }

  addSseClient(res: Response): void {
    this.sseClients.add(res);
    const snapshot: ExtractionStreamEvent = {
      type: 'snapshot',
      batch: this.getBatchState(),
    };
    res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
  }

  removeSseClient(res: Response): void {
    this.sseClients.delete(res);
  }

  private broadcast(event: ExtractionStreamEvent): void {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(payload);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }

  clearPaperCache(paperId: string): void {
    delete this.cache.papers[paperId];
    delete this.paperErrors[paperId];
    this.saveToDisk();
  }

  cancelExtraction(): void {
    if (this.batchState.active) {
      this.cancelRequested = true;
    }
  }

  async startExtraction(options: {
    paperIds?: string[];
    year?: number;
    includeVI?: boolean;
    force?: boolean;
  }): Promise<{ queued: number; alreadyCached: number; batch: ExtractionBatchState }> {
    if (this.batchState.active) {
      throw new Error('An extraction batch is already running. Wait for it to finish or cancel it first.');
    }

    const catalog = await this.getCatalog();
    let targets = catalog;

    if (options.paperIds && options.paperIds.length > 0) {
      const idSet = new Set(options.paperIds);
      targets = targets.filter((p) => idSet.has(p.id));
    } else {
      if (!options.includeVI) {
        targets = targets.filter((p) => !p.isVisuallyImpaired);
      }
      if (options.year) {
        targets = targets.filter((p) => p.year === options.year);
      }
    }

    const rawPending = options.force
      ? targets
      : targets.filter((p) => p.status !== 'extracted');

    // Interleave papers across years (2026, 2025, 2024, 2023, 2022...) so all years populate immediately
    const byYear = new Map<number, PaperCatalogItem[]>();
    for (const p of rawPending) {
      const list = byYear.get(p.year) ?? [];
      list.push(p);
      byYear.set(p.year, list);
    }
    const yearsDesc = Array.from(byYear.keys()).sort((a, b) => b - a);
    const toProcess: PaperCatalogItem[] = [];
    let added = true;
    while (added) {
      added = false;
      for (const y of yearsDesc) {
        const list = byYear.get(y);
        if (list && list.length > 0) {
          toProcess.push(list.shift()!);
          added = true;
        }
      }
    }

    const alreadyCached = targets.length - toProcess.length;

    if (toProcess.length === 0) {
      return {
        queued: 0,
        alreadyCached,
        batch: this.getBatchState(),
      };
    }

    this.cancelRequested = false;
    this.batchState = {
      active: true,
      total: toProcess.length,
      completed: 0,
      failed: 0,
      currentPaperIds: [],
      startedAt: new Date().toISOString(),
    };

    this.broadcast({
      type: 'batch_start',
      batch: this.getBatchState(),
    });

    // Run worker queue asynchronously in background
    void this.runWorkerQueue(toProcess);

    return {
      queued: toProcess.length,
      alreadyCached,
      batch: this.getBatchState(),
    };
  }

  async autoStartAllStandard(): Promise<void> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return;
    // All questions & answers are already bundled offline; avoid background API calls on boot.
    if (this.getAllQuestions().length > 0) return;
    if (this.batchState.active) return;

    try {
      const result = await this.startExtraction({ includeVI: false });
      if (result.queued > 0) {
        console.log(
          `Auto-extracting ${result.queued} remaining Chemistry question papers across all years (${result.alreadyCached} already cached)...`,
        );
      }
    } catch (err) {
      console.error('Auto-start extraction skipped:', err);
    }
  }

  private rateLimitCooldownUntil = 0;
  private lastGeminiStartAt = 0;

  private async waitForRateLimitGate(): Promise<void> {
    while (!this.cancelRequested) {
      const now = Date.now();
      const cooldownWait = this.rateLimitCooldownUntil - now;
      if (cooldownWait > 0) {
        await new Promise((r) => setTimeout(r, Math.min(cooldownWait, 5000)));
        continue;
      }
      const sinceLast = now - this.lastGeminiStartAt;
      if (sinceLast < 1200) {
        await new Promise((r) => setTimeout(r, 1200 - sinceLast));
        continue;
      }
      this.lastGeminiStartAt = Date.now();
      return;
    }
  }

  private async runWorkerQueue(initialQueue: PaperCatalogItem[]): Promise<void> {
    let queue = [...initialQueue];
    let pass = 0;
    const maxPasses = 4;

    let consecutiveRateLimits = 0;

    while (queue.length > 0 && pass < maxPasses && !this.cancelRequested) {
      pass += 1;
      let cursor = 0;
      const concurrency = 1;
      const retryNextPass: PaperCatalogItem[] = [];

      const worker = async () => {
        while (!this.cancelRequested) {
          const index = cursor++;
          if (index >= queue.length) break;

          const paper = queue[index];
          this.processingIds.add(paper.id);
          delete this.paperErrors[paper.id];
          this.batchState.currentPaperIds = Array.from(this.processingIds);

          this.broadcast({
            type: 'paper_start',
            batch: this.getBatchState(),
            paper: { ...paper, status: 'processing' },
          });

          const tStart = Date.now();
          try {
            const pdfBuffer = await downloadChemistryPdf(paper.path);
            await this.waitForRateLimitGate();
            if (this.cancelRequested) {
              this.processingIds.delete(paper.id);
              this.batchState.currentPaperIds = Array.from(this.processingIds);
              break;
            }

            const questions = await extractQuestionsFromPdf(paper, pdfBuffer);
            const extractedAt = new Date().toISOString();
            consecutiveRateLimits = 0;
            console.log(
              `[Extract] Pass ${pass}: ${paper.year} ${paper.examType} ${paper.filename} -> ${questions.length} Qs in ${Math.round((Date.now() - tStart) / 1000)}s`,
            );

            this.cache.papers[paper.id] = {
              paperId: paper.id,
              path: paper.path,
              etag: paper.etag,
              extractedAt,
              questions,
            };
            this.saveToDisk();

            this.processingIds.delete(paper.id);
            this.batchState.completed += 1;
            this.batchState.currentPaperIds = Array.from(this.processingIds);

            this.broadcast({
              type: 'paper_done',
              batch: this.getBatchState(),
              paper: {
                ...paper,
                status: 'extracted',
                questionCount: questions.length,
                extractedAt,
              },
              questionsAdded: questions.length,
            });
          } catch (err) {
            this.processingIds.delete(paper.id);
            this.batchState.currentPaperIds = Array.from(this.processingIds);

            const isRateLimit = err instanceof GeminiRateLimitError;
            const message = err instanceof Error ? err.message : String(err);

            if (isRateLimit) {
              consecutiveRateLimits += 1;
              this.rateLimitCooldownUntil = Math.max(
                this.rateLimitCooldownUntil,
                Date.now() + Math.min(Math.max(err.retryAfterMs, 15_000), 45_000),
              );
            } else {
              consecutiveRateLimits = 0;
            }

            const isAuthError =
              message.toLowerCase().includes('api key') ||
              message.toLowerCase().includes('gemini_api_key');

            const retryableSweep =
              (isRateLimit ||
                message.toLowerCase().includes('temporary service error') ||
                message.toLowerCase().includes('500') ||
                message.toLowerCase().includes('503') ||
                message.toLowerCase().includes('timeout') ||
                message.toLowerCase().includes('timed out')) &&
              pass < maxPasses &&
              consecutiveRateLimits < 5;

            if (retryableSweep && !this.cancelRequested) {
              console.log(
                `[Extract] Pass ${pass} cooldown on ${paper.year} ${paper.filename}: ${message}`,
              );
              retryNextPass.push(paper);
              delete this.paperErrors[paper.id];
              this.broadcast({
                type: 'paper_error',
                batch: this.getBatchState(),
                paper: {
                  ...paper,
                  status: 'pending',
                },
              });
            } else if ((isRateLimit && consecutiveRateLimits >= 5) || isAuthError) {
              console.log(
                `[Extract] Pausing batch cleanly (${isAuthError ? 'API key unavailable' : 'API quota limit'}).`,
              );
              this.cancelRequested = true;
              delete this.paperErrors[paper.id];
              this.broadcast({
                type: 'paper_error',
                batch: this.getBatchState(),
                paper: {
                  ...paper,
                  status: 'pending',
                },
                error: isAuthError ? message : undefined,
              });
              break;
            } else {
              console.log(
                `[Extract] Failed ${paper.year} ${paper.filename}: ${message}`,
              );
              this.paperErrors[paper.id] = message;
              this.batchState.failed += 1;
              this.broadcast({
                type: 'paper_error',
                batch: this.getBatchState(),
                paper: {
                  ...paper,
                  status: 'error',
                  errorMessage: message,
                },
                error: message,
              });
            }
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()),
      );

      queue = retryNextPass;
      if (queue.length > 0 && !this.cancelRequested) {
        this.rateLimitCooldownUntil = Math.max(
          this.rateLimitCooldownUntil,
          Date.now() + 20_000,
        );
      }
    }

    const wasCancelled = this.cancelRequested;
    this.processingIds.clear();
    this.batchState.active = false;
    this.batchState.currentPaperIds = [];
    this.cancelRequested = false;

    this.broadcast({
      type: wasCancelled ? 'batch_cancelled' : 'batch_complete',
      batch: this.getBatchState(),
    });
  }
}

export const chemistryStore = new ChemistryStore();
