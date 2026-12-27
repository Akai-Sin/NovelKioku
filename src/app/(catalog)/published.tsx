import { PersonalActions } from "./personal";
import { StoryInfo } from "./classification";
import { notFound } from "next/navigation";
import { publication } from "@/infrastructure/publication";
import { storyId } from "@/lib/story";
import { Cover } from "./shelves";
import { Destination } from "./destination";
import { ShelfControl } from "./account";
import { Mine, RelatedStories } from "./member-books";
import { ReadingLinks, ReadingProgress, ChapterNumber } from "./resume";
import { chapterKey } from "./reading-position";
import { Reader } from "./novel/[id]/chapter/[number]/reader";

export function memberId(input: string) {
  const id = Number(input);
  return storyId(id) && String(id) === input ? id : undefined;
}
export async function Published({
  id,
  number,
}: {
  id: number;
  number?: string;
}) {
  const book = await publication()?.read(id);
  if (!book) notFound();
  const root = "/novel/" + id;
  if (number !== undefined) {
    const n = Number(number);
    const chapter = book.chapters[n - 1];
    if (!chapter || !Number.isInteger(n) || String(n) !== number) notFound();
    return (
      <article>
        <Destination className="back" href={root}>
          ← {book.title}
        </Destination>
        <Reader
          key={n}
          titles={book.chapters.map((chapter) => chapter.title)}
          fingerprint={chapterKey(chapter.title, chapter.text)}
          paragraphs={[chapter.text]}
          root={root + "/chapter/"}
          position={n}
        />
      </article>
    );
  }
  return (
    <ReadingProgress
      root={root}
      keys={book.chapters.map((chapter) =>
        chapterKey(chapter.title, chapter.text),
      )}
    >
      <Destination className="back" href="/catalog">
        ← Truyện đã đăng
      </Destination>
      <div className="detail">
        <Cover book={{ art: id % 6, cover: book.cover }} />
        <div>
          <small>TRUYỆN ĐÃ ĐĂNG · {book.chapters.length} CHƯƠNG</small>
          <h1>{book.title}</h1>
          <StoryInfo value={book.discovery} />
          <p className="story-text">{book.summary}</p>
          <div className="tools">
            <ReadingLinks root={root} />
            <ShelfControl book={id} />
            <PersonalActions book={id} />
            <Mine book={id} />
          </div>
        </div>
      </div>
      <div className="line">
        <h2>Danh sách chương</h2>
      </div>
      {book.chapters.map((chapter, i) => (
        <Destination
          className="row"
          key={i}
          href={root + "/chapter/" + (i + 1)}
        >
          <ChapterNumber number={i + 1} />
          <b>{chapter.title}</b>
          <span>→</span>
        </Destination>
      ))}
      <RelatedStories id={id} genres={book.discovery?.genres ?? []} />
    </ReadingProgress>
  );
}
