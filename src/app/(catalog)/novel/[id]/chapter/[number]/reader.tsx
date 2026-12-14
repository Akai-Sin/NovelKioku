"use client";
import { useState } from "react";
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
  const [large, setLarge] = useState(params.get("size") === "large");
  const [relaxed, setRelaxed] = useState(params.get("spacing") === "wide");
  const preferences = new URLSearchParams();
  if (large) preferences.set("size", "large");
  if (relaxed) preferences.set("spacing", "wide");
  return (
    <>
      <div className="tools">
        <button
          className="control"
          aria-pressed={large}
          onClick={() => setLarge(!large)}
        >
          Chữ lớn
        </button>
        <button
          className="control"
          aria-pressed={relaxed}
          onClick={() => setRelaxed(!relaxed)}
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
