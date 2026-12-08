import { useEffect, useMemo, useRef, useState } from "react";

export default function CommandPalette({ open, items, onSelect, onClose }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.label.toLowerCase().includes(q) || i.id.includes(q)) : items;
  }, [items, query]);

  useEffect(() => {
    if (open) { setQuery(""); setIndex(0); setTimeout(() => inputRef.current?.focus(), 0); }
  }, [open]);

  useEffect(() => { setIndex(0); }, [query]);

  if (!open) return null;

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && results[index]) { e.preventDefault(); onSelect(results[index].id); }
  };

  return (
    <div className="cp-overlay" onMouseDown={onClose}>
      <div className="cp-box" role="dialog" aria-modal="true" aria-label="Jump to a tool" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="cp-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Jump to a tool…"
          aria-label="Search tools"
        />
        <ul className="cp-list" role="listbox">
          {results.map((r, i) => (
            <li key={r.id} role="option" aria-selected={i === index}
                className={`cp-item${i === index ? " active" : ""}`}
                onMouseEnter={() => setIndex(i)} onClick={() => onSelect(r.id)}>
              <span className="ico" aria-hidden="true">{r.icon}</span>
              <span>{r.label}</span>
              <kbd>Alt+{r.n}</kbd>
            </li>
          ))}
          {results.length === 0 && <li className="cp-empty">No tool matches “{query}”.</li>}
        </ul>
      </div>
    </div>
  );
}