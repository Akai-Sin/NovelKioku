import type { ReactNode } from "react";

type Tone = "neutral" | "success" | "warning" | "danger";

export function Panel({ id, title, children }: {
  id: string; title: string; children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="nk-panel nk-section">
      <h2 tabIndex={-1} id={id} className="nk-heading">{title}</h2>
      {children}
    </section>
  );
}

export function Badge({ tone = "neutral", children }: {
  tone?: Tone; children: ReactNode;
}) {
  return <span className={`nk-badge nk-badge-${tone}`}>{children}</span>;
}

export function UiLink({ href, children }: { href: string; children: ReactNode }) {
  // Callers supply reviewed internal anchors or fixed trusted destinations.
  return <a href={href} className="nk-link nk-touch-link nk-small">{children}</a>;
}

export function Button({ id, children, onClick, disabled = false, variant = "primary" }: {
  id?: string; children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary";
}) {
  return <button id={id} type="button" className={`nk-button nk-button-${variant}`} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function TextField({ id, label, description, value, onChange }: {
  id: string; label: string; description: string; value: string; onChange: (value: string) => void;
}) {
  return (
    <div className="nk-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" className="nk-input" value={value}
        aria-describedby={id + "-description"} autoComplete="off" maxLength={120}
        onChange={event => onChange(event.currentTarget.value)} />
      <p id={id + "-description"} className="nk-muted nk-small">{description}</p>
    </div>
  );
}
