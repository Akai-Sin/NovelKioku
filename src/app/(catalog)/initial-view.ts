import "server-only";
import { storyId } from "../../lib/story.ts";
import type { publication } from "../../infrastructure/publication.ts";

export async function initialView(
  service: NonNullable<ReturnType<typeof publication>>,
  handle: string,
  path: string,
) {
  // Limit private reads to views that actually render account controls.
  if (path === "/account" || path === "/setting") {
    const [member, profile] = await Promise.all([
      service.shelf(handle),
      service.profile(handle),
    ]);
    return member ? { ...member, profile } : undefined;
  }
  if (path === "/library" || path === "/import-novel/draft")
    return service.library(handle);
  const detail = /^\/novel\/([1-9]\d*)$/.exec(path);
  if (detail && storyId(Number(detail[1]))) {
    const data = await service.library(handle);
    if (data)
      return {
        ...data,
        owned: data.owned.filter((row) => row.id === Number(detail[1])),
      };
    return;
  }
  const editor = /^\/novel\/([1-9]\d*)\/studio$/.exec(path);
  const id = Number(editor?.[1]);
  if (storyId(id)) {
    const [member, edition] = await Promise.all([
      service.shelf(handle),
      service.read(id, handle),
    ]);
    if (member && edition?.id === id) return { ...member, edition };
    return member;
  }
  if (detail || path === "/login" || path === "/import-novel")
    return service.shelf(handle);
  return undefined;
}
