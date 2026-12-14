import { memberId, Published } from "../../published";
import { ShelfControl } from "../../account";
import { Cover, lookup } from "../../shelves";
import { Destination } from "../../destination";
export default async function Novel({ params }: PageProps<"/novel/[id]">) {
  const raw = (await params).id;
  const id = memberId(raw);
  if (id) return <Published id={id} />;
  const book = lookup(raw);
  const root = "/novel/" + book.id;
  return (
    <>
      <Destination className="back" href="/library">
        ← Thư viện
      </Destination>
      <div className="detail">
        <Cover book={book} />
        <div>
          <small>TRUYỆN MẪU · {book.chapters.length} CHƯƠNG</small>
          <h1>{book.title}</h1>
          <p>{book.summary}</p>
          <div className="tools">
            <Destination className="btn" href={root + "/chapter/1"}>
              Đọc từ đầu
            </Destination>
            <ShelfControl book={Number(book.id)} />
            <Destination className="back" href={root + "/studio"}>
              Studio mẫu
            </Destination>
          </div>
        </div>
      </div>
      <div className="line">
        <h2>Danh sách chương</h2>
      </div>
      {book.chapters.map(([title], i) => (
        <Destination
          key={title}
          className="row"
          href={root + "/chapter/" + (i + 1)}
        >
          <small>Chương {i + 1}</small>
          <b>{title}</b>
          <span aria-hidden="true">→</span>
        </Destination>
      ))}
    </>
  );
}
