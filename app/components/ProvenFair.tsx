"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface ProvenFairProps {
  gameId: bigint;
  txHash: string;
  roll: number;
  won: boolean;
}

function copyToClipboard(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {
      // fallback
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    });
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    copyToClipboard(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      onClick={handleCopy}
      className="ml-2 text-xs px-1.5 py-0.5 rounded transition-all duration-150"
      style={{
        background: copied ? "rgba(34,197,94,0.15)" : "rgba(255,255,255,0.06)",
        color: copied ? "#22c55e" : "#64748b",
        border: `1px solid ${copied ? "rgba(34,197,94,0.3)" : "rgba(255,255,255,0.1)"}`,
      }}
    >
      {copied ? "✓" : "copy"}
    </button>
  );
}

export function ProvenFair({ gameId, txHash, roll }: ProvenFairProps) {
  const [open, setOpen] = useState(false);

  const shortTx = txHash
    ? `${txHash.slice(0, 10)}…${txHash.slice(-6)}`
    : "—";
  const explorerUrl = txHash
    ? `https://coston2-explorer.flare.network/tx/${txHash}`
    : "#";

  return (
    <div
      className="rounded-xl overflow-hidden mt-2"
      style={{
        background: "rgba(255,255,255,0.02)",
        border: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      {/* Toggle header */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors"
        style={{ color: "#64748b" }}
      >
        <span className="text-xs font-semibold tracking-wide">
          {open ? "▾" : "▸"} Verify this roll
        </span>
        <span className="text-xs" style={{ color: "#475569" }}>
          Game #{gameId.toString()}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="proof-content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}
          >
            <div className="px-4 pb-4 space-y-2">
              {/* Divider */}
              <div
                style={{
                  height: 1,
                  background: "rgba(255,255,255,0.06)",
                  marginBottom: 8,
                }}
              />

              {/* Flare RandomNumberV2 row */}
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: "#475569", minWidth: 160 }}>
                  Flare RandomNumberV2
                </span>
                <div className="flex items-center gap-1">
                  <span
                    className="font-mono"
                    style={{ color: "#94a3b8", fontSize: 11 }}
                    title="Seed committed on-chain by Flare validators"
                  >
                    {shortTx}
                  </span>
                  <CopyButton text={txHash} />
                </div>
              </div>

              {/* Note about seed */}
              <div className="text-xs italic" style={{ color: "#475569", marginTop: 2 }}>
                Seed committed on-chain by Flare validators via RandomNumberV2
              </div>

              {/* Divider */}
              <div
                style={{
                  height: 1,
                  background: "rgba(255,255,255,0.04)",
                  margin: "8px 0",
                }}
              />

              {/* Formula row */}
              <div
                className="rounded-lg px-3 py-2 text-xs font-mono"
                style={{
                  background: "rgba(255,255,255,0.03)",
                  color: "#94a3b8",
                  lineHeight: 1.8,
                }}
              >
                <span style={{ color: "#64748b" }}>keccak256</span>
                <span style={{ color: "#475569" }}>(random, address, nonce)</span>
                <span style={{ color: "#64748b" }}> % 6 + 1 = </span>
                <span
                  className="font-black text-sm"
                  style={{ color: "#e8491d" }}
                >
                  {roll}
                </span>
              </div>

              {/* Explorer link */}
              {txHash && (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs transition-colors hover:opacity-80"
                  style={{ color: "#e8491d" }}
                >
                  View transaction on Coston2 Explorer
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="M1 9L9 1M9 1H4M9 1V6" />
                  </svg>
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
