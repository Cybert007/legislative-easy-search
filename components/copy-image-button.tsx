"use client";

import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";
import { toBlob } from "html-to-image";

type CopyState = "idle" | "working" | "copied" | "saved" | "error";

function safeFileName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70) || "bill-record";
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `full-transparency-${safeFileName(fileName)}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function CopyImageButton({ targetRef, fileName }: {
  targetRef: RefObject<HTMLElement | null>;
  fileName: string;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const resetTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
  }, []);

  function resetLater() {
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setState("idle"), 2_400);
  }

  async function copyImage() {
    if (!targetRef.current || state === "working") return;
    setState("working");

    try {
      const blob = await toBlob(targetRef.current, {
        backgroundColor: "#ffffff",
        cacheBust: true,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        filter: (node) => !(node instanceof HTMLElement && node.dataset.captureExclude === "true"),
      });
      if (!blob) throw new Error("The image could not be created.");

      const supportsPng = typeof ClipboardItem !== "undefined"
        && (typeof ClipboardItem.supports !== "function" || ClipboardItem.supports("image/png"));
      if (supportsPng && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          setState("copied");
          resetLater();
          return;
        } catch {
          // Some browsers require a download even when the Clipboard API exists.
        }
      }

      downloadBlob(blob, fileName);
      setState("saved");
      resetLater();
    } catch {
      setState("error");
      resetLater();
    }
  }

  const label = state === "working"
    ? "Creating…"
    : state === "copied"
      ? "Copied ✓"
      : state === "saved"
        ? "Saved PNG ✓"
        : state === "error"
          ? "Try again"
          : "Copy image";

  return (
    <button
      className={`copy-image-button copy-state-${state}`}
      type="button"
      onClick={() => void copyImage()}
      disabled={state === "working"}
      aria-live="polite"
      title="Copy this bill card as an image"
    >
      <span aria-hidden="true">{state === "working" ? "···" : "⧉"}</span>
      {label}
    </button>
  );
}
