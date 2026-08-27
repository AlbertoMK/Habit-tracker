"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { Text } from "./Text";
import { cn } from "@/lib/cn";

export interface ModalProps {
  /** Whether the modal is visible. */
  open: boolean;
  /** Called when the user requests to close (overlay click, Escape, ✕). */
  onClose: () => void;
  /** Optional title rendered in the header. */
  title?: string;
  /** Modal body. */
  children?: ReactNode;
  /** Optional footer (e.g. action buttons). */
  footer?: ReactNode;
  /** Max width of the dialog. @default "md" */
  size?: "sm" | "md" | "lg";
  /** Hide the default close (✕) button in the corner. @default false */
  hideCloseButton?: boolean;
}

const SIZE_CLASSES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
} as const;

/**
 * Generic modal dialog rendered in a portal on <body>.
 *
 * Closes on Escape and on clicking the overlay (but not when clicking inside the
 * dialog). While open, background scroll is locked. Entrance uses the element's
 * own fade + lift animation (tokens), not an overlaid effect.
 *
 * @example
 * <Modal open={open} onClose={close} title="Nuevo hábito">…</Modal>
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  hideCloseButton = false,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Close on Escape while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Lock background scroll while open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Only close when the mousedown started on the overlay itself, so a drag that
  // ends on the overlay (e.g. text selection inside the dialog) doesn't close it.
  const onOverlayMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) onClose();
    },
    [onClose],
  );

  // Portals require the DOM; guard for SSR.
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      onMouseDown={onOverlayMouseDown}
      className="fixed inset-0 z-50 flex items-center justify-center p-md"
      style={{
        background: "rgba(0,0,0,0.5)",
        animation: "token-overlay-in var(--duration-base) var(--ease-out-soft)",
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative w-full rounded-xl border border-border bg-surface-elevated shadow-lg p-lg",
          SIZE_CLASSES[size],
        )}
        style={{ animation: "token-modal-in var(--duration-base) var(--ease-out-soft)" }}
      >
        {(title || !hideCloseButton) && (
          <div className="mb-md flex items-start justify-between gap-md">
            {title ? (
              <Text variant="title" className="mr-auto">
                {title}
              </Text>
            ) : (
              <span />
            )}
            {!hideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="rounded-full p-xs text-text-secondary transition-colors hover:bg-surface-sunken hover:text-text-primary"
              >
                <Icon id="close" size={20} />
              </button>
            )}
          </div>
        )}

        <div>{children}</div>

        {footer && <div className="mt-lg flex justify-end gap-sm">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
