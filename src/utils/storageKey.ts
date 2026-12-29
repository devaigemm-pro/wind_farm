/**
 * Make a file name safe to use inside a Supabase Storage key. Storage rejects
 * keys with spaces/unicode separators ("Invalid key"), e.g. macOS screenshot
 * names contain a narrow no-break space (U+202F). Keep the original name in the
 * database column; use this only for the storage path.
 */
export function safeStorageName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.-]+/g, '_');
}
