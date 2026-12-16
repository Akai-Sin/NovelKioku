"use client";
import { useSearchParams } from "next/navigation";
import { Destination } from "../../../../destination";

import { useReadingPosition } from "../../../../resume";
import { useReaderPreference } from "../../../../reader-preference";
import { defaultSize, sizes, validSize } from "../../../../reader-size";

export function Reader({
  fingerprint,
  paragraphs,
  root,
  position,
  count,
}: {
  fingerprint: number;
  paragraphs: string[];
  root: string;
  position: number;
  count: number;
}) {
  const body = useReadingPosition(
    root.slice(0, -"/chapter/".length),
    position,
    fingerprint,
  );
  const params = useSearchParams();
  const requested = params.get("size");
  const preference = useReaderPreference();
  const size =
    preference.size ??
    (requested === "large" ? "26" : (validSize(requested) ?? defaultSize));
  const suffix =
    preference.cloud || size === defaultSize ? "" : "?size=" + size;
  function changeSize(value: string) {
    preference.save(value);
    const url = new URL(window.location.href);
    url.searchParams.delete("spacing");
    if (preference.cloud || value === defaultSize)
      url.searchParams.delete("size");
    else url.searchParams.set("size", value);
    window.history.replaceState(null, "", url);
  }
  return (
    <>
      <label className="tools reader-size">
        Cỡ chữ
        <select
          value={size}
          onChange={(event) => changeSize(event.currentTarget.value)}
        >
          {sizes.map((value) => (
            <option key={value} value={value}>
              {value} px
            </option>
          ))}
        </select>
      </label>
      <div
        ref={body}
        data-reading-key={fingerprint}
        className={"reader-size-" + size}
      >
        {paragraphs.map((p, i) => (
          <p className="story-text" key={i}>
            {p}
          </p>
        ))}
      </div>
      <div className="tools">
        {[-1, 1].map((step) => {
          const next = position + step;
          if (next < 1 || next > count) return null;
          return (
            <Destination key={next} className="btn" href={root + next + suffix}>
              {step === 1 ? "Chương sau" : "Chương trước"}
            </Destination>
          );
        })}
      </div>
    </>
  );
}
