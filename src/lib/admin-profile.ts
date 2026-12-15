import { record } from "./story.ts";
export type Profile = {
  displayName: string;
  avatar: string | null;
  twoFactor: boolean;
};
export function validLabel(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() === value &&
    Array.from(value).length >= 1 &&
    Array.from(value).length <= 32 &&
    /^[\p{L}\p{M}\p{N} ._'-]+$/u.test(value)
  );
}
export function validAvatar(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" &&
      value.length <= 80000 &&
      /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(value))
  );
}
export function parseProfile(value: unknown): Profile {
  if (
    !record(value) ||
    !validLabel(value.displayName) ||
    !validAvatar(value.avatar) ||
    typeof value.twoFactor !== "boolean"
  )
    throw new Error("INVALID_PROFILE");
  return {
    displayName: value.displayName,
    avatar: value.avatar,
    twoFactor: value.twoFactor,
  };
}
