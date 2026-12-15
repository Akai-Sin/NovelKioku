"use client";
import { useSearchParams } from "next/navigation";
import { Destination } from "../../../../destination";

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
  const large = params.get("size") === "large";
  const relaxed = params.get("spacing") === "wide";
  function toggle(key: string, value: string) {
    const url = new URL(window.location.href);
    if (url.searchParams.get(key) === value) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  }
  const preferences = new URLSearchParams();
  if (large) preferences.set("size", "large");
  if (relaxed) preferences.set("spacing", "wide");
  return (
    <>
      <div className="tools">
        <button
          className="control"
          aria-pressed={large}
          onClick={() => toggle("size", "large")}
        >
          Chữ lớn
        </button>
        <button
          className="control"
          aria-pressed={relaxed}
          onClick={() => toggle("spacing", "wide")}
        >
          Giãn dòng
        </button>
      </div>
      <div className={(large ? "large " : "") + (relaxed ? "relaxed" : "")}>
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
            <Destination
              key={next}
              className="btn"
              href={
                root +
                next +
                (preferences.size ? "?" + preferences.toString() : "")
              }
            >
              {step === 1 ? "Chương sau" : "Chương trước"}
            </Destination>
          );
        })}
      </div>
    </>
  );
}
