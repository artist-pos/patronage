"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** What goes here, e.g. "Drop images here". The "choose a file" link is added. */
  title?: React.ReactNode;
  /** Optional second line: limits, formats. */
  hint?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * Dropzone: every upload is a tinted card you can click or drop onto,
 * saying what it takes. Never a bare "Choose file".
 */
export function Dropzone({ onFiles, accept, multiple = false, title = "Drop a file here", hint, disabled, className }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(list: FileList | null) {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      data-over={over}
      className={cn("ui-drop", disabled && "pointer-events-none opacity-50", className)}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          input.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-border bg-white text-brand">
        <Upload className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 text-sm">
        <span className="block text-foreground">
          {title}, or <span className="text-brand underline underline-offset-[3px]">choose a file</span>
        </span>
        {hint && <span className="mt-0.5 block text-[13px] text-ink3">{hint}</span>}
      </span>
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
