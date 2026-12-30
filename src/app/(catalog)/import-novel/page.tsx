import { cookies } from "next/headers";
import { editorSizeCookie } from "../reader-size";
import { Author } from "../author";
export default async function ImportNovel() {
  return <Author initialSize={(await cookies()).get(editorSizeCookie)?.value} />;
}

export const metadata = { title: "NovelKioku" };
