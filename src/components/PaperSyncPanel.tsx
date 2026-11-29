import { AlertCircle, CheckCircle2, Download, RefreshCw, RotateCw, Smartphone, Square } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ApkBuildStatus, ExtractionBatchState, PaperCatalogItem } from '../types/chemistry';

interface PaperSyncPanelProps {
  papers: PaperCatalogItem[];
  sourceUrl: string;
  loading: boolean;
  error: string | null;
  batch: ExtractionBatchState;
  cachedAnswerCount: number;
  totalExtractedQuestions: number;
  preCachingAnswers: boolean;
  apkStatus: ApkBuildStatus | null;
  onRefreshCatalog: () => void;
  onStartBatch: (options: {
    paperIds?: string[];
    year?: number;
    includeVI?: boolean;
    force?: boolean;
  }) => Promise<void>;
  onCancelBatch: () => Promise<void>;
  onClearPaperCache: (paperId: string) => Promise<void>;
  onPreCacheAnswers: () => Promise<void>;
  onDownloadOfflineHtml: () => void;
  onBuildApk: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PaperSyncPanel({
  papers,
  sourceUrl,
  loading,
  error,
  batch,
  cachedAnswerCount,
  totalExtractedQuestions,
  preCachingAnswers,
  apkStatus,
  onRefreshCatalog,
  onStartBatch,
  onCancelBatch,
  onClearPaperCache,
  onPreCacheAnswers,
  onDownloadOfflineHtml,
  onBuildApk,
}: PaperSyncPanelProps) {
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [includeVI, setIncludeVI] = useState<boolean>(false);

  const years = useMemo(() => {
    const unique = Array.from(new Set(papers.map((p) => p.year))).sort((a, b) => b - a);
    return unique;
  }, [papers]);

  const visiblePapers = useMemo(() => {
    return papers.filter((p) => {
      if (!includeVI && p.isVisuallyImpaired) return false;
      if (yearFilter !== 'all' && String(p.year) !== yearFilter) return false;
      if (examFilter !== 'all' && p.examType !== examFilter) return false;
      return true;
    });
  }, [papers, includeVI, yearFilter, examFilter]);

  const standardPapers = useMemo(
    () => papers.filter((p) => !p.isVisuallyImpaired),
    [papers],
  );
  const extractedCount = useMemo(
    () => standardPapers.filter((p) => p.status === 'extracted').length,
    [standardPapers],
  );
  const paperQuestionCount = useMemo(
    () => papers.reduce((sum, p) => sum + (p.questionCount || 0), 0),
    [papers],
  );
  const pendingVisibleIds = useMemo(
    () => visiblePapers.filter((p) => p.status !== 'extracted').map((p) => p.id),
    [visiblePapers],
  );

  const progressPct =
    batch.total > 0
      ? Math.round(((batch.completed + batch.failed) / batch.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Nextcloud Chemistry Question Papers
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Automatically filtered to Class 12 Chemistry question paper PDFs only
              (marking schemes and unrelated subjects excluded). Source:{' '}
              <span className="font-mono text-xs text-slate-700">{sourceUrl}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRefreshCatalog}
              disabled={loading || batch.active}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh List</span>
            </button>

            {totalExtractedQuestions > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void onPreCacheAnswers()}
                  disabled={preCachingAnswers || cachedAnswerCount >= totalExtractedQuestions}
                  className="px-4 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preCachingAnswers
                    ? 'Pre-caching Answers...'
                    : cachedAnswerCount >= totalExtractedQuestions
                      ? 'All Answers Cached Offline'
                      : `Pre-cache Missing Answers (${totalExtractedQuestions - cachedAnswerCount})`}
                </button>
                <button
                  type="button"
                  onClick={onDownloadOfflineHtml}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Offline App (.html)</span>
                </button>
              </>
            )}

            {batch.active ? (
              <button
                type="button"
                onClick={onCancelBatch}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Extraction</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onStartBatch({ paperIds: pendingVisibleIds })}
                  disabled={pendingVisibleIds.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Extract Pending ({pendingVisibleIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => onStartBatch({ includeVI })}
                  disabled={standardPapers.length === extractedCount && !includeVI}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Extract All Papers
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-500">Standard Chemistry Papers</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {standardPapers.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Extracted Papers</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {extractedCount} / {standardPapers.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Questions Indexed</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {paperQuestionCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Answers Cached Offline</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {cachedAnswerCount} / {totalExtractedQuestions}
            </p>
          </div>
        </div>

        {batch.active && (
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
              <span>
                Reading Chemistry PDFs and classifying questions by Chapter & Topic...
              </span>
              <span className="font-mono tabular-nums">
                {progressPct}% ({batch.completed} done
                {batch.failed > 0 ? `, ${batch.failed} failed` : ''})
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 border border-rose-200 bg-rose-50 rounded-lg flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Android Offline APK (With Home-Screen Widget)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {apkStatus?.building
                  ? 'Compiling Android APK with all currently extracted Chemistry papers and offline sheets...'
                  : apkStatus?.ready
                    ? `Ready to install on Android (${formatBytes(apkStatus.sizeBytes)}) — includes pre-bundled questions, chapter visual answer sheets, and home widget.`
                    : 'Package all extracted questions, offline sheets, and Android widget into an installable .apk file.'}
              </p>
              {apkStatus?.error && (
                <p className="text-xs text-rose-700 mt-1">{apkStatus.error}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {apkStatus?.ready && (
              <a
                href={`${apkStatus.url}?v=${encodeURIComponent(apkStatus.builtAt || 'latest')}`}
                download="ChemBank12-offline.apk"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Android APK</span>
              </a>
            )}
            <button
              type="button"
              disabled={Boolean(apkStatus?.building) || totalExtractedQuestions === 0}
              onClick={() => void onBuildApk()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${apkStatus?.building ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {apkStatus?.building
                  ? 'Building APK...'
                  : apkStatus?.ready
                    ? 'Rebuild APK with Latest Papers'
                    : 'Build Offline APK'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter papers by year"
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['all', 'Main', 'Compartment'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setExamFilter(type)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    examFilter === type
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {type === 'all' ? 'All Exams' : type}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeVI}
                onChange={(e) => setIncludeVI(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-600"
              />
              <span>Include Visually Impaired (56B) papers</span>
            </label>
          </div>

          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Showing {visiblePapers.length} papers
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Year</th>
                <th className="py-2.5 px-4">Exam</th>
                <th className="py-2.5 px-4">Set Code</th>
                <th className="py-2.5 px-4">Filename</th>
                <th className="py-2.5 px-4 text-right">Size</th>
                <th className="py-2.5 px-4 text-right">Questions</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading && visiblePapers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Loading Nextcloud Chemistry catalog...
                  </td>
                </tr>
              ) : visiblePapers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No Chemistry question papers match the selected filter.
                  </td>
                </tr>
              ) : (
                visiblePapers.map((paper) => (
                  <tr key={paper.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-900">
                      {paper.year}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">
                      {paper.examType}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900">
                      {paper.setCode}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-[260px] truncate">
                      {paper.filename}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500">
                      {formatBytes(paper.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900">
                      {paper.questionCount > 0 ? paper.questionCount : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      {paper.status === 'extracted' && (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Extracted</span>
                        </span>
                      )}
                      {paper.status === 'processing' && (
                        <span className="inline-flex items-center gap-1.5 text-sky-700 font-medium">
                          <RotateCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Reading PDF</span>
                        </span>
                      )}
                      {paper.status === 'pending' && (
                        <span className="text-slate-500">Pending</span>
                      )}
                      {paper.status === 'error' && (
                        <span
                          title={paper.errorMessage}
                          className="inline-flex items-center gap-1.5 text-rose-700 font-medium"
                        >
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="max-w-[180px] truncate">
                            {paper.errorMessage || 'Failed'}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {paper.status === 'extracted' ? (
                        <button
                          type="button"
                          disabled={batch.active}
                          onClick={async () => {
                            await onClearPaperCache(paper.id);
                            await onStartBatch({ paperIds: [paper.id], force: true });
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Re-extract
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={batch.active || paper.status === 'processing'}
                          onClick={() => onStartBatch({ paperIds: [paper.id] })}
                          className="px-2.5 py-1 text-xs font-semibold text-sky-700 border border-sky-200 bg-sky-50 hover:bg-sky-100 rounded-md disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Extract
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
