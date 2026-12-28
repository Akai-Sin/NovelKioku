import test from "node:test";
import sharp from "sharp";
import assert from "node:assert/strict";
import {
  ZipReader,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  TextWriter,
} from "@zip.js/zip.js/index-native.js";
import {
  writeBook,
  readTextExport,
  type ExportOptions,
} from "../src/app/(catalog)/export-file.ts";
import type { Story } from "../src/lib/story.ts";

const book: Story = {
  title: "Mùa hạ & gió",
  summary: "Trên đồi <xanh>.",
  visible: false,
  discovery: { writer: "Hà", genres: ["Tản văn"], status: "Hoàn thành" },
  volumes: [{ id: "private-key", title: "Buổi sáng" }],
  chapters: [
    {
      title: "Một & hai",
      text: "  Gió.\n\nChương 7\nMưa.  ",
      id: 77,
      volume: "private-key",
    },
    { title: "Cuối", text: "Nắng 🌤", id: 99 },
  ],
};
const options: ExportOptions = {
  format: "txt",
  metadata: true,
  contents: true,
};
async function generate(opts: ExportOptions, story = book) {
  const chunks: Uint8Array[] = [];
  await writeBook(
    story,
    opts,
    async (chunk) => {
      chunks.push(chunk);
    },
    new AbortController().signal,
  );
  return Buffer.concat(chunks);
}
test("Plain text preserves title, chapter-like prose and exact body spacing", async () => {
  const raw = (await generate(options)).toString("utf8");
  assert.ok(
    raw.includes("Buổi sáng") &&
      raw.includes("Mục lục") &&
      raw.includes("Tác giả: Hà"),
  );
  assert.ok(!raw.includes("private-key"));
  assert.deepEqual(readTextExport(raw), {
    title: book.title,
    chapters: book.chapters.map(({ title, text }) => ({ title, text })),
  });
  assert.equal(readTextExport("Chương 1\nMưa"), undefined);
  assert.throws(() => readTextExport(raw + "\f"));
});
test("EPUB uses an uncompressed first mimetype, ordered spine, escaped text and no private identifiers", async () => {
  const file = await generate({ ...options, format: "epub" });
  assert.equal(file.readUInt16LE(8), 0);
  assert.equal(file.readUInt16LE(28), 0);
  assert.equal(
    file.subarray(30, 58).toString(),
    "mimetypeapplication/epub+zip",
  );
  const zip = new ZipReader(new Uint8ArrayReader(file), {
    useWebWorkers: false,
    checkSignature: true,
  });
  const files = new Map<string, string>();
  for (const e of await zip.getEntries())
    if (!e.directory) files.set(e.filename, await e.getData(new TextWriter()));
  await zip.close();
  const pkg = files.get("book.opf") ?? "";
  assert.match(pkg, /dc:creator>Hà</);
  assert.match(pkg, /Trên đồi &lt;xanh&gt;/);
  assert.match(pkg, /idref="c1"[\s\S]*idref="c2"/);
  assert.match(
    files.get("nav.xhtml") ?? "",
    /Buổi sáng[\s\S]*Một &amp; hai[\s\S]*Cuối/,
  );
  assert.ok(![...files.values()].join("").includes("private-key"));
});
test("Bound chunks, honor cancellation and reject invalid content", async () => {
  let calls = 0;
  const controller = new AbortController();
  await assert.rejects(
    writeBook(
      { ...book, chapters: [{ title: "Mưa", text: "🌦".repeat(500000) }] },
      options,
      async (chunk) => {
        assert.ok(chunk.byteLength <= 65536);
        if (++calls === 4) controller.abort();
      },
      controller.signal,
    ),
  );
  assert.equal(calls, 4);
  for (const chapters of [
    [],
    [{ title: "Mưa", text: "\0" }],
    [{ title: "Gió", text: "\u3042" }],
  ])
    await assert.rejects(generate(options, { ...book, chapters }));
});
test("Large selections preserve order and omit optional fields", async () => {
  const chapters = Array.from({ length: 10000 }, (_, i) => ({
    title: "Mưa " + i,
    text: "Nắng " + i,
  }));
  const raw = (
    await generate(
      { ...options, metadata: false, contents: false },
      { ...book, chapters },
    )
  ).toString();
  assert.ok(!raw.includes("Tác giả:") && !raw.includes("Mục lục"));
  assert.deepEqual(readTextExport(raw)?.chapters, chapters);
});

test("The optional WebP cover is an embedded EPUB resource", async () => {
  const bytes = await sharp({
    create: { width: 4, height: 6, channels: 3, background: "#555599" },
  })
    .webp()
    .toBuffer();
  const file = await generate({
    ...options,
    format: "epub",
    cover: "data:image/webp;base64," + bytes.toString("base64"),
  });
  const zip = new ZipReader(new Uint8ArrayReader(file), {
    useWebWorkers: false,
    checkSignature: true,
  });
  try {
    const entries = await zip.getEntries();
    const cover = entries.find((e) => e.filename === "cover.webp");
    const opf = entries.find((e) => e.filename === "book.opf");
    assert.ok(cover && !cover.directory && opf && !opf.directory);
    assert.deepEqual(
      Buffer.from(await cover.getData(new Uint8ArrayWriter())),
      bytes,
    );
    assert.match(
      await opf.getData(new TextWriter()),
      /properties="cover-image"/,
    );
  } finally {
    await zip.close();
  }
});
