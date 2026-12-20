/**
 * Join page texts while keeping newlines. Avoid unpdf `mergePages: true` — that path
 * collapses every whitespace run (including line breaks) into a single space.
 */
export function joinPdfPageTexts(pages: string | string[]): string {
  const list = Array.isArray(pages) ? pages : [pages]
  return list
    .map((page) => page.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trimEnd())
    .filter((page) => page.trim().length > 0)
    .join('\n\n')
    .trim()
}
