import { projectIcon } from "@/lib/project";

// Render with the page so native history navigation also replaces the head.
type PublicPath =
  | "/"
  | "/catalog"
  | "/privacy"
  | `/novel/${number}`
  | `/novel/${number}/chapter/${number}`;

export function PageMeta({
  path,
  title,
  description,
}: {
  path: PublicPath;
  title: string;
  description: string;
}) {
  const url = "https://novelkioku.com" + path;
  const label = title === "NovelKioku" ? title : title + " · NovelKioku";
  const short = Array.from(
    description.slice(0, 480).replace(/\s+/gu, " ").trim(),
  )
    .slice(0, 160)
    .join("");
  return (
    <>
      <title>{label}</title>
      <meta name="description" content={short} />
      <link rel="canonical" href={url} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta property="og:locale" content="vi_VN" />
      <meta property="og:site_name" content="NovelKioku" />
      <meta property="og:title" content={label} />
      <meta property="og:description" content={short} />
      <meta
        property="og:image"
        content={"https://novelkioku.com" + projectIcon.url}
      />
    </>
  );
}
