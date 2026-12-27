"use client";

import { useState } from "react";

export function Synopsis({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const full = text.trim().replaceAll("\r\n", "\n");
  if (!full) return null;
  // Use the same excerpt on the server and client without measuring after paint.
  const preview = Array.from(full.split("\n", 4).join("\n"))
    .slice(0, 280)
    .join("");
  const longer = preview.length < full.length;
  const excerpt = /\s/.test(full[preview.length] ?? "")
    ? preview
    : preview.replace(/\s+\S+$/, "") || preview;
  return (
    <section className="synopsis" aria-labelledby="synopsis-heading">
      <h2 id="synopsis-heading">Tóm tắt</h2>
      <p id="synopsis-text">
        {longer && !expanded ? excerpt.trimEnd() + "…" : full}
      </p>
      {longer && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="synopsis-text"
          onClick={(event) => {
            const button = event.currentTarget;
            setExpanded(!expanded);
            if (expanded)
              requestAnimationFrame(() =>
                button.scrollIntoView({ block: "nearest" }),
              );
          }}
        >
          {expanded ? "Thu gọn" : "Xem thêm"}
        </button>
      )}
    </section>
  );
}
