"use client";
import { useState } from "react";
import { ChapterList } from "../../../../chapter-list";
import { useSearchParams } from "next/navigation";
import { Destination } from "../../../../destination";

import { useReadingPosition } from "../../../../resume";
import { useReaderPreference } from "../../../../reader-preference";
import { defaultSize, sizes, validSize } from "../../../../reader-size";

export function Reader({
  edition,
  fingerprint,
  paragraphs,
  root,
  position,
  titles,
  sections = [],
}: {
  edition?: string;
  fingerprint: number;
  paragraphs: string[];
  root: string;
  position: number;
  titles: string[];
  sections?: import("@/lib/volumes").Group[];
}) {
  const [open, setOpen] = useState(false);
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
  const previous = position > 1 && (
    <Destination className="btn previous" href={root + (position - 1) + suffix}>
      Chương trước
    </Destination>
  );
  const next = position < titles.length && (
    <Destination className="btn next" href={root + (position + 1) + suffix}>
      Chương sau
    </Destination>
  );
  return (
    <>
      <div className="chapter-heading">
        <div
          className="tools chapter-navigation chapter-top"
          role="group"
          aria-label="Điều hướng đầu chương"
        >
          {previous}
          <small>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              Chương {position}
            </button>
          </small>
          {next}
        </div>
        <h1>{titles[position - 1]}</h1>
      </div>
      {open && (
        <ChapterList
          edition={edition}
          sections={sections}
          titles={titles}
          position={position}
          root={root}
          suffix={suffix}
          dismiss={() => setOpen(false)}
        />
      )}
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
      <div
        className="tools chapter-navigation chapter-bottom"
        role="group"
        aria-label="Điều hướng cuối chương"
      >
        {previous}
        <button
          type="button"
          className="control"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          Danh sách chương
        </button>
        {next}
      </div>
    </>
  );
}
