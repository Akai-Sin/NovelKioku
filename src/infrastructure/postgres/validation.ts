import type {
  ChapterHead,
  PublishRequest,
} from "../../modules/storage/contracts.ts";
import {
  isRevisionId,
  isRevisionRef,
  validatePublishResult,
} from "../../modules/storage/revision-validation.ts";

function invalid(): never {
  throw new Error("INVALID_STORAGE_METADATA");
}

function record(
  value: unknown,
  fields: string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

export function head(
  value: unknown,
  owner: string,
  chapter: string,
): ChapterHead | null {
  if (value === null) return null;
  if (
    !record(value, ["ownerId", "chapterId", "current"]) ||
    value.ownerId !== owner ||
    value.chapterId !== chapter ||
    !(value.current === null || isRevisionRef(value.current))
  )
    return invalid();
  return { ownerId: owner, chapterId: chapter, current: value.current };
}

export function publication(
  value: unknown,
  key: string,
  request?: PublishRequest,
): PublishRequest {
  if (
    !record(value, ["state", "revision", "expected", "requestId"]) ||
    value.requestId !== key ||
    !isRevisionRef(value.revision) ||
    !(value.expected === null || isRevisionId(value.expected)) ||
    !(
      value.state === "committed" ||
      value.state === "conflict" ||
      (request && value.state === "pending")
    )
  )
    return invalid();
  if (request) return validatePublishResult(value, request, false);
  return {
    requestId: key,
    state: value.state,
    revision: value.revision,
    expected: value.expected,
  };
}
