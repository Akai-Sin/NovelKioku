import { isReading, type Mark, type Reading } from "@/lib/reader-sync";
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
  constructor(initial: Reading) {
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
        this.sending.has(Number(id))
      )
        continue;
      this.pending.delete(Number(id));
      this.rows[id] = row;
      changed = true;
    }
    if (changed) this.notify();
    this.flush();
  }
  size() {
    const size = this.pending.get(0) ?? this.rows[0]?.value;
    return typeof size === "string" ? size : undefined;
  }
  mark(book: number) {
    const value = this.pending.get(book) ?? this.rows[book]?.value;
    return typeof value === "object" ? value : null;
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
        update: { book, value, revision },
      });
      if (!response.ok) return;
      const result: unknown = await response.json();
      if (!isReading(result)) return;
      const row = result[book];
      if (!row) return;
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
