export const editorSizeCookie = "nk-editor-size";
export const sizeCookie = "nk-reader-size";
export const defaultSize = "21";
export const sizes = Array.from({ length: 27 }, (_, i) => String(i + 14));

export function validSize(value: string | undefined | null) {
  return value && sizes.includes(value) ? value : undefined;
}
