import "server-only";
import sharp from "sharp";
import { maxCoverBytes } from "../../lib/story.ts";
import { digest } from "./envelope.ts";

export async function prepareCover(input: unknown) {
  if (input === undefined) return { coverIntent: "keep" };
  if (input === null) return { coverIntent: "remove" };
  if (typeof input !== "string" || input.length > 266700) return;
  const source =
    /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(input);
  if (!source?.[2]) return;
  const bytes = Buffer.from(source[2], "base64");
  if (bytes.length > maxCoverBytes || bytes.toString("base64") !== source[2])
    return;
  try {
    const image = sharp(bytes, {
      limitInputPixels: 24_000_000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (meta.format !== source[1] || (meta.pages ?? 1) !== 1) return;
    async function render(width: number, max: number) {
      for (const [scale, quality] of [
        [1, 84],
        [1, 64],
        [0.75, 52],
        [0.5, 35],
      ] as const) {
        const result = await image
          .clone()
          .rotate()
          .resize(width * scale, (width * scale * 4) / 3, { fit: "cover" })
          .flatten({ background: "#19253c" })
          .webp({ quality })
          .toBuffer();
        const uri = "data:image/webp;base64," + result.toString("base64");
        if (uri.length <= max) return uri;
      }
      throw new Error("COVER_SIZE");
    }
    const cover = await render(360, 64000);
    const thumbnail = await render(144, 9600);
    return { coverIntent: digest(bytes), cover, thumbnail };
  } catch {
    return;
  }
}
