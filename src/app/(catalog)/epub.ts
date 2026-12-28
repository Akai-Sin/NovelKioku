import {
  ZipReader,
  BlobReader,
  type FileEntry,
} from "@zip.js/zip.js/index-native.js";
import { checkText, splitChapters, type Chapters } from "@/lib/split-chapters";

function xml(text: string) {
  if (/<!ENTITY|<!DOCTYPE[^>]*\[|<\?xml-stylesheet/i.test(text))
    throw new Error();
  const doc = new DOMParser().parseFromString(
    text.replaceAll("&nbsp;", "&#160;"),
    "application/xml",
  );
  if (doc.querySelector("parsererror")) throw new Error();
  return doc;
}
function resolve(base: string, href: string | null) {
  if (!href || /^[\/\\]|[:\\]/.test(href)) throw new Error();
  const path = base.split("/").slice(0, -1);
  for (const p of decodeURIComponent(href.split("#")[0] ?? "").split("/")) {
    if (p === "..") {
      if (!path.pop()) throw new Error();
    } else if (p && p !== ".") path.push(p);
  }
  return path.join("/");
}
function extract(doc: Document, chapters: Chapters) {
  const body = doc.querySelector("body");
  if (!body) throw new Error();
  body
    .querySelectorAll(
      "script,style,nav,svg,iframe,object,template,form,link,[hidden]",
    )
    .forEach((n) => n.remove());
  const exact = body.querySelector('div[data-novelkioku="chapter"]');
  if (
    exact &&
    body.children.length === 2 &&
    body.firstElementChild?.localName === "h1" &&
    !exact.childElementCount
  ) {
    const label = body.firstElementChild.textContent ?? "";
    const content = exact.textContent ?? "";
    checkText(label);
    checkText(content);
    if (!label.trim() || !content.trim()) throw new Error();
    chapters.push({ title: label, text: content });
    return;
  }
  let title = "",
    text = "";
  function flush() {
    if (title && !text.trim()) chapters.push({ title, text: title });
    if (text.trim()) {
      const parts = splitChapters(
        text.replace(/^\n|\n$/g, ""),
        title || "Chương " + (chapters.length + 1),
      );
      for (const part of parts) chapters.push(part);
    }
    text = "";
  }
  function walk(n: Node) {
    if (n.nodeType === Node.TEXT_NODE) {
      text += n.textContent ?? "";
      return;
    }
    if (!(n instanceof Element)) return;
    const tag = n.localName;
    if (/^h[1-3]$/.test(tag) && n.textContent?.trim()) {
      if (title && !text.trim()) {
        title += " — " + n.textContent.trim();
        return;
      }
      flush();
      title = n.textContent.trim();
      checkText(title);
      return;
    }
    if (tag === "br") {
      text += "\n";
      return;
    }
    const block = /^(p|div|section|li|blockquote|pre|article)$/.test(tag);
    if (block && text && !text.endsWith("\n")) text += "\n";
    for (const child of n.childNodes) walk(child);
    if (block) text += "\n";
  }
  walk(body);
  flush();
}
export async function epub(file: File) {
  const zip = new ZipReader(new BlobReader(file), {
    useWebWorkers: false,
    checkSignature: true,
  });
  const files = new Map<string, FileEntry>();
  let left = 64 * 1024 * 1024;
  async function read(path: string) {
    const entry = files.get(path);
    if (!entry || entry.encrypted || entry.uncompressedSize > left)
      throw new Error();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    await entry.getData(
      new WritableStream<Uint8Array>({
        write(chunk) {
          left -= chunk.length;
          if (left < 0) throw new Error();
          text += decoder.decode(chunk, { stream: true });
        },
      }),
    );
    return text + decoder.decode();
  }
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      if (entry.directory) continue;
      if (files.size >= 20000 || files.has(entry.filename)) throw new Error();
      files.set(entry.filename, entry);
    }
    const container = xml(await read("META-INF/container.xml"));
    const path = resolve(
      "",
      container.querySelector("rootfile")?.getAttribute("full-path") ?? null,
    );
    const book = xml(await read(path));
    const title =
      book.getElementsByTagNameNS("*", "title")[0]?.textContent?.trim() || "";
    checkText(title);
    const manifest = new Map(
      Array.from(book.querySelectorAll("manifest > item"), (item) => [
        item.getAttribute("id"),
        item,
      ]),
    );
    const chapters: Chapters = [];
    const used = new Set<string>();
    for (const ref of book.querySelectorAll("spine > itemref")) {
      const item = manifest.get(ref.getAttribute("idref"));
      if (!item) throw new Error();
      if (item.getAttribute("properties")?.split(/\s+/).includes("nav"))
        continue;
      const src = resolve(path, item.getAttribute("href"));
      if (used.has(src)) throw new Error();
      used.add(src);
      extract(xml(await read(src)), chapters);
    }
    return { title, chapters };
  } finally {
    await zip.close();
  }
}
