"use client";

import { useState, useEffect, useCallback } from "react";
import { useAccount } from "wagmi";
import { formatEther } from "viem";
import { motion, AnimatePresence } from "framer-motion";
import {
  fetchRecentEvents,
  buildLeaderboard,
  getPlayerStats,
  type GameEvent,
  type PlayerStat,
} from "@/lib/leaderboard";
import { FLARE_DICE_ADDRESS } from "@/lib/contracts";

const RPC_URL = "https://coston2-api.flare.network/ext/C/rpc";

function shortAddr(addr: string, short = false): string {
  if (short) return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function copyToClipboard(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

function formatPnl(pnl: bigint): string {
  const num = parseFloat(formatEther(pnl < 0n ? -pnl : pnl));
  const sign = pnl >= 0n ? "+" : "−";
  return `${sign}${num.toFixed(3)} C2FLR`;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1)
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black"
        style={{ background: "rgba(234,179,8,0.2)", color: "#eab308" }}
      >
        1
      </span>
    );
  if (rank === 2)
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black"
        style={{ background: "rgba(148,163,184,0.2)", color: "#94a3b8" }}
      >
        2
      </span>
    );
  if (rank === 3)
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black"
        style={{ background: "rgba(180,83,9,0.2)", color: "#b45309" }}
      >
        3
      </span>
    );
  return (
    <span className="text-xs font-semibold" style={{ color: "#475569" }}>
      {rank}
    </span>
  );
}

function SkeletonRow() {
  return (
    <tr>
      {[...Array(6)].map((_, i) => (
        <td key={i} className="py-3 px-4">
          <div className="h-4 rounded shimmer" style={{ width: i === 1 ? 80 : 40 }} />
        </td>
      ))}
    </tr>
  );
}

interface MyStatsProps {
  stats: PlayerStat | null;
  events: GameEvent[];
  address: string;
}

