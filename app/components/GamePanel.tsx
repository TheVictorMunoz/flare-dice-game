"use client";

import React, { useState, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import {
  useWriteContract,
  useWaitForTransactionReceipt,
  useAccount,
  useBalance,
} from "wagmi";
import { parseEther, formatEther, decodeEventLog } from "viem";
import clsx from "clsx";
import { FLARE_DICE_ADDRESS, FLARE_DICE_ABI } from "@/lib/contracts";
import { triggerWin } from "./WinEffect";
import { ProvenFair } from "./ProvenFair";
import { playClickSound, playRollSound, playWinSound, playLoseSound } from "@/lib/sounds";

// Dynamic import — no SSR for Three.js
const Dice3D = dynamic(
  () => import("./Dice3D").then((m) => ({ default: m.Dice3D })),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-4xl animate-spin">⚄</div>
      </div>
    ),
  }
);

type Choice = "high" | "low" | null;

interface GameResult {
  won: boolean;
  roll: number;
  payout: string;
}

const QUICK_BETS = [
  { label: "0.1", value: "0.1" },
  { label: "0.5", value: "0.5" },
  { label: "1", value: "1" },
  { label: "2", value: "2" },
  { label: "MAX", value: "5" },
];

export function GamePanel() {
  const { address, isConnected } = useAccount();
  const [choice, setChoice] = useState<Choice>(null);
  const [betAmount, setBetAmount] = useState<string>("0.5");
  const [rolling, setRolling] = useState(false);
  const [diceResult, setDiceResult] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [lastGameId, setLastGameId] = useState<bigint | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string>("");

  const { data: userBalance } = useBalance({
    address: address,
    query: { refetchInterval: 15_000 },
  });

  const { writeContract, data: txHash, isPending, reset: resetWrite } = useWriteContract();

  const { data: receipt, isLoading: isConfirming } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  // Handle receipt — parse GamePlayed event
  useEffect(() => {
    if (!receipt) return;

    let parsed: GameResult | null = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== FLARE_DICE_ADDRESS.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: FLARE_DICE_ABI,
          data: log.data,
          topics: log.topics,
          eventName: "GamePlayed",
        });
        if (decoded) {
          const { gameId, roll, won, payout } = decoded.args as {
            gameId: bigint;
            roll: number;
            won: boolean;
            payout: bigint;
          };
          setLastGameId(gameId);
          parsed = {
            won,
            roll: Number(roll),
            payout: formatEther(payout),
          };
          break;
        }
      } catch {
        // continue to next log
      }
    }

    if (parsed) {
      setLastTxHash(receipt.transactionHash ?? "");
      setTimeout(() => {
        setDiceResult(parsed!.roll);
        setRolling(false);
        setLastResult(parsed);
        setResultVisible(true);
        if (parsed!.won) {
          triggerWin();
          playWinSound();
        } else {
          playLoseSound();
        }
      }, 200);
    } else {
      setRolling(false);
    }
  }, [receipt]);

  // Auto-dismiss result after 4 seconds
  useEffect(() => {
    if (!resultVisible) return;
    const timer = setTimeout(() => {
      setResultVisible(false);
    }, 4000);
    return () => clearTimeout(timer);
  }, [resultVisible]);

  const handlePlay = useCallback(() => {
    if (!isConnected || !choice || rolling || isPending || isConfirming) return;

    const betWei = parseEther(betAmount || "0");
    const minBet = parseEther("0.1");
    const maxBet = parseEther("5");

    if (betWei < minBet || betWei > maxBet) return;

    setRolling(true);
    setDiceResult(null);
    setLastResult(null);
    setResultVisible(false);
    playRollSound();

    writeContract({
      address: FLARE_DICE_ADDRESS,
      abi: FLARE_DICE_ABI,
      functionName: "play",
      args: [choice === "high"],
      value: betWei,
    });
  }, [isConnected, choice, rolling, isPending, isConfirming, betAmount, writeContract]);

  // If tx fails, stop rolling
  useEffect(() => {
    if (!isPending && !isConfirming && rolling && !txHash) {
      setRolling(false);
    }
  }, [isPending, isConfirming, rolling, txHash]);

  const handleReset = () => {
    resetWrite();
    setLastResult(null);
    setDiceResult(null);
    setRolling(false);
    setResultVisible(false);
    setLastGameId(null);
    setLastTxHash("");
  };

  const betNum = parseFloat(betAmount || "0");
  const betValid = betNum >= 0.1 && betNum <= 5;
  const canPlay =
    isConnected &&
    choice !== null &&
    betValid &&
    !rolling &&
    !isPending &&
    !isConfirming;

  const isProcessing = rolling || isPending || isConfirming;

  const buttonLabel = () => {
    if (isPending) return "Confirm in wallet...";
    if (isConfirming) return "Rolling on-chain...";
    if (rolling) return "Rolling...";
    if (!isConnected) return "Connect wallet to play";
    if (!choice) return "Pick HIGH or LOW first";
    if (!betValid) return "Invalid bet amount";
    return `⚄  ROLL THE DICE  ⚄`;
  };

  const potentialWin = betValid ? (betNum * 1.9).toFixed(4) : "—";

  return (
    <div
      className="rounded-2xl overflow-hidden w-full"
      style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        boxShadow: "0 24px 48px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04)",
        backdropFilter: "blur(24px)",
      }}
    >
      {/* Dice 3D — responsive height */}
      <div
        className="relative mx-auto h-[240px] sm:h-[320px] w-full"
      >
        {/* Ambient glow behind dice */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "radial-gradient(circle at 50% 50%, rgba(232,73,29,0.15) 0%, transparent 70%)",
          }}
        />
        <Dice3D result={diceResult} rolling={isProcessing && !receipt} />
      </div>

      <div className="px-5 pb-5 pt-2 space-y-4">
        {/* Status line */}
        <div className="text-center min-h-[20px]">
          <AnimatePresence mode="wait">
            {isProcessing && (
              <motion.p
                key="processing"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="text-xs font-semibold tracking-wide flex items-center justify-center gap-2"
                style={{ color: "#e8491d" }}
              >
                <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                {isPending ? "Confirm in wallet..." : isConfirming ? "Rolling on-chain..." : "Rolling..."}
              </motion.p>
            )}
            {!isProcessing && !lastResult && (
              <motion.p
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-xs"
                style={{ color: "#64748b" }}
              >
                {isConnected ? "Choose HIGH or LOW to begin" : "Connect wallet to play"}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        {/* Result Banner */}
        <AnimatePresence>
          {lastResult && resultVisible && (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -8 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className={clsx(
                "rounded-xl p-4 sm:p-6 text-center relative overflow-hidden",
                lastResult.won ? "flash-win" : "flash-lose"
              )}
              style={{
                background: lastResult.won
                  ? "rgba(34,197,94,0.08)"
                  : "rgba(239,68,68,0.08)",
                border: `1px solid ${lastResult.won ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
                boxShadow: lastResult.won
                  ? "0 0 30px rgba(34,197,94,0.15)"
                  : "0 0 30px rgba(239,68,68,0.15)",
              }}
            >
              {/* Glint overlay */}
              <div
                className="absolute inset-0 pointer-events-none rounded-xl"
                style={{
                  background: lastResult.won
                    ? "linear-gradient(135deg, rgba(34,197,94,0.05) 0%, transparent 60%)"
                    : "linear-gradient(135deg, rgba(239,68,68,0.05) 0%, transparent 60%)",
                }}
              />
              {lastResult.won ? (
                <>
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.1, type: "spring", stiffness: 400 }}
                    className="text-3xl font-black mb-1"
                    style={{ color: "#22c55e" }}
                  >
                    YOU WIN!
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.25 }}
                    className="text-base font-bold"
                    style={{ color: "#86efac" }}
                  >
                    +{parseFloat(lastResult.payout).toFixed(4)} C2FLR
                  </motion.div>
                  <div className="text-xs mt-1" style={{ color: "#64748b" }}>
                    Rolled {lastResult.roll}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl font-black mb-1" style={{ color: "#ef4444" }}>
                    ROLLED {lastResult.roll}
                  </div>
                  <div className="text-sm font-medium" style={{ color: "#fca5a5" }}>
                    Better luck next time
                  </div>
                </>
              )}
              <button
                onClick={handleReset}
                className="mt-3 text-xs px-3 py-1.5 rounded-full transition-all"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  color: "#94a3b8",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                Play again
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Provably Fair verification — shown when txHash is available */}
        {lastTxHash && lastGameId !== null && lastResult && (
          <ProvenFair
            gameId={lastGameId}
            txHash={lastTxHash}
            roll={lastResult.roll}
            won={lastResult.won}
          />
        )}

        {/* HIGH / LOW choice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(["low", "high"] as const).map((c) => {
            const isSelected = choice === c;
            const isHigh = c === "high";
            return (
              <motion.button
                key={c}
                whileHover={{ scale: isProcessing ? 1 : 1.02 }}
                whileTap={{ scale: isProcessing ? 1 : 0.97 }}
                onClick={() => {
                  if (!isProcessing) {
                    setChoice(c);
                    setLastResult(null);
                    setResultVisible(false);
                    playClickSound();
                  }
                }}
                disabled={isProcessing}
                className={clsx(
                  "relative py-4 px-3 rounded-xl font-bold text-sm transition-all duration-200",
                  "flex flex-col items-center gap-1",
                  isProcessing && "cursor-not-allowed opacity-60"
                )}
                style={{
                  background: isSelected
                    ? "linear-gradient(135deg, rgba(232,73,29,0.25), rgba(255,107,53,0.15))"
                    : "rgba(255,255,255,0.04)",
                  border: isSelected
                    ? "2px solid rgba(232,73,29,0.7)"
                    : "2px solid rgba(255,255,255,0.08)",
                  boxShadow: isSelected
                    ? "0 0 24px rgba(232,73,29,0.3), inset 0 0 20px rgba(232,73,29,0.05)"
                    : "none",
                  color: isSelected ? "#f1f5f9" : "#94a3b8",
                }}
              >
                <span className="text-2xl">{isHigh ? "⬆️" : "⬇️"}</span>
                <span
                  className="font-black text-base tracking-wide"
                  style={{ color: isSelected ? "#f1f5f9" : "#64748b" }}
                >
                  {isHigh ? "HIGH" : "LOW"}
                </span>
                <span
                  className="text-xs font-medium"
                  style={{ color: isSelected ? "#e8491d" : "#64748b" }}
                >
                  {isHigh ? "4 — 6" : "1 — 3"}
                </span>
                {isSelected && (
                  <motion.div
                    layoutId="choice-indicator"
                    className="absolute inset-0 rounded-xl pointer-events-none"
                    style={{ boxShadow: "inset 0 0 0 2px rgba(232,73,29,0.4)" }}
                  />
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Bet Amount */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold tracking-wider uppercase" style={{ color: "#64748b" }}>
              Bet Amount
            </span>
            <span className="text-xs" style={{ color: "#64748b" }}>
              Balance:{" "}
              <span style={{ color: "#94a3b8" }}>
                {userBalance ? parseFloat(formatEther(userBalance.value)).toFixed(2) : "—"} C2FLR
              </span>
            </span>
          </div>

          {/* Quick pick row */}
          <div className="grid grid-cols-3 sm:flex gap-1.5 mb-2">
            {QUICK_BETS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => { if (!isProcessing) { setBetAmount(opt.value); playClickSound(); } }}
                disabled={isProcessing}
                className="flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150"
                style={{
                  background:
                    betAmount === opt.value
                      ? "rgba(232,73,29,0.2)"
                      : "rgba(255,255,255,0.04)",
                  border:
                    betAmount === opt.value
                      ? "1px solid rgba(232,73,29,0.5)"
                      : "1px solid rgba(255,255,255,0.07)",
                  color: betAmount === opt.value ? "#e8491d" : "#64748b",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Custom input */}
          <div className="relative">
            <input
              type="number"
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              disabled={isProcessing}
              min="0.1"
              max="5"
              step="0.1"
              placeholder="0.1"
              className="w-full px-4 py-2.5 pr-20 rounded-xl text-sm font-semibold outline-none transition-colors"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: `1px solid ${betValid || !betAmount ? "rgba(255,255,255,0.1)" : "rgba(239,68,68,0.4)"}`,
                color: "#f1f5f9",
                fontFamily: "monospace",
              }}
            />
            <span
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold"
              style={{ color: "#64748b" }}
            >
              C2FLR
            </span>
          </div>
          {!betValid && betAmount && (
            <p className="text-xs mt-1" style={{ color: "#ef4444" }}>
              Bet must be between 0.1 and 5 C2FLR
            </p>
          )}
        </div>

        {/* Potential win */}
        <div
          className="flex items-center justify-between py-2 px-3 rounded-xl"
          style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}
        >
          <span className="text-xs font-medium" style={{ color: "#64748b" }}>
            Potential win
          </span>
          <span className="text-sm font-bold" style={{ color: "#22c55e" }}>
            {potentialWin} C2FLR
          </span>
        </div>

        {/* Roll button */}
        <motion.button
          whileHover={canPlay ? { scale: 1.015, y: -1 } : {}}
          whileTap={canPlay ? { scale: 0.98 } : {}}
          onClick={handlePlay}
          disabled={!canPlay}
          className={clsx(
            "w-full py-4 rounded-xl font-black text-base tracking-widest transition-all duration-300",
            !canPlay && "cursor-not-allowed"
          )}
          style={{
            background: canPlay
              ? "linear-gradient(135deg, #e8491d 0%, #ff6b35 50%, #e8491d 100%)"
              : "rgba(255,255,255,0.05)",
            backgroundSize: "200% 100%",
            color: canPlay ? "#fff" : "#4b5563",
            boxShadow: canPlay
              ? "0 8px 32px rgba(232,73,29,0.45), 0 2px 8px rgba(232,73,29,0.2)"
              : "none",
            border: canPlay ? "none" : "1px solid rgba(255,255,255,0.07)",
            textShadow: canPlay ? "0 1px 2px rgba(0,0,0,0.3)" : "none",
          }}
        >
          {buttonLabel()}
        </motion.button>
      </div>
    </div>
  );
}
