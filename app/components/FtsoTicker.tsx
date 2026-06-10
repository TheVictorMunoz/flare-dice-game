"use client";

import { useFtsoPrice } from "@/lib/ftso";
import { motion, AnimatePresence } from "framer-motion";

export function FtsoTicker() {
  const { price, loading } = useFtsoPrice();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
      style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      {/* Animated pulse dot */}
      <span
        className="flex-shrink-0 h-2 w-2 rounded-full"
        style={{
          background: loading || !price ? "#475569" : "#22c55e",
          animation: "pulse-dot 2s ease-in-out infinite",
          display: "inline-block",
        }}
      />

      <span style={{ color: "#64748b" }}>FLR/USD</span>

      <AnimatePresence mode="wait">
        {loading || !price ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="shimmer rounded px-4 py-0.5 text-xs"
            style={{ minWidth: 48, display: "inline-block", color: "transparent" }}
          >
            ·····
          </motion.span>
        ) : (
          <motion.span
            key={price}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.2 }}
            className="font-bold tabular-nums"
            style={{ color: "#f1f5f9" }}
          >
            ${price}
          </motion.span>
        )}
      </AnimatePresence>

      <span style={{ color: "#475569" }}>FTSO</span>
    </motion.div>
  );
}
