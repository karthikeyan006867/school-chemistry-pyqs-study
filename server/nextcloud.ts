import { XMLParser } from 'fast-xml-parser';
import type { ExamType, PaperCatalogItem } from '../src/types/chemistry.ts';

const NEXTCLOUD_HOST = 'nextcloud.sudharshans.me';
const SHARE_TOKEN = '12-question-papers';
const WEBDAV_BASE = `https://${NEXTCLOUD_HOST}/public.php/webdav`;
const CHEMISTRY_ROOT_PATH = '/public.php/webdav/Chemistry/';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
});

function getAuthHeader(): string {
  const encoded = Buffer.from(`${SHARE_TOKEN}:`, 'utf8').toString('base64');
  return `Basic ${encoded}`;
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function isChemistryQuestionPaperFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  if (!lower.endsWith('.pdf')) return false;

  // Exclude non-chemistry papers accidentally stored inside Chemistry folders (e.g. 58_C_1 Economics.pdf)
  const nonChemKeywords = [
    'economics',
    'physics',
    'maths',
    'mathematics',
    'english',
    'computer',
    'accountancy',
    'business',
    'biology',
  ];
  if (nonChemKeywords.some((kw) => lower.includes(kw))) {
    return false;
  }

  // CBSE Chemistry subject code is 56
  return lower.startsWith('56') || lower.includes('chemistry');
}

function parseSetCode(filename: string): string {
  const withoutExt = filename.replace(/\.pdf$/i, '').trim();
  const cleaned = withoutExt
    .replace(/\s*_?\s*chemistry.*$/i, '')
    .replace(/\s+for\s+vi.*$/i, '')
    .trim();
  return cleaned || withoutExt;
}

function isVisuallyImpairedPaper(filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    lower.includes('(b)') ||
    lower.includes('-b-') ||
    lower.includes('_b_') ||
    lower.includes('56 b') ||
    lower.includes('56_b') ||
    lower.includes('visually') ||
    lower.includes('for vi')
  );
}

async function propfind(urlPath: string, depth: '0' | '1' | '2'): Promise<Array<{
  href: string;
  isCollection: boolean;
  contentLength: number;
  etag: string;
}>> {
  const targetUrl = new URL(urlPath, `https://${NEXTCLOUD_HOST}`);
  if (targetUrl.hostname !== NEXTCLOUD_HOST || targetUrl.protocol !== 'https:') {
    throw new Error('Blocked non-allowlisted Nextcloud host');
  }

  const res = await fetch(targetUrl.toString(), {
    method: 'PROPFIND',
    headers: {
      Authorization: getAuthHeader(),
      Depth: depth,
      'User-Agent': 'ChemBank12/1.0',
    },
  });

  if (!res.ok && res.status !== 207) {
    throw new Error(`Nextcloud WebDAV PROPFIND failed (${res.status} ${res.statusText})`);
  }

  const xml = await res.text();
  const parsed = xmlParser.parse(xml) as {
    multistatus?: {
      response?: unknown;
    };
  };

  const responses = asArray(parsed?.multistatus?.response) as Array<{
    href?: string;
    propstat?: unknown;
  }>;

  const items: Array<{
    href: string;
    isCollection: boolean;
    contentLength: number;
    etag: string;
  }> = [];

  for (const entry of responses) {
    const href = entry.href;
    if (!href) continue;

    const propstats = asArray(entry.propstat) as Array<{
      prop?: {
        resourcetype?: { collection?: unknown };
        getcontentlength?: number | string;
        getetag?: string;
      };
    }>;

    let isCollection = false;
    let contentLength = 0;
    let etag = '';

    for (const ps of propstats) {
      if (ps.prop?.resourcetype && 'collection' in ps.prop.resourcetype) {
        isCollection = true;
      }
      if (ps.prop?.getcontentlength !== undefined) {
        contentLength = Number(ps.prop.getcontentlength) || 0;
      }
      if (ps.prop?.getetag) {
        etag = String(ps.prop.getetag).replace(/"/g, '');
      }
    }

    items.push({ href, isCollection, contentLength, etag });
  }

  return items;
}

export async function fetchChemistryCatalog(): Promise<
  Omit<PaperCatalogItem, 'status' | 'questionCount' | 'extractedAt' | 'errorMessage'>[]
> {
  const entries = await propfind(CHEMISTRY_ROOT_PATH, '2');
  const papers: Omit<
    PaperCatalogItem,
    'status' | 'questionCount' | 'extractedAt' | 'errorMessage'
  >[] = [];

  for (const entry of entries) {
    if (entry.isCollection) continue;

    const decodedPath = decodeURIComponent(entry.href);
    const segments = decodedPath.split('/').filter(Boolean);
    // Expected: ['public.php', 'webdav', 'Chemistry', 'CY_2025_Main_QP', '56-1-1_Chemistry.pdf']
    if (segments.length < 5) continue;

    const folderName = segments[segments.length - 2];
    const filename = segments[segments.length - 1];

    // Only select Question Paper folders (CY_YYYY_Main_QP or CY_YYYY_Comp_QP), skip _MS
    const folderMatch = folderName.match(/^CY_(\d{4})_(Main|Comp)_QP$/i);
    if (!folderMatch) continue;

    if (!isChemistryQuestionPaperFile(filename)) continue;

    const year = Number(folderMatch[1]);
    const examType: ExamType = folderMatch[2].toLowerCase() === 'comp' ? 'Compartment' : 'Main';
    const relativePath = entry.href.replace(/^\/public\.php\/webdav/, '');
    const id = Buffer.from(relativePath, 'utf8').toString('base64url');

    papers.push({
      id,
      path: entry.href,
      filename,
      year,
      examType,
      setCode: parseSetCode(filename),
      isVisuallyImpaired: isVisuallyImpairedPaper(filename),
      sizeBytes: entry.contentLength,
      etag: entry.etag || `${entry.contentLength}`,
    });
  }

  papers.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (a.examType !== b.examType) return a.examType === 'Main' ? -1 : 1;
    return a.filename.localeCompare(b.filename);
  });

  return papers;
}

