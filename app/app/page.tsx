"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { GamePanel } from "@/components/GamePanel";
import { FtsoTicker } from "@/components/FtsoTicker";
import { RecentGames } from "@/components/RecentGames";
import { Leaderboard } from "@/components/Leaderboard";
import { PredictPanel } from "@/components/PredictPanel";
import { SoundToggle } from "@/components/SoundToggle";

type GameMode = "dice" | "predict";

export default function Home() {
  const [mode, setMode] = useState<GameMode>("dice");

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "#050508" }}
    >
      {/* ── Ambient background glows ── */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* Top-left orange glow */}
        <div
          style={{
            position: "absolute",
            top: "-100px",
            left: "-100px",
            width: 600,
            height: 600,
            background:
              "radial-gradient(circle, rgba(232,73,29,0.08) 0%, transparent 70%)",
            borderRadius: "50%",
          }}
        />
        {/* Bottom-right purple glow */}
        <div
          style={{
            position: "absolute",
            bottom: "-80px",
            right: "-80px",
            width: 500,
            height: 500,
            background:
              "radial-gradient(circle, rgba(100,30,200,0.06) 0%, transparent 70%)",
            borderRadius: "50%",
          }}
        />
        {/* Center deep blue */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 800,
            height: 800,
            background:
              "radial-gradient(circle, rgba(15,15,40,0) 0%, transparent 70%)",
            borderRadius: "50%",
          }}
        />
      </div>

      {/* ── Header ── */}
      <header
        className="sticky top-0 z-50 border-b"
        style={{
          background: "rgba(5,5,8,0.8)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderColor: "rgba(255,255,255,0.06)",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          {/* Logo */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center gap-2.5 shrink-0"
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-lg"
              style={{ background: "linear-gradient(135deg, #e8491d, #ff6b35)" }}
            >
              🔥
            </div>
            <span
              className="text-xl font-black tracking-tight"
              style={{
                background: "linear-gradient(135deg, #e8491d, #ff6b35)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              FLARE DICE
            </span>
          </motion.div>

          {/* FTSO Ticker — center (hidden on mobile, shown in strip below) */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="hidden sm:flex flex-1 justify-center"
          >
            <FtsoTicker />
          </motion.div>

          {/* Right side: Sound toggle + Connect Button */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="shrink-0 flex items-center gap-2"
          >
            <SoundToggle />
            <ConnectButton
              accountStatus="avatar"
              chainStatus="icon"
              showBalance={false}
            />
          </motion.div>
        </div>

        {/* Mobile FtsoTicker strip */}
        <div
          className="sm:hidden w-full flex justify-center py-1.5 border-t"
          style={{ borderColor: "rgba(255,255,255,0.05)" }}
        >
          <FtsoTicker />
        </div>
      </header>

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col items-center py-10 px-4">
        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex items-center gap-2 text-xs font-medium mb-6"
          style={{ color: "#64748b" }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{ background: "#e8491d" }}
          />
          Onchain dice powered by Flare RandomNumberV2
        </motion.p>

        {/* Game Mode Switcher */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="flex gap-2 mb-8"
        >
          {(
            [
              { key: "dice" as const, icon: "🎲", label: "DICE" },
              { key: "predict" as const, icon: "📈", label: "PREDICT" },
            ] as const
          ).map(({ key, icon, label }) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-sm transition-all duration-200"
              style={{
                background:
                  mode === key
                    ? "linear-gradient(135deg, rgba(232,73,29,0.25), rgba(255,107,53,0.15))"
                    : "rgba(255,255,255,0.04)",
                border:
                  mode === key
                    ? "2px solid rgba(232,73,29,0.6)"
                    : "2px solid rgba(255,255,255,0.08)",
                color: mode === key ? "#f1f5f9" : "#64748b",
                boxShadow:
                  mode === key ? "0 0 20px rgba(232,73,29,0.2)" : "none",
              }}
            >
              <span>{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </motion.div>

        {/* Game panels — both mounted, toggle via CSS display */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="w-full max-w-md"
        >
          <div style={{ display: mode === "dice" ? "block" : "none" }}>
            <GamePanel />
          </div>
          <div style={{ display: mode === "predict" ? "block" : "none" }}>
            <PredictPanel />
          </div>
        </motion.div>

        {/* Stats row */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="mt-6 flex items-center gap-3 flex-wrap justify-center"
        >
          {[
            { label: "House Edge", value: "5%" },
            { label: "Win Payout", value: "1.9×" },
            { label: "Min Bet", value: "0.1 C2FLR" },
            { label: "Max Bet", value: "5 C2FLR" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="text-center px-4 py-2 rounded-xl"
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div className="text-xs font-medium mb-0.5" style={{ color: "#475569" }}>
                {stat.label}
              </div>
              <div className="text-sm font-bold" style={{ color: "#e8491d" }}>
                {stat.value}
              </div>
            </div>
          ))}
        </motion.div>

        {/* Leaderboard — full width between GamePanel and RecentGames */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className="w-full max-w-3xl mt-10"
        >
          <Leaderboard />
        </motion.div>
      </main>

      {/* ── Footer — Recent Games ── */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="border-t mt-8"
        style={{ borderColor: "rgba(255,255,255,0.06)" }}
      >
        <div className="max-w-6xl mx-auto px-4 py-10">
          <RecentGames />
        </div>
      </motion.footer>
    </div>
  );
}
