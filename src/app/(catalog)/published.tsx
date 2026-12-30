import { PersonalActions } from "./personal";
import { PageMeta } from "./page-meta";
import { ChapterIndex, ContentsButton } from "./chapter-list";
import { Synopsis } from "./synopsis";
import { StoryInfo } from "./classification";
import { notFound, redirect } from "next/navigation";
import { publication } from "@/infrastructure/publication";
import { storyId } from "@/lib/story";
import { Cover } from "./shelves";
import { Destination } from "./destination";
import { ShelfControl } from "./account";
import { Mine, RelatedStories } from "./member-books";
import { ReadingLinks, ReadingProgress } from "./resume";
import { groups, keyOf, resolveChapter } from "@/lib/volumes";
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
        <PageMeta
          path={`/novel/${id}/chapter/${n}`}
          title={`${chapter.title} · ${book.title}`}
          description={`Đọc chương ${n} của truyện ${book.title} trên NovelKioku.`}
        />
        <Destination className="back" href={root}>
          ← {book.title}
        </Destination>
        <Reader
          key={n}
          edition={book.version}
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
  const contents = {
    edition: book.version,
    root,
    titles: book.chapters.map((c) => c.title),
    sections,
  };
  return (
    <ReadingProgress root={root} keys={keys}>
      <PageMeta
        path={`/novel/${id}`}
        title={book.title}
        description={book.summary || `Đọc ${book.title} trên NovelKioku.`}
      />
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
            <ContentsButton key={root} {...contents} />
            <Mine book={id} />
          </div>
        </div>
      </div>
      <Synopsis key={book.id} text={book.summary} />
      <ChapterIndex key={root} {...contents} />
      <RelatedStories id={id} genres={book.discovery?.genres ?? []} />
    </ReadingProgress>
  );
}
