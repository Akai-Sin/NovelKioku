import { books } from "./books";
import { notFound } from "next/navigation";
import { Destination } from "./destination";

export function lookup(id: string) {
  return books.find((book) => book.id === id) ?? notFound();
}
export function Cover({ book }: { book: { art: number } }) {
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
export function Shelves({ ids }: { ids?: number[] }) {
  return (
    <div className="shelves">
      {books
        .filter((book) => !ids || ids.includes(Number(book.id)))
        .map((book) => (
          <Destination key={book.id} href={"/novel/" + book.id}>
            <Cover book={book} />
            <strong>{book.title}</strong>
            <small>{book.chapters.length} chương</small>
          </Destination>
        ))}
    </div>
  );
}
