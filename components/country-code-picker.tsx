"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COUNTRY_CODES,
  countryByIso,
  countryName,
  flagEmoji,
  searchCountries,
} from "@/lib/country-codes";

// Calling-code picker for the booking form: a button showing the flag and
// "+44", which opens a searchable list (name, ISO code or digits).
export function CountryCodePicker({
  value,
  onChange,
}: {
  value: string; // ISO code, "" when none picked
  onChange: (iso: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const sorted = useMemo(
    () => [...COUNTRY_CODES].sort((a, b) => countryName(a.iso).localeCompare(countryName(b.iso))),
    [],
  );
  const results = useMemo(() => searchCountries(query, sorted), [query, sorted]);
  const selected = countryByIso(value);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    function onDown(e: MouseEvent) {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(iso: string) {
    onChange(iso);
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[active]) pick(results[active].iso);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={selected ? `Country code: ${countryName(selected.iso)} +${selected.code}` : "Choose country code"}
        onClick={() => setOpen((o) => !o)}
        className="flex h-full items-center gap-1.5 rounded-lg border border-gray-300 px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
      >
        {selected ? (
          <>
            <span aria-hidden="true">{flagEmoji(selected.iso)}</span>+{selected.code}
          </>
        ) : (
          <span className="text-gray-400">Code</span>
        )}
        <svg className="h-4 w-4 text-gray-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.4a.75.75 0 01-1.08 0l-4.25-4.4a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-gray-200 bg-white shadow-lg">
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
            placeholder="Search country or code"
            aria-label="Search country or code"
            className="block w-full rounded-t-lg border-0 border-b border-gray-200 p-3 text-sm focus:outline-none focus:ring-0"
          />
          <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {results.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No match</li>}
            {results.map((c, i) => (
              <li
                key={c.iso}
                role="option"
                aria-selected={c.iso === value}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(c.iso);
                }}
                className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm ${i === active ? "bg-indigo-50" : ""}`}
              >
                <span aria-hidden="true">{flagEmoji(c.iso)}</span>
                <span className="flex-1 truncate text-gray-900">{countryName(c.iso)}</span>
                <span className="text-gray-500">+{c.code}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
