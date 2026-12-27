import { PersonalActions } from "./personal";
import { Synopsis } from "./synopsis";
import { StoryInfo } from "./classification";
import { notFound, redirect } from "next/navigation";
import { publication } from "@/infrastructure/publication";
import { storyId } from "@/lib/story";
import { Cover } from "./shelves";
import { Destination } from "./destination";
import { ShelfControl } from "./account";
import { Mine, RelatedStories } from "./member-books";
import { ReadingLinks, ReadingProgress, ChapterNumber } from "./resume";
import { groups, keyOf, resolveChapter } from "@/lib/volumes";
import { VolumeSection } from "./chapter-list";
import { Reader } from "./novel/[id]/chapter/[number]/reader";

export function memberId(input: string) {
  const id = Number(input);
  return storyId(id) && String(id) === input ? id : undefined;
}
export async function Published({
  id,
  number,
  cid,
}: {
  id: number;
  number?: string;
  cid?: string | string[] | undefined;
}) {
  const book = await publication()?.read(id);
  if (!book) notFound();
  const root = "/novel/" + id;
  const sections = book.volumes?.length
    ? groups(book.chapters, book.volumes).filter((g) => g.count)
    : [];
  if (number !== undefined) {
    if (!/^[1-9]\d*$/.test(number)) notFound();
    const n = resolveChapter(
      book.chapters,
      Number(number),
      cid === undefined ? undefined : Number(cid),
    );
    if (cid !== undefined) {
      if (!n || String(Number(cid)) !== cid) redirect(root);
      if (String(n) !== number)
        redirect(root + "/chapter/" + n + "?cid=" + cid);
    }
    const chapter = book.chapters[n - 1];
    if (!chapter || !Number.isInteger(n) || String(n) !== number) notFound();
    return (
      <article>
        <Destination className="back" href={root}>
          ← {book.title}
        </Destination>
        <Reader
          key={n}
          sections={sections}
          titles={book.chapters.map((chapter) => chapter.title)}
          fingerprint={keyOf(chapter)}
          paragraphs={[chapter.text]}
          root={root + "/chapter/"}
          position={n}
        />
      </article>
    );
  }
  const keys = book.chapters.map(keyOf);
  const rows = book.chapters.map((chapter, i) => (
    <Destination className="row" key={i} href={root + "/chapter/" + (i + 1)}>
      <ChapterNumber number={i + 1} />
      <b>{chapter.title}</b>
      <span>→</span>
    </Destination>
  ));
  return (
    <ReadingProgress root={root} keys={keys}>
      <Destination className="back" href="/catalog">
        ← Truyện đã đăng
      </Destination>
      <div className="detail">
        <Cover book={{ art: id % 6, cover: book.cover }} />
        <div>
          <div className="detail-copy">
            <small>TRUYỆN ĐÃ ĐĂNG · {book.chapters.length} CHƯƠNG</small>
            <h1>{book.title}</h1>
            <StoryInfo value={book.discovery} />
          </div>
          <div className="tools">
            <ReadingLinks root={root} keys={keys} />
            <ShelfControl book={id} />
            <PersonalActions book={id} />
            <Mine book={id} />
          </div>
        </div>
      </div>
      <Synopsis key={book.id} text={book.summary} />
      <div className="line">
        <h2>Danh sách chương</h2>
      </div>
      {sections.length
        ? sections.map((g) => (
            <VolumeSection key={g.id ?? "loose"} group={g}>
              {rows.slice(g.start, g.start + g.count)}
            </VolumeSection>
          ))
        : rows}
      <RelatedStories id={id} genres={book.discovery?.genres ?? []} />
    </ReadingProgress>
  );
}
