'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyAddressButton({ value, label = 'Copy address' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
    } catch {
      setCopied(false);
      setFailed(true);
    }
    window.setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 1800);
  }

  return (
    <button className="evidence-copy-button" type="button" onClick={copyAddress} aria-label={label}>
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? 'Copied' : failed ? 'Copy unavailable' : 'Copy'}
    </button>
  );
}