function MyStats({ stats, events, address }: MyStatsProps) {
  if (!stats) {
    return (
      <div className="text-center py-12">
        <div className="text-3xl mb-3">🎲</div>
        <p className="text-sm" style={{ color: "#64748b" }}>
          No games yet — roll the dice!
        </p>
      </div>
    );
  }

  const winRate = stats.games > 0 ? ((stats.wins / stats.games) * 100).toFixed(1) : "0.0";

  // Last 10 games for mini chart
  const myEvents = events
    .filter((e) => e.player.toLowerCase() === address.toLowerCase())
    .slice(0, 10);

  // Biggest win
  const biggestWinEvent = events
    .filter((e) => e.player.toLowerCase() === address.toLowerCase() && e.won)
    .reduce<GameEvent | null>((best, e) => {
      if (!best) return e;
      return e.payout > best.payout ? e : best;
    }, null);

  const biggestWin = biggestWinEvent
    ? `${parseFloat(formatEther(biggestWinEvent.payout)).toFixed(3)} C2FLR`
    : "—";

  const pnlPositive = stats.netPnl >= 0n;

  return (
    <div className="space-y-4 py-2">
      {/* Big number cards */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: "Total Games", value: stats.games.toString() },
          { label: "Win Rate", value: `${winRate}%` },
          { label: "Biggest Win", value: biggestWin },
          {
            label: "Net P&L",
            value: formatPnl(stats.netPnl),
            color: pnlPositive ? "#22c55e" : "#ef4444",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl p-4 text-center"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.07)",
            }}
          >
            <div className="text-xs mb-1" style={{ color: "#475569" }}>
              {card.label}
            </div>
            <div
              className="text-lg font-black"
              style={{ color: card.color ?? "#f1f5f9" }}
            >
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* W/L strip — last 10 games */}
      {myEvents.length > 0 && (
        <div>
          <div className="text-xs font-semibold mb-2" style={{ color: "#475569" }}>
            Last {myEvents.length} games
          </div>
          <div className="flex gap-1.5">
            {myEvents.map((e, i) => (
              <div
                key={i}
                title={e.won ? "Win" : "Loss"}
                className="flex-1 h-6 rounded-sm"
                style={{
                  background: e.won
                    ? "rgba(34,197,94,0.4)"
                    : "rgba(239,68,68,0.35)",
                  border: `1px solid ${e.won ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.5)"}`,
                  minWidth: 20,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Leaderboard() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"leaderboard" | "mystats">("leaderboard");
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!FLARE_DICE_ADDRESS) return;
    setLoading(true);
    setError(null);
    try {
      const evts = await fetchRecentEvents(RPC_URL, FLARE_DICE_ADDRESS);
      setEvents(evts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load events");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Refresh every 5 minutes
    const interval = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [load]);

  const leaderboard = buildLeaderboard(events);
  const playerStats =
    isConnected && address ? getPlayerStats(events, address) : null;

  if (!FLARE_DICE_ADDRESS) return null;

  const tabs = [
    { key: "leaderboard" as const, label: "Leaderboard" },
    ...(isConnected ? [{ key: "mystats" as const, label: "My Stats" }] : []),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-3xl mx-auto"
    >
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        {/* Tab header */}
        <div
          className="flex items-center justify-between px-5 pt-5 pb-3"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="flex gap-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background:
                    tab === t.key
                      ? "rgba(232,73,29,0.15)"
                      : "rgba(255,255,255,0.03)",
                  color: tab === t.key ? "#e8491d" : "#64748b",
                  border: `1px solid ${tab === t.key ? "rgba(232,73,29,0.35)" : "rgba(255,255,255,0.06)"}`,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="text-xs transition-opacity"
            style={{ color: "#475569", opacity: loading ? 0.4 : 1 }}
          >
            {loading ? "Loading…" : "↻ Refresh"}
          </button>
        </div>

        <div className="px-5 py-4">
          <AnimatePresence mode="wait">
            {tab === "leaderboard" && (
              <motion.div
                key="leaderboard"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {error && (
                  <p className="text-xs text-center py-4" style={{ color: "#ef4444" }}>
                    {error}
                  </p>
                )}
                {!error && (
                  <div className="overflow-x-auto hide-scrollbar">
                    <table className="w-full text-xs min-w-[500px]">
                      <thead>
                        <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                          {["Rank", "Address", "Games", "Wins", "Win Rate", "Net P&L"].map(
                            (h) => (
                              <th
                                key={h}
                                className="py-2 px-3 text-left font-semibold tracking-wider uppercase"
                                style={{ color: "#475569", fontSize: 10 }}
                              >
                                {h}
                              </th>
                            )
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {loading
                          ? [...Array(4)].map((_, i) => <SkeletonRow key={i} />)
                          : leaderboard.slice(0, 20).map((stat, i) => {
                              const rank = i + 1;
                              const winRate =
                                stat.games > 0
                                  ? `${((stat.wins / stat.games) * 100).toFixed(0)}%`
                                  : "0%";
                              const pnlPos = stat.netPnl >= 0n;
                              const isMe =
                                isConnected &&
                                address?.toLowerCase() === stat.address.toLowerCase();

                              return (
                                <motion.tr
                                  key={stat.address}
                                  initial={{ opacity: 0, x: -8 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: i * 0.03 }}
                                  style={{
                                    borderBottom: "1px solid rgba(255,255,255,0.04)",
                                    background: isMe
                                      ? "rgba(232,73,29,0.05)"
                                      : "transparent",
                                  }}
                                >
                                  <td className="py-2.5 px-3">
                                    <RankBadge rank={rank} />
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <button
                                      onClick={() => copyToClipboard(stat.address)}
                                      className="font-mono hover:opacity-70 transition-opacity"
                                      style={{ color: isMe ? "#e8491d" : "#94a3b8" }}
                                      title="Click to copy"
                                    >
                                      {shortAddr(stat.address)}
                                    </button>
                                    {isMe && (
                                      <span
                                        className="ml-1.5 text-xs px-1 rounded"
                                        style={{
                                          background: "rgba(232,73,29,0.15)",
                                          color: "#e8491d",
                                        }}
                                      >
                                        you
                                      </span>
                                    )}
                                  </td>
                                  <td
                                    className="py-2.5 px-3"
                                    style={{ color: "#64748b" }}
                                  >
                                    {stat.games}
                                  </td>
                                  <td
                                    className="py-2.5 px-3"
                                    style={{ color: "#94a3b8" }}
                                  >
                                    {stat.wins}
                                  </td>
                                  <td
                                    className="py-2.5 px-3"
                                    style={{ color: "#64748b" }}
                                  >
                                    {winRate}
                                  </td>
                                  <td
                                    className="py-2.5 px-3 font-mono"
                                    style={{
                                      color: pnlPos ? "#22c55e" : "#ef4444",
                                    }}
                                  >
                                    {formatPnl(stat.netPnl)}
                                  </td>
                                </motion.tr>
                              );
                            })}
                        {!loading && leaderboard.length === 0 && !error && (
                          <tr>
                            <td colSpan={6} className="text-center py-8">
                              <p className="text-sm" style={{ color: "#64748b" }}>
                                No games in the last ~200 blocks
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            )}

            {tab === "mystats" && isConnected && address && (
              <motion.div
                key="mystats"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <MyStats
                  stats={playerStats}
                  events={events}
                  address={address}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
