"use client";

import { useReadContract } from "wagmi";
import { formatEther } from "viem";
import { motion } from "framer-motion";
import { FLARE_DICE_ADDRESS, FLARE_DICE_ABI } from "@/lib/contracts";

interface GameResult {
  player: string;
  bet: bigint;
  pickedHigh: boolean;
  roll: number;
  won: boolean;
  payout: bigint;
  timestamp: bigint;
}

function shortAddress(addr: string, veryShort = false): string {
  if (veryShort) return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function timeAgo(timestamp: bigint): string {
  const now = Math.floor(Date.now() / 1000);
  const diff = now - Number(timestamp);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function RecentGames() {
  const { data: games, isLoading } = useReadContract({
    address: FLARE_DICE_ADDRESS,
    abi: FLARE_DICE_ABI,
    functionName: "getRecentGames",
    args: [10n],
    query: {
      refetchInterval: 15_000,
      enabled: !!FLARE_DICE_ADDRESS,
    },
  });

  const reversedGames = games ? [...(games as GameResult[])].reverse() : [];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <h2
          className="text-sm font-bold tracking-widest uppercase"
          style={{ color: "#94a3b8" }}
        >
          Recent Games
        </h2>
        {!isLoading && reversedGames.length > 0 && (
          <span
            className="text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{
              background: "rgba(232,73,29,0.12)",
              color: "#e8491d",
              border: "1px solid rgba(232,73,29,0.2)",
            }}
          >
            {reversedGames.length} live
          </span>
        )}
        {isLoading && (
          <span className="text-xs" style={{ color: "#475569" }}>
            Loading…
          </span>
        )}
      </div>

      {!FLARE_DICE_ADDRESS ? (
        <div
          className="text-center py-10 rounded-xl"
          style={{
            background: "rgba(255,255,255,0.02)",
            border: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          <p className="text-sm" style={{ color: "#64748b" }}>
            Contract not deployed. Set{" "}
            <code
              className="text-xs px-1.5 py-0.5 rounded"
              style={{ background: "rgba(255,255,255,0.06)", color: "#e8491d" }}
            >
              NEXT_PUBLIC_CONTRACT_ADDRESS
            </code>{" "}
            in your .env
          </p>
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-11 rounded-lg shimmer" />
          ))}
        </div>
      ) : reversedGames.length === 0 ? (
        <div
          className="text-center py-12 rounded-xl"
          style={{
            background: "rgba(255,255,255,0.02)",
            border: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          <div className="text-3xl mb-3">🎲</div>
          <p className="text-sm font-medium" style={{ color: "#64748b" }}>
            No games yet — be the first to roll
          </p>
        </div>
      ) : (
        <div
          className="overflow-x-auto hide-scrollbar rounded-xl"
          style={{ border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <table className="w-full text-xs">
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                  background: "rgba(255,255,255,0.02)",
                }}
              >
                {["Player", "Pick", "Roll", "Result", "Amount", "Time"].map(
                  (h) => (
                    <th
                      key={h}
                      className={`py-3 px-4 text-left font-semibold tracking-wider uppercase${h === "Amount" ? " hidden sm:table-cell" : ""}`}
                      style={{ color: "#475569", fontSize: 10 }}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {reversedGames.map((game, i) => (
                <motion.tr
                  key={i}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04, duration: 0.3 }}
                  className={game.won ? "border-l-2 border-green-500" : "border-l-2 border-red-500"}
                  style={{
                    background: game.won
                      ? "rgba(34,197,94,0.05)"
                      : "rgba(239,68,68,0.05)",
                    borderBottom: "1px solid rgba(255,255,255,0.04)",
                  }}
                >
                  {/* Player */}
                  <td className="py-2.5 px-4 font-mono" style={{ color: "#94a3b8" }}>
                    <span className="hidden sm:inline">{shortAddress(game.player)}</span>
                    <span className="inline sm:hidden">{shortAddress(game.player, true)}</span>
                  </td>

                  {/* Pick chip */}
                  <td className="py-2.5 px-4">
                    <span
                      className="text-xs font-bold px-2 py-0.5 rounded-full"
                      style={{
                        background: game.pickedHigh
                          ? "rgba(232,73,29,0.12)"
                          : "rgba(99,102,241,0.12)",
                        color: game.pickedHigh ? "#e8491d" : "#818cf8",
                        border: `1px solid ${
                          game.pickedHigh
                            ? "rgba(232,73,29,0.25)"
                            : "rgba(99,102,241,0.25)"
                        }`,
                      }}
                    >
                      {game.pickedHigh ? "HIGH" : "LOW"}
                    </span>
                  </td>

                  {/* Dice face number */}
                  <td className="py-2.5 px-4">
                    <span
                      className="inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-black"
                      style={{
                        background:
                          Number(game.roll) >= 4
                            ? "rgba(34,197,94,0.15)"
                            : "rgba(239,68,68,0.15)",
                        color:
                          Number(game.roll) >= 4 ? "#22c55e" : "#ef4444",
                        border: `1px solid ${
                          Number(game.roll) >= 4
                            ? "rgba(34,197,94,0.3)"
                            : "rgba(239,68,68,0.3)"
                        }`,
                      }}
                    >
                      {Number(game.roll)}
                    </span>
                  </td>

                  {/* WIN/LOSE chip */}
                  <td className="py-2.5 px-4">
                    <span
                      className="text-xs font-bold px-2 py-0.5 rounded-full"
                      style={{
                        background: game.won
                          ? "rgba(34,197,94,0.12)"
                          : "rgba(239,68,68,0.12)",
                        color: game.won ? "#22c55e" : "#ef4444",
                        border: `1px solid ${
                          game.won
                            ? "rgba(34,197,94,0.25)"
                            : "rgba(239,68,68,0.25)"
                        }`,
                      }}
                    >
                      {game.won ? "WIN" : "LOSE"}
                    </span>
                  </td>

                  {/* Amount — hidden on mobile */}
                  <td
                    className="py-2.5 px-4 font-mono hidden sm:table-cell"
                    style={{ color: "#f1f5f9" }}
                  >
                    {parseFloat(formatEther(game.bet)).toFixed(2)}
                  </td>

                  {/* Time */}
                  <td className="py-2.5 px-4" style={{ color: "#475569" }}>
                    {timeAgo(game.timestamp)}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
