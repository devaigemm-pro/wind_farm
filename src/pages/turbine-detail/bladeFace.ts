
// ─── Thumbnail → blade/face mapping (same as AnalyzeStep) ────────────────────
export function deriveBladeFace(thumbnailId: string): { blade: string; face: string } {
  // Legacy t1-t18 format
  if (thumbnailId.startsWith('t')) {
    const num = parseInt(thumbnailId.replace('t', ''), 10);
    if (num >= 1 && num <= 4) return { blade: 'A', face: 'LE' };
    if (num >= 5 && num <= 6) return { blade: 'A', face: 'SS' };
    if (num >= 7 && num <= 9) return { blade: 'B', face: 'LE' };
    if (num >= 10 && num <= 12) return { blade: 'B', face: 'SS' };
    if (num >= 13 && num <= 15) return { blade: 'C', face: 'LE' };
    if (num >= 16 && num <= 18) return { blade: 'C', face: 'SS' };
  }
  // UUID-based IDs from real photos — derive from annotation data not available here
  return { blade: '?', face: '?' };
}
