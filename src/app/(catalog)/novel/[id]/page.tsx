import { memberId, Published } from "../../published";
import LocalPages from "../../local-pages";
import { lookup } from "../../shelves";
export default async function Novel({ params }: PageProps<"/novel/[id]">) {
  const raw = (await params).id;
  const id = memberId(raw);
  if (id) return <Published id={id} />;
  lookup(raw);
  return <LocalPages />;
}
