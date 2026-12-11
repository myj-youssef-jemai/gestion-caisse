"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { controlClass } from "@/components/ui/field";
import { cn, normalizeKey } from "@/lib/utils";

export type ComboOption = { value: string; label: string; color?: string; hint?: string };

const LIST_MAX = 256;
const LIST_MIN = 120;

/**
 * Où ouvrir la liste : vers le bas si la place suffit, sinon du côté le plus dégagé, avec une hauteur qui tient
 * dans la zone visible (l'écran, ou le contenu d'une fenêtre qui défile et couperait la liste).
 */
function placeList(input: HTMLElement) {
  const r = input.getBoundingClientRect();
  let top = 0;
  let bottom = window.visualViewport?.height ?? window.innerHeight;
  for (let p = input.parentElement; p; p = p.parentElement) {
    if (getComputedStyle(p).overflowY !== "visible") {
      const box = p.getBoundingClientRect();
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
      break;
    }
  }
  const below = bottom - r.bottom - 8;
  const above = r.top - top - 8;
  const up = below < 160 && above > below;
  return { up, maxHeight: Math.max(LIST_MIN, Math.min(LIST_MAX, up ? above : below)) };
}

/** Liste déroulante avec saisie pour filtrer (autocomplete), navigable au clavier. */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = "Rechercher…",
  emptyText = "Aucun résultat",
  allowClear,
  clearLabel = "Toutes",
  className,
  id,
  invalid,
}: {
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  clearLabel?: string;
  className?: string;
  id?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({ up: false, maxHeight: LIST_MAX });
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pointerRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = normalizeKey(query);
    return q ? options.filter((o) => normalizeKey(o.label).includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const openList = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    if (inputRef.current) setPlace(placeList(inputRef.current));
    setOpen(true);
  };

  const choose = (o: ComboOption) => {
    onChange(o.value);
    setOpen(false);
    setQuery("");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      e.preventDefault();
      openList();
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) choose(filtered[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div className="relative">
        {selected?.color && !open && (
          <span
            className="pointer-events-none absolute top-1/2 left-3 h-2.5 w-2.5 -translate-y-1/2 rounded-full"
            style={{ background: selected.color }}
          />
        )}
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid || undefined}
          autoComplete="off"
          value={open ? query : (selected?.label ?? "")}
          placeholder={open ? placeholder : allowClear ? clearLabel : placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            if (!open) {
              if (inputRef.current) setPlace(placeList(inputRef.current));
              setOpen(true);
            }
          }}
          // Clic : ouvre, et referme si la liste est déjà ouverte. Au clavier (Tab), le focus ouvre la liste.
          onMouseDown={() => {
            pointerRef.current = true;
            if (open) setOpen(false);
            else openList();
          }}
          onClick={() => (pointerRef.current = false)}
          onFocus={() => {
            if (!pointerRef.current && !open) openList();
          }}
          onKeyDown={onKeyDown}
          // Place réservée aux icônes de droite : flèche, plus la croix d'effacement quand une valeur est choisie.
          className={cn(
            controlClass,
            allowClear && value ? "pr-14" : "pr-8",
            selected?.color && !open && "pl-8",
            invalid && "border-negative",
          )}
        />
        <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-0.5 text-ink-3">
          {allowClear && value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Effacer"
              onClick={(e) => {
                e.preventDefault();
                onChange("");
                setOpen(false);
              }}
              className="pointer-events-auto rounded p-0.5 hover:text-ink"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown size={15} className="pointer-events-none" />
        </div>
      </div>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          style={{ maxHeight: place.maxHeight }}
          className={cn(
            "absolute z-40 w-full min-w-48 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-pop",
            place.up ? "bottom-full mb-1" : "mt-1",
          )}
        >
          {filtered.length === 0 && <li className="px-3 py-2 text-sm text-ink-3">{emptyText}</li>}
          {filtered.map((o, i) => (
            <li
              key={o.value}
              data-index={i}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                // Dans un <label>, le clic serait relayé au champ et rouvrirait la liste.
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-surface-2 text-ink" : "text-ink-2",
              )}
            >
              {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.color }} />}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint && <span className="text-xs text-ink-3">{o.hint}</span>}
              {o.value === value && <Check size={14} className="text-ink-2" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
