import fs from 'node:fs';
import path from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

export function ensureUploadsDir(): string {
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  }
  return UPLOADS_ROOT;
}

/**
 * Verifies a stored relative filename stays strictly inside UPLOADS_ROOT.
 */
export function resolveSafeUploadPath(storedFileName: string): string | null {
  if (!storedFileName) return null;
  const safeName = path.basename(storedFileName);
  const resolved = path.resolve(UPLOADS_ROOT, safeName);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

export interface ExtractedChunk {
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

export async function extractDocumentChunks(
  filePath: string,
  mimeType: string,
): Promise<{ pageCount: number; chunks: ExtractedChunk[] }> {
  const isPdf = mimeType === 'application/pdf' || filePath.toLowerCase().endsWith('.pdf');
  const pages: { pageNumber: number; text: string }[] = [];

  if (isPdf) {
    try {
      const buffer = fs.readFileSync(filePath);
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: false });
      const rawPages = Array.isArray(text) ? text : [String(text || '')];
      rawPages.forEach((p, idx) => {
        const cleaned = (p || '').replace(/\s+/g, ' ').trim();
        if (cleaned) {
          pages.push({ pageNumber: idx + 1, text: cleaned });
        }
      });
    } catch (error) {
      console.error('PDF text extraction warning:', error);
    }
  } else {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const cleaned = raw.replace(/\r\n/g, '\n').trim();
    if (cleaned) {
      // Split text/markdown documents into virtual pages every ~2400 characters.
      const pageSize = 2400;
      for (let i = 0; i < cleaned.length; i += pageSize) {
        pages.push({
          pageNumber: Math.floor(i / pageSize) + 1,
          text: cleaned.slice(i, i + pageSize).trim(),
        });
      }
    }
  }

  const chunks: ExtractedChunk[] = [];
  const chunkSize = 850;
  const overlap = 120;
  let chunkIndex = 0;

  for (const page of pages) {
    const text = page.text;
    if (text.length <= chunkSize) {
      chunks.push({
        pageNumber: page.pageNumber,
        chunkIndex: chunkIndex++,
        content: text,
      });
      continue;
    }

    let start = 0;
    while (start < text.length) {
      const end = Math.min(text.length, start + chunkSize);
      const slice = text.slice(start, end).trim();
      if (slice.length > 40) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: chunkIndex++,
          content: slice,
        });
      }
      if (end >= text.length) break;
      start = Math.max(0, end - overlap);
    }
  }

  return {
    pageCount: Math.max(1, pages.length),
    chunks,
  };
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'for', 'to', 'in',
  'of', 'with', 'by', 'from', 'about', 'what', 'when', 'where', 'who', 'how',
  'can', 'you', 'me', 'my', 'our', 'your', 'this', 'that', 'these', 'those',
  'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did',
  'tell', 'show', 'explain', 'give', 'please', 'find', 'summary', 'summarize',
]);

export function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export interface RankableChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

export function rankChunksByRelevance(
  query: string,
  chunks: RankableChunk[],
  limit = 6,
): Array<RankableChunk & { score: number }> {
  const terms = tokenizeQuery(query);
  if (chunks.length === 0) return [];

  if (terms.length === 0) {
    return chunks.slice(0, limit).map((c) => ({ ...c, score: 1 }));
  }

  const scored = chunks.map((chunk) => {
    const haystack = `${chunk.documentTitle} ${chunk.content}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (haystack.includes(term)) {
        const occurrences = haystack.split(term).length - 1;
        score += Math.min(occurrences, 4) * (chunk.documentTitle.toLowerCase().includes(term) ? 2.5 : 1);
      }
    }
    return { ...chunk, score };
  });

  const matching = scored.filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
  if (matching.length > 0) {
    return matching.slice(0, limit);
  }
  // If user asked a general question like "summarize this PDF", return initial chunks.
  return scored.slice(0, Math.min(4, limit));
}
