import { ZipWriter, Uint8ArrayReader } from "@zip.js/zip.js/index-native.js";
import { checkText } from "../../lib/split-chapters.ts";
import { coverSource, type Story } from "../../lib/story.ts";
import { groups } from "../../lib/volumes.ts";

export type ExportOptions = {
  format: "txt" | "epub";
  metadata: boolean;
  contents: boolean;
  cover?: string;
};
const encoder = new TextEncoder();
function xml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\r", "&#13;");
}
function* pieces(text: string) {
  for (let i = 0; i < text.length;) {
    let end = Math.min(i + 8192, text.length);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1] ?? "")) end--;
    yield text.slice(i, end);
    i = end;
  }
}
const signature = "NovelKioku · TXT\n";
export function readTextExport(text: string) {
  if (!text.startsWith(signature)) return;
  checkText(text);
  const [head, ...parts] = text.slice(signature.length).split("\f");
  const title = head?.split("\n", 1)[0];
  if (!title?.trim() || !parts.length) throw new Error();
  const chapters = parts.map((part) => {
    const match = /^\n(?:## [^\n]*\n)?# ([^\n]+)\n\n/.exec(part);
    if (!match?.[1] || !part.endsWith("\n\n")) throw new Error();
    const body = part.slice(match[0].length, -2);
    if (!body.trim()) throw new Error();
    return { title: match[1], text: body };
  });
  return { title, chapters };
}

export async function writeBook(
  book: Story,
  options: ExportOptions,
  write: (chunk: Uint8Array) => Promise<void>,
  signal: AbortSignal,
) {
  const { title, chapters, volumes = [], discovery } = book;
  const meta = options.metadata ? discovery : undefined;
  const summary = options.metadata ? book.summary : "";
  const sections = groups(chapters, volumes).filter((g) => g.count);
  const grouped = volumes.length > 0;
  if (!chapters.length || !title.trim()) throw new Error();
  function validate(s: string, line = false) {
    checkText(s);
    if (
      /[\p{Cc}\uFFFE\uFFFF]/u.test(s.replace(/[\n\r\t]/g, "")) ||
      (line && /[\r\n]/.test(s))
    )
      throw new Error();
  }
  validate(title, true);
  for (const s of [
    summary,
    meta?.writer ?? "",
    meta?.status ?? "",
    ...(meta?.genres ?? []),
  ])
    validate(s);
  for (const section of sections) validate(section.title, true);
  let tick = performance.now();
  async function emit(bytes: Uint8Array) {
    for (let i = 0; i < bytes.length; i += 65536) {
      if (performance.now() - tick > 32) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        tick = performance.now();
      }
      signal.throwIfAborted();
      await write(bytes.slice(i, i + 65536));
    }
  }
  for (const c of chapters) {
    signal.throwIfAborted();
    if (!c.title.trim() || !c.text.trim()) throw new Error();
    validate(c.title, true);
  }
  function* contents(html: boolean) {
    for (const section of sections) {
      if (grouped)
        yield html
          ? "<li><span>" + xml(section.title) + "</span><ol>"
          : "\n" + section.title + "\n";
      for (let i = section.start; i < section.start + section.count; i++) {
        const label = chapters[i]?.title ?? "";
        yield html
          ? '<li><a href="c' + (i + 1) + '.xhtml">' + xml(label) + "</a></li>"
          : i + 1 + ". " + label + "\n";
      }
      if (grouped && html) yield "</ol></li>";
    }
  }
  function* body(text: string, html: boolean) {
    for (const part of pieces(text)) {
      validate(part);
      yield html ? xml(part) : part;
    }
  }
  if (options.format === "txt") {
    function* plain() {
      yield signature + title + "\n";
      if (meta?.writer) yield "Tác giả: " + meta.writer + "\n";
      if (meta?.genres.length)
        yield "Thể loại: " + meta.genres.join(", ") + "\n";
      if (meta?.status) yield "Tình trạng: " + meta.status + "\n";
      if (summary) yield "\nTóm tắt\n" + summary + "\n";
      if (options.contents) {
        yield "\nMục lục\n";
        yield* contents(false);
      }
      yield "\n";
      for (const section of sections) {
        for (let i = section.start; i < section.start + section.count; i++) {
          const c = chapters[i];
          if (!c) throw new Error();
          yield (
            "\f\n" +
            (grouped && i === section.start
              ? "## " + section.title + "\n"
              : "") +
            "# " +
            c.title +
            "\n\n"
          );
          yield* body(c.text, false);
          yield "\n\n";
        }
      }
    }
    let buffer = "";
    for (const part of plain()) {
      buffer += part;
      if (buffer.length >= 8192) {
        await emit(encoder.encode(buffer));
        buffer = "";
      }
    }
    if (buffer) await emit(encoder.encode(buffer));
    return;
  }
  const zip = new ZipWriter(new WritableStream<Uint8Array>({ write: emit }), {
    useWebWorkers: false,
    extendedTimestamp: false,
    signal,
  });
  async function add(path: string, parts: Iterable<string>) {
    signal.throwIfAborted();
    const source = parts[Symbol.iterator]();
    await zip.add(
      path,
      new ReadableStream<Uint8Array>({
        pull(controller) {
          signal.throwIfAborted();
          let buffer = "";
          while (buffer.length < 8192) {
            const part = source.next();
            if (part.done) break;
            buffer += part.value;
          }
          if (buffer) controller.enqueue(encoder.encode(buffer));
          else controller.close();
        },
      }),
    );
  }
  await zip.add(
    "mimetype",
    new Uint8ArrayReader(encoder.encode("application/epub+zip")),
    { level: 0, dataDescriptor: false },
  );
  await add("META-INF/container.xml", [
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  ]);
  const cover = options.cover;
  if (cover) {
    if (!coverSource(cover)) throw new Error();
    await zip.add(
      "cover.webp",
      new Uint8ArrayReader(
        Uint8Array.from(atob(cover.slice(cover.indexOf(",") + 1)), (c) =>
          c.charCodeAt(0),
        ),
      ),
    );
  }
  function* packageFile() {
    yield (
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="vi"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:' +
      crypto.randomUUID() +
      "</dc:identifier><dc:title>" +
      xml(title) +
      '</dc:title><dc:language>vi</dc:language><meta property="dcterms:modified">' +
      new Date().toISOString().slice(0, 19) +
      "Z</meta>"
    );
    if (meta?.writer) yield "<dc:creator>" + xml(meta.writer) + "</dc:creator>";
    for (const genre of meta?.genres ?? [])
      yield "<dc:subject>" + xml(genre) + "</dc:subject>";
    if (summary || meta?.status)
      yield (
        "<dc:description>" +
        xml([summary, meta?.status].filter(Boolean).join("\n")) +
        "</dc:description>"
      );
    yield '</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>';
    if (cover)
      yield '<item id="cover" href="cover.webp" media-type="image/webp" properties="cover-image"/>';
    for (let i = 1; i <= chapters.length; i++)
      yield (
        '<item id="c' +
        i +
        '" href="c' +
        i +
        '.xhtml" media-type="application/xhtml+xml"/>'
      );
    yield "</manifest><spine>";
    if (options.contents) yield '<itemref idref="nav"/>';
    for (let i = 1; i <= chapters.length; i++)
      yield '<itemref idref="c' + i + '"/>';
    yield "</spine></package>";
  }
  await add("book.opf", packageFile());
  const page = (heading: string) =>
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi" lang="vi"><head><title>' +
    xml(heading) +
    "</title><style>body{line-height:1.7} .story-text{white-space:pre-wrap;overflow-wrap:anywhere} img{max-width:100%}</style></head><body>";
  function* navigation() {
    yield (
      page(title) +
      (cover ? '<img alt="Bìa truyện" src="cover.webp"/>' : "") +
      "<h1>" +
      xml(title) +
      '</h1><nav epub:type="toc"><h2>Mục lục</h2><ol>'
    );
    yield* contents(true);
    yield "</ol></nav></body></html>";
  }
  await add("nav.xhtml", navigation());
  for (const [i, c] of chapters.entries()) {
    const parts = body(c.text, true);
    await add(
      "c" + (i + 1) + ".xhtml",
      (function* () {
        yield (
          page(c.title) +
          "<h1>" +
          xml(c.title) +
          '</h1><div class="story-text" data-novelkioku="chapter">'
        );
        yield* parts;
        yield "</div></body></html>";
      })(),
    );
  }
  await zip.close();
  signal.throwIfAborted();
}
