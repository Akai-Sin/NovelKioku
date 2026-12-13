// Preserve the reader API while sharing exact revision and scalar validation with search.
export { byteOffsetToUtf16, chapterByteLength, parseChapterSelection, parseReaderLocator,
  parseReaderResult, resolveReaderLocator, utf16ToByteOffset,
  type ChapterSelection, type ReaderLocator, type ReaderResult, type ReaderScope,
  type ResolvedLocator } from "../../shared/reader-values.ts";
