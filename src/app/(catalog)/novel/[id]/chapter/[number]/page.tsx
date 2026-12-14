import { notFound } from "next/navigation";
import { lookup } from "../../../../shelves";
import { Destination } from "../../../../destination";
import { Reader } from "./reader";

export default async function Chapter({
  params,
}: PageProps<"/novel/[id]/chapter/[number]">) {
  const { id, number } = await params;
  const book = lookup(id);
  if (number !== "1" && number !== "2") notFound();
  const [title, ...paragraphs] = book.chapters[number === "1" ? 0 : 1];
  return (
    <article>
      <Destination className="back" href={"/novel/" + id}>
        ← {book.title}
      </Destination>
      <div className="line">
        <h1>{title}</h1>
        <small>
          Chương {number} / {book.chapters.length}
        </small>
      </div>
      <Reader
        paragraphs={paragraphs}
        root={"/novel/" + id + "/chapter/"}
        first={number === "1"}
      />
    </article>
  );
}