let downloadQueueTail: Promise<void> = Promise.resolve();

async function withDownloadLock<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = downloadQueueTail;
  downloadQueueTail = next;
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function downloadChemistryPdf(webdavPath: string): Promise<Buffer> {
  if (!webdavPath.startsWith(CHEMISTRY_ROOT_PATH)) {
    throw new Error('Invalid Nextcloud Chemistry file path');
  }

  const targetUrl = new URL(webdavPath, `https://${NEXTCLOUD_HOST}`);
  if (targetUrl.hostname !== NEXTCLOUD_HOST || targetUrl.protocol !== 'https:') {
    throw new Error('Blocked non-allowlisted download URL');
  }

  // Ensure URL points strictly to Nextcloud Chemistry directory
  if (!targetUrl.pathname.startsWith(CHEMISTRY_ROOT_PATH)) {
    throw new Error('Blocked path outside Nextcloud Chemistry directory');
  }

  return withDownloadLock(async () => {
    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch(targetUrl.toString(), {
          method: 'GET',
          headers: {
            Authorization: getAuthHeader(),
            'User-Agent': 'ChemBank12/1.0',
          },
        });

        if (!res.ok) {
          const retryable = res.status >= 500 || res.status === 429;
          const err = new Error(`Failed to download PDF (${res.status} ${res.statusText})`);
          if (retryable && attempt < 4) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 700 * attempt));
            continue;
          }
          throw err;
        }

        const arrayBuffer = await res.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        if (buffer.length < 100 || !buffer.subarray(0, 4).toString('ascii').includes('%PDF')) {
          throw new Error('Downloaded file is not a valid PDF document');
        }

        return buffer;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < 4) {
          await new Promise((r) => setTimeout(r, 700 * attempt));
          continue;
        }
        throw lastErr;
      }
    }
    throw lastErr || new Error('Failed to download PDF');
  });
}

export const NEXTCLOUD_SOURCE_INFO = {
  baseUrl: WEBDAV_BASE,
  shareUrl: `https://${NEXTCLOUD_HOST}/s/${SHARE_TOKEN}`,
};
