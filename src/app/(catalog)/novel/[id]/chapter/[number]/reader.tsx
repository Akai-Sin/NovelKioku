"use client";
import { useSearchParams } from "next/navigation";
import { Destination } from "../../../../destination";

const defaultSize = "21";
const sizes = Array.from({ length: 27 }, (_, i) => String(i + 14));

export function Reader({
  paragraphs,
  root,
  position,
  count,
}: {
  paragraphs: string[];
  root: string;
  position: number;
  count: number;
}) {
  const params = useSearchParams();
  const requested = params.get("size");
  const size =
    requested === "large"
      ? "26"
      : requested && sizes.includes(requested)
        ? requested
        : defaultSize;
  const suffix = size === defaultSize ? "" : "?size=" + size;
  function changeSize(value: string) {
    const url = new URL(window.location.href);
    url.searchParams.delete("spacing");
    if (value === defaultSize) url.searchParams.delete("size");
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
      <div className={"reader-size-" + size}>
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
