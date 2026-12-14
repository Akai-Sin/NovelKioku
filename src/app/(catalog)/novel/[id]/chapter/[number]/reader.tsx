"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Destination } from "../../../../destination";

export function Reader({
  paragraphs,
  root,
  first,
}: {
  paragraphs: string[];
  root: string;
  first: boolean;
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
          <p key={i}>{p}</p>
        ))}
      </div>
      <Destination
        className="btn"
        href={
          root +
          (first ? "2" : "1") +
          (preferences.size ? "?" + preferences.toString() : "")
        }
      >
        {first ? "Chương sau" : "Chương trước"}
      </Destination>
    </>
  );
}
