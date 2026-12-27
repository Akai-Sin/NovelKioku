import { loadMark } from "./reading-position";
import {
  validChange,
  isReading,
  type Mark,
  type Reading,
} from "@/lib/reader-sync";
import { account } from "./account";

// In-memory only. Each device must present the last acknowledged revision.
// A stale write gets the current server row instead of replacing it.
export class ReaderCloud {
  private rows: Reading;
  private pending = new Map<number, Mark | string>();
  private sending = new Set<number>();
  private timers = new Map<number, number>();
  private listeners = new Set<() => void>();
  private epoch = 0;
  private resetBook?: number;
  readonly reader: string | undefined;
  private legacy = new Map<number, Mark>();
  constructor(initial: Reading, reader?: string) {
    this.reader = reader;
    this.rows = { ...initial };
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.epoch;
  private notify() {
    this.epoch++;
    for (const listener of this.listeners) listener();
  }
  merge(rows: Reading) {
    let changed = false;
    for (const [id, row] of Object.entries(rows)) {
      if (
        row.revision <= (this.rows[id]?.revision ?? 0) ||
        (row.value !== "removed" && this.sending.has(Number(id)))
      )
        continue;
      this.pending.delete(Number(id));
      this.legacy.delete(Number(id));
      this.rows[id] = row;
      changed = true;
    }
    if (changed) this.notify();
    this.flush();
  }
  adopt(scope: string, ids: number[]) {
    if (!this.reader || !scope) return;
    let added = false;
    for (const id of ids) {
      if (this.rows[id] || this.pending.has(id)) continue;
      const mark = loadMark(scope + "/novel/" + id);
      if (mark && validChange({ book: id, revision: 0, value: mark })) {
        this.legacy.set(id, mark);
        added = true;
      }
    }
    if (added) {
      this.notify();
      void this.migrate();
    }
  }
  private migrating = false;
  private async migrate() {
    if (this.migrating) return;
    this.migrating = true;
    try {
      for (const [book, value] of this.legacy) {
        if (!this.rows[book] && !this.pending.has(book)) {
          this.pending.set(book, value);
          await this.send(book);
          if (!this.rows[book]) break;
        }
        this.legacy.delete(book);
      }
    } finally {
      this.migrating = false;
    }
  }
  size() {
    const size = this.pending.get(0) ?? this.rows[0]?.value;
    return typeof size === "string" ? size : undefined;
  }
  mark(book: number) {
    const value =
      this.pending.get(book) ?? this.rows[book]?.value ?? this.legacy.get(book);
    return typeof value === "object" ? value : null;
  }
  removed(book: number) {
    return !this.pending.has(book) && this.rows[book]?.value === "removed";
  }
  async forget(books: number[], all: boolean) {
    const response = await account({
      action: "clearHistory",
      ...(this.reader ? { reader: this.reader } : {}),
      removal: { books, all },
    });
    if (!response.ok) throw new Error("DELETE_FAILED");
    const result: unknown = await response.json();
    if (
      !isReading(result) ||
      books.some((book) => result[book]?.value !== "removed")
    )
      throw new Error("DELETE_FAILED");
    this.merge(result);
  }
  restart(book: number) {
    this.resetBook = book;
  }
  consumeRestart(book: number) {
    const reset = this.resetBook === book;
    delete this.resetBook;
    return reset;
  }
  write(book: number, value: Mark | string) {
    this.pending.set(book, value);
    if (!book) this.notify();
    if (!this.timers.has(book))
      this.timers.set(
        book,
        window.setTimeout(() => void this.send(book), book ? 850 : 100),
      );
  }
  flush = () => {
    for (const book of this.pending.keys()) void this.send(book);
  };
  cancel() {
    for (const timer of this.timers.values()) window.clearTimeout(timer);
    this.timers.clear();
    this.pending.clear();
    this.legacy.clear();
  }
  private async send(book: number) {
    window.clearTimeout(this.timers.get(book));
    this.timers.delete(book);
    const value = this.pending.get(book);
    if (value === undefined || this.sending.has(book)) return;
    const revision = this.rows[book]?.revision ?? 0;
    this.sending.add(book);
    try {
      const response = await account({
        action: "reading",
        ...(this.reader
          ? { reader: this.reader, legacy: this.legacy.get(book) === value }
          : {}),
        update: { book, value, revision },
      });
      if (!response.ok) return;
      const result: unknown = await response.json();
      if (!isReading(result)) return;
      const row = result[book];
      if (!row || row.revision < (this.rows[book]?.revision ?? 0)) return;
      if (row.value === "removed") this.legacy.delete(book);
      this.rows[book] = row;
      const match =
        typeof value === "string"
          ? value === row.value
          : typeof row.value === "object" &&
            Object.entries(row.value).every(
              ([k, v]) => k === "readAt" || value[k as keyof Mark] === v,
            );
      if (!match || value === this.pending.get(book)) this.pending.delete(book);
      if (!match) this.notify();
      if (this.pending.has(book) && !this.timers.has(book))
        this.timers.set(
          book,
          window.setTimeout(() => void this.send(book), 0),
        );
    } catch {
      // Retain in memory for the next foreground refresh or page hide.
    } finally {
      this.sending.delete(book);
    }
  }
}
