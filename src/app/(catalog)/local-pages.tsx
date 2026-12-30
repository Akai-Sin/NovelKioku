"use client";
import { PersonalActions, PersonalPage } from "./personal";
import { ChapterIndex, ContentsButton } from "./chapter-list";
import { Synopsis } from "./synopsis";
import { StoryInfo } from "./classification";
import { usePathname, notFound } from "next/navigation";
import { localRoute } from "./local-route";
import type { Book } from "./books";
import { ShelfControl } from "./account";
import { ReadingNow } from "./reading-now";
import { MemberBooks, RelatedStories } from "./member-books";
import { Cover, Shelves, lookup } from "./shelves";
import { Destination } from "./destination";
import { ReadingLinks, ReadingProgress } from "./resume";
import { chapterKey } from "./reading-position";
import { Reader } from "./novel/[id]/chapter/[number]/reader";
import AccountPages from "./account-pages";
import { PageMeta } from "./page-meta";

export default function LocalPages() {
  const path = usePathname();
  const route = localRoute(path);
  if (!route) notFound();
  if ("book" in route) {
    if (route.chapter)
      return (
        <SampleChapter key={path} book={route.book} number={route.chapter} />
      );
    return <SampleNovel key={path} book={route.book} />;
  }
  if (route.path === "/") return <Home />;
  if (route.path === "/catalog") return <Catalog />;
  const privateView =
    route.path === "/favorite" || route.path === "/collection" ? (
      <PersonalPage
        key={path}
        collection={"name" in route ? route.name : ""}
        favorites={route.path === "/favorite"}
      />
    ) : route.path === "/history" ? (
      <ReadingNow history />
    ) : (
      <AccountPages />
    );
  return (
    <>
      <title>NovelKioku</title>
      {privateView}
    </>
  );
}

function Home() {
  return (
    <>
      <PageMeta
        path="/"
        title="NovelKioku"
        description="Khám phá truyện tiếng Việt, tìm truyện theo thể loại và đọc tiếp từ chương đã lưu trên NovelKioku."
      />
      <section className="hero">
        <h1>NovelKioku</h1>
        <p>Novel for memories.</p>
      </section>
      <ReadingNow />
      <MemberBooks home />
      <div className="line">
        <h2>Truyện mẫu</h2>
        <Destination href="/library">Xem thư viện →</Destination>
      </div>
      <Shelves />
      <div className="line">
        <h2>Chương mới cập nhật</h2>
      </div>
      {["1002", "1001", "1004"].map(lookup).map((book) => (
        <Destination
          key={book.id}
          className="row"
          href={"/novel/" + book.id + "/chapter/2"}
        >
          <b>{book.title}</b>
          <small>Chương 2 · {book.chapters[1][0]}</small>
          <span aria-hidden="true">→</span>
        </Destination>
      ))}
    </>
  );
}

function Catalog() {
  return (
    <>
      <PageMeta
        path="/catalog"
        title="Truyện đã đăng"
        description="Xem danh sách truyện tiếng Việt được đăng công khai trên NovelKioku."
      />
      <Destination href="/" className="back">
        ← Trang chủ
      </Destination>
      <div className="line">
        <h1>Truyện đã đăng</h1>
      </div>
      <MemberBooks />
    </>
  );
}

function SampleNovel({ book }: { book: Book }) {
  const root = "/novel/" + book.id;
  const contents = { root, titles: book.chapters.map(([title]) => title) };
  return (
    <ReadingProgress
      root={root}
      keys={book.chapters.map(([title, ...parts]) =>
        chapterKey(title, parts.join("\n")),
      )}
    >
      <PageMeta
        path={`/novel/${Number(book.id)}`}
        title={book.title}
        description={book.summary}
      />
      <Destination className="back" href="/library">
        ← Thư viện
      </Destination>
      <div className="detail">
        <Cover book={book} />
        <div>
          <div className="detail-copy">
            <small>TRUYỆN MẪU · {book.chapters.length} CHƯƠNG</small>
            <h1>{book.title}</h1>
            <StoryInfo value={book.discovery} />
          </div>
          <div className="tools">
            <ReadingLinks root={root} />
            <ShelfControl book={Number(book.id)} />
            <PersonalActions book={Number(book.id)} />
            <ContentsButton key={root} {...contents} />
          </div>
        </div>
      </div>
      <Synopsis key={book.id} text={book.summary} />
      <ChapterIndex key={root} {...contents} />
      <RelatedStories id={Number(book.id)} genres={book.discovery.genres} />
    </ReadingProgress>
  );
}

function SampleChapter({ book, number }: { book: Book; number: string }) {
  const id = book.id;
  const [title, ...paragraphs] = book.chapters[number === "1" ? 0 : 1];
  return (
    <article>
      <PageMeta
        path={`/novel/${Number(id)}/chapter/${Number(number)}`}
        title={`${title} · ${book.title}`}
        description={`Đọc chương ${number} của truyện ${book.title} trên NovelKioku.`}
      />
      <Destination className="back" href={"/novel/" + id}>
        ← {book.title}
      </Destination>
      <Reader
        titles={book.chapters.map(([name]) => name)}
        fingerprint={chapterKey(title, paragraphs.join("\n"))}
        paragraphs={paragraphs}
        root={"/novel/" + id + "/chapter/"}
        position={Number(number)}
      />
    </article>
  );
}
