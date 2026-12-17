"use client";

import * as React from "react";
import { Check, ChevronDown, Search, X } from "@/components/ui/pixel-icons";
import {
  filterStudyOptions,
  formatStudyOptionLabel,
  type StudySelectorOption,
} from "@/lib/study-selector";
import { cn } from "@/lib/utils";

export interface StudySearchSelectorProps {
  id: string;
  name?: string;
  options: readonly StudySelectorOption[];
  value: string;
  onChange: (studyId: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  emptyMessage?: string;
  ariaInvalid?: boolean;
}

export function StudySearchSelector({
  id,
  name,
  options,
  value,
  onChange,
  placeholder = "Search creator videos by title, creator, or year...",
  allowClear = false,
  disabled = false,
  emptyMessage = "No matching creator videos found",
  ariaInvalid = false,
}: StudySearchSelectorProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const listboxId = `${id}-listbox`;

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.id === value) ?? null,
    [options, value]
  );

  const filteredOptions = React.useMemo(
    () => (isOpen ? filterStudyOptions(options, query) : [...options]),
    [isOpen, options, query]
  );

  const displayValue = isOpen
    ? query
    : selectedOption
      ? formatStudyOptionLabel(selectedOption)
      : "";

  const activeOptionId =
    isOpen && activeIndex >= 0 && activeIndex < filteredOptions.length
      ? `${id}-option-${filteredOptions[activeIndex].id}`
      : undefined;

  const closeAndRestore = React.useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }, []);

  const openListbox = React.useCallback(() => {
    if (disabled) return;
    setIsOpen(true);
    setQuery("");
    const selectedIdx = options.findIndex((opt) => opt.id === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : options.length > 0 ? 0 : -1);
  }, [disabled, options, value]);

  const selectOption = React.useCallback(
    (option: StudySelectorOption) => {
      onChange(option.id);
      setIsOpen(false);
      setQuery("");
      setActiveIndex(-1);
    },
    [onChange]
  );

  const handleClear = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (disabled) return;
      onChange("");
      setQuery("");
      setActiveIndex(-1);
      setIsOpen(false);
      inputRef.current?.focus();
    },
    [disabled, onChange]
  );

  React.useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closeAndRestore();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isOpen, closeAndRestore]);

  React.useEffect(() => {
    if (!isOpen || !activeOptionId || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `#${CSS.escape(activeOptionId)}`
    );
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen, activeOptionId]);

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const nextQuery = e.target.value;
    if (!isOpen) {
      setIsOpen(true);
    }
    setQuery(nextQuery);
    const nextFiltered = filterStudyOptions(options, nextQuery);
    setActiveIndex(nextFiltered.length > 0 ? 0 : -1);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        if (!isOpen) {
          openListbox();
          return;
        }
        if (filteredOptions.length === 0) return;
        setActiveIndex((prev) =>
          prev < 0 ? 0 : (prev + 1) % filteredOptions.length
        );
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
          setQuery("");
          setActiveIndex(options.length > 0 ? options.length - 1 : -1);
          return;
        }
        if (filteredOptions.length === 0) return;
        setActiveIndex((prev) =>
          prev <= 0 ? filteredOptions.length - 1 : prev - 1
        );
        break;
      }
      case "Home": {
        if (!isOpen) {
          openListbox();
          return;
        }
        e.preventDefault();
        if (filteredOptions.length > 0) {
          setActiveIndex(0);
        }
        break;
      }
      case "End": {
        if (!isOpen) {
          setIsOpen(true);
          setQuery("");
          setActiveIndex(options.length > 0 ? options.length - 1 : -1);
          return;
        }
        e.preventDefault();
        if (filteredOptions.length > 0) {
          setActiveIndex(filteredOptions.length - 1);
        }
        break;
      }
      case "Enter": {
        if (
          isOpen &&
          activeIndex >= 0 &&
          activeIndex < filteredOptions.length
        ) {
          e.preventDefault();
          selectOption(filteredOptions[activeIndex]);
        }
        break;
      }
      case "Escape": {
        if (isOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
          closeAndRestore();
        }
        break;
      }
      default:
        break;
    }
  }

  const showClearButton = allowClear && Boolean(value) && !disabled;

  return (
    <div ref={containerRef} className="relative w-full">
      {name ? <input type="hidden" name={name} value={value} /> : null}

      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-muted" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-activedescendant={activeOptionId}
          aria-invalid={ariaInvalid || undefined}
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          placeholder={
            isOpen && selectedOption
              ? formatStudyOptionLabel(selectedOption)
              : placeholder
          }
          onFocus={() => {
            if (!isOpen) {
              openListbox();
            }
          }}
          onClick={() => {
            if (!isOpen) {
              openListbox();
            }
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className={cn(
            "flex h-10 w-full rounded-sm border-2 border-border bg-surface py-2 pl-9 font-sans text-sm text-ink shadow-control placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50",
            showClearButton ? "pr-16" : "pr-9",
            ariaInvalid && "border-badge-abstract"
          )}
        />

        <div className="absolute right-2 flex items-center gap-1">
          {showClearButton ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear selected study"
              className="inline-flex h-6 w-6 items-center justify-center rounded-sm text-muted hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-border cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label={isOpen ? "Close study list" : "Open study list"}
            onClick={() => {
              if (isOpen) {
                closeAndRestore();
              } else {
                openListbox();
                inputRef.current?.focus();
              }
            }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-sm text-muted hover:bg-canvas hover:text-ink disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
          >
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-75",
                isOpen && "rotate-180"
              )}
            />
          </button>
        </div>
      </div>

      {isOpen ? (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-sm border-2 border-border bg-surface py-1 shadow-card"
        >
          {filteredOptions.length === 0 ? (
            <li
              role="presentation"
              className="px-3 py-3 font-mono text-xs text-muted"
            >
              {emptyMessage}
            </li>
          ) : (
            filteredOptions.map((option, index) => {
              const isSelected = option.id === value;
              const isActive = index === activeIndex;
              const optionId = `${id}-option-${option.id}`;

              return (
                <li
                  key={option.id}
                  id={optionId}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(option);
                  }}
                  className={cn(
                    "flex cursor-pointer items-start justify-between gap-2 border-l-4 border-l-transparent px-3 py-2 text-left transition-colors",
                    isActive && "border-l-accent bg-canvas",
                    isSelected && "bg-accent/10"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-sans text-sm font-medium leading-snug text-ink whitespace-normal break-words">
                      {option.title}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-muted whitespace-normal break-words">
                      {option.creator_name} · {option.publication_year}
                    </div>
                  </div>
                  {isSelected ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
