"use client";

import { LayoutGroup, m, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { SPRING_NAV_GLIDE } from "@/lib/motion";
import { Button } from "./Workspace";

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  ariaLabel?: string;
  onPageChange: (nextPage: number) => void;
  variant?: "compact" | "numbered";
  layoutGroupId?: string;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize = 10,
  itemLabel = "entries",
  ariaLabel = "Pagination",
  onPageChange,
  variant = "compact",
  layoutGroupId = "pagination-bar",
}: PaginationBarProps) {
  const reducedMotion = useReducedMotion();
  const safePage = Math.max(1, Math.min(page, Math.max(1, totalPages)));

  if (variant === "compact") {
    if (totalPages <= 1) return null;
    return (
      <nav
        aria-label={ariaLabel}
        className="flex items-center justify-between gap-3 p-3 text-sm"
      >
        <button
          type="button"
          className="ui-button ui-button--secondary"
          disabled={safePage === 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Previous
        </button>
        <span>
          Page {safePage} of {totalPages} · {totalItems} {itemLabel}
        </span>
        <button
          type="button"
          className="ui-button ui-button--secondary"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </nav>
    );
  }

  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  return (
    <nav
      aria-label={ariaLabel}
      className="py-4 px-6 border-t border-line-neutral-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-content-neutral-400"
    >
      <div>
        Showing {start} to {end} of {totalItems} {itemLabel}
      </div>
      <div className="flex items-center gap-2">
        <Button
          aria-label="Previous page"
          variant="ghost"
          size="icon"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <LayoutGroup id={layoutGroupId}>
          {Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1).map(
            (pageNumber) => {
              const isActive = safePage === pageNumber;
              return (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => onPageChange(pageNumber)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative w-7 h-7 rounded flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer active:scale-[0.97] ${
                    isActive
                      ? "text-white"
                      : "text-content-neutral-600 hover:bg-surface-neutral-100"
                  }`}
                >
                  {isActive && (
                    <m.span
                      layoutId={`${layoutGroupId}-pill`}
                      transition={
                        reducedMotion ? { duration: 0 } : SPRING_NAV_GLIDE
                      }
                      className="absolute inset-0 rounded bg-accent-deep-solid shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{pageNumber}</span>
                </button>
              );
            },
          )}
        </LayoutGroup>
        <Button
          aria-label="Next page"
          variant="ghost"
          size="icon"
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage >= totalPages}
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </nav>
  );
}
