import { StudioPreview } from "../../../../_ui/studio-preview";
import { lookup } from "../../../shelves";
import { Destination } from "../../../destination";
export default async function Studio({
  params,
}: PageProps<"/novel/[id]/studio">) {
  const book = lookup((await params).id);
  const [title, first, second] = book.chapters[0];
  return (
    <>
      <Destination className="back" href={"/novel/" + book.id}>
        ← {book.title}
      </Destination>
      <div className="line">
        <h1>Studio · {title}</h1>
      </div>
      <StudioPreview sample={{ first, second }} />
    </>
  );
}
