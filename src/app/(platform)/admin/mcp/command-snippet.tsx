'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** A command or config file to paste into an MCP client, with a button that copies it. */
export function CommandSnippet({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch (error) {
      console.error('Error copying to clipboard:', error);
    }
  };

  return (
    <div className="mt-2 border border-pcnGreen-200 bg-black/40">
      <div className="flex items-center justify-between border-b border-pcnGreen-200 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
        <span>{label}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copiar ${label}`}
          className="flex items-center gap-1 text-pcnGreen-700 hover:text-pcnGreen"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? 'copiado' : 'copiar'}
        </button>
      </div>
      <pre className="px-2 py-1.5 font-mono text-[11px] break-all whitespace-pre-wrap text-pcnGreen">
        {code}
      </pre>
    </div>
  );
}
