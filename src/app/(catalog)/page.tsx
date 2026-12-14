import { MemberBooks } from "./member-books";
import { Shelves, lookup } from "./shelves";
import { Destination } from "./destination";

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>NovelKioku</h1>
        <p>Không gian lưu giữ những câu chuyện.</p>
      </section>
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
