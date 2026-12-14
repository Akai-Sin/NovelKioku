import { memberId, Published } from "../../../../published";
import { notFound } from "next/navigation";
import LocalPages from "../../../../local-pages";
import { lookup } from "../../../../shelves";
export default async function Chapter({
  params,
}: PageProps<"/novel/[id]/chapter/[number]">) {
  const { id, number } = await params;
  const member = memberId(id);
  if (member) return <Published id={member} number={number} />;
  lookup(id);
  if (number !== "1" && number !== "2") notFound();
  return <LocalPages />;
}
