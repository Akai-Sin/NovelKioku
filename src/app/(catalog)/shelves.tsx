import { books, type Book } from "./books";
import { Destination } from "./destination";
import { notFound } from "next/navigation";

export function lookup(id: string) {
  return books.find((book) => book.id === id) ?? notFound();
}
export function Cover({ book }: { book: Book }) {
  return (
    <span aria-hidden="true" className={"cover c" + book.art}>
      {book.art > 1 && (
        <>
          <i />
          <i />
        </>
      )}
    </span>
  );
}
export function Shelves() {
  return (
    <div className="shelves">
      {books.map((book) => (
        <Destination key={book.id} href={"/novel/" + book.id}>
          <Cover book={book} />
          <strong>{book.title}</strong>
          <small>{book.chapters.length} chương</small>
        </Destination>
      ))}
    </div>
  );
}
