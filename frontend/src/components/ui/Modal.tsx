import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { IconButton } from "./Button";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  titleId?: string;
  children: ReactNode;
}

export function Modal({
  isOpen,
  onClose,
  title,
  eyebrow,
  titleId = "modal-dialog-title",
  children,
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#253746]/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-border-subtle bg-surface-white p-6 shadow-[var(--sw-shadow-md)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            {eyebrow && (
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-orange">
                {eyebrow}
              </p>
            )}
            <h3
              id={titleId}
              className="mt-0.5 text-lg font-semibold text-text-main"
            >
              {title}
            </h3>
          </div>

          <IconButton label="Close modal" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
