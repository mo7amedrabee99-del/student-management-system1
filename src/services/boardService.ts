import {
  BoardExtraField,
  BoardLessonItem,
  FormattedBoardImage,
  detectBranchCategory,
  formatBoardImageUrl,
  normalizeBoardGradeName,
  parseAllBoardRowsFromSheet,
} from '../utils/sheetParsers';
import { getPortalTokenForStudent } from './sheetsService';

export {
  detectBranchCategory,
  formatBoardImageUrl,
  normalizeBoardGradeName,
  parseAllBoardRowsFromSheet,
};
export type { BoardExtraField, BoardLessonItem, FormattedBoardImage };

/**
 * Fetches grade-locked classroom board lessons strictly through the server API proxy
 * for a verified student code. Zero Google Sheet IDs or peer-grade boards reach the client.
 */
export async function fetchGradeBoardsForStudent(
  gradeName: string,
  studentCode: string
): Promise<BoardLessonItem[]> {
  if (!gradeName.trim() || !studentCode.trim()) return [];

  const portalToken = getPortalTokenForStudent(gradeName, studentCode);
  const res = await fetch('/api/boards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      grade: gradeName,
      studentCode,
      portalToken,
    }),
  });

  if (!res.ok) {
    return [];
  }

  const data = await res.json();
  return Array.isArray(data.items) ? (data.items as BoardLessonItem[]) : [];
}
