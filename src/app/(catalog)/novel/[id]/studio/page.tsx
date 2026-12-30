import { cookies } from "next/headers";
import { editorSizeCookie } from "../../../reader-size";
import { memberId } from "../../../published";
import { Author } from "../../../author";
import { StudioPreview } from "../../../../_ui/studio-preview";
import { lookup } from "../../../shelves";
import { Destination } from "../../../destination";
export default async function Studio({
  params,
}: PageProps<"/novel/[id]/studio">) {
  const raw = (await params).id;
  const id = memberId(raw);
  if (id) {
    const initialSize = (await cookies()).get(editorSizeCookie)?.value;
    return <Author id={id} initialSize={initialSize} />;
  }
  const book = lookup(raw);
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

export const metadata = { title: "NovelKioku" };
