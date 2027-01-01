"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyStoreLinkButtonProps {
  path: string;
  hostname?: string | null;
  label?: string;
}

export function CopyStoreLinkButton({
  path,
  hostname,
  label = "Copy preview link",
}: CopyStoreLinkButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const target =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : hostname ? `https://${hostname}` : path;
    try {
      await navigator.clipboard.writeText(target);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted iframe contexts.
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCE6DA] bg-white px-3.5 text-xs font-semibold text-[#072415] transition-colors hover:bg-[#F5F9F4]"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#237B14]" />
          Copied!
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#5A7566]" />
          {label}
        </>
      )}
    </button>
  );
}
