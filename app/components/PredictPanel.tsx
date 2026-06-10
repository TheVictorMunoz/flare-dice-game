"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  useWriteContract,
  useWaitForTransactionReceipt,
  useAccount,
  useBalance,
  useReadContract,
} from "wagmi";
import { parseEther, formatEther, decodeEventLog } from "viem";
import clsx from "clsx";
import { FTSO_PREDICT_ADDRESS, FTSO_PREDICT_ABI } from "@/lib/contracts";
import { useFtsoPrice } from "@/lib/ftso";
import { playClickSound, playWinSound, playLoseSound } from "@/lib/sounds";

const RPC_URL = "https://coston2-api.flare.network/ext/C/rpc";
const BLOCK_TIME_MS = 5000; // ~5s per block on Coston2/Flare
const RESOLVE_DELAY_BLOCKS = 10;

const QUICK_BETS = [
  { label: "0.1", value: "0.1" },
  { label: "0.5", value: "0.5" },
  { label: "1", value: "1" },
  { label: "2", value: "2" },
  { label: "MAX", value: "5" },
];

interface PendingPrediction {
  id: bigint;
  openBlock: bigint;
  openPrice: bigint;
  bullish: boolean;
  amount: bigint;
}

interface ResolvedResult {
  won: boolean;
  openPrice: bigint;
  closePrice: bigint;
  payout: bigint;
  bullish: boolean;
}

async function getBlockNumber(): Promise<number> {
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
    });
    const json = (await res.json()) as { result: string };
    return parseInt(json.result, 16);
  } catch {
    return 0;
  }
}

export function PredictPanel() {
  const { address, isConnected } = useAccount();
  const { price: ftsoPrice, loading: priceLoading } = useFtsoPrice();

  const [choice, setChoice] = useState<"up" | "down" | null>(null);
  const [betAmount, setBetAmount] = useState<string>("0.5");
  const [pending, setPending] = useState<PendingPrediction | null>(null);
  const [result, setResult] = useState<ResolvedResult | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [canResolve, setCanResolve] = useState(false);

  const { data: userBalance } = useBalance({
    address: address,
    query: { refetchInterval: 15_000 },
  });

  const {
    writeContract: writePlaceBet,
    data: placeTxHash,
    isPending: isPlacePending,
    reset: resetPlace,
  } = useWriteContract();

  const {
    writeContract: writeResolveBet,
    data: resolveTxHash,
    isPending: isResolvePending,
    reset: resetResolve,
  } = useWriteContract();

  const { data: placeReceipt, isLoading: isPlaceConfirming } =
    useWaitForTransactionReceipt({ hash: placeTxHash });

  const { data: resolveReceipt, isLoading: isResolveConfirming } =
    useWaitForTransactionReceipt({ hash: resolveTxHash });

  // Read pending prediction from contract
  const { data: predData, refetch: refetchPred } = useReadContract({
    address: FTSO_PREDICT_ADDRESS,
    abi: FTSO_PREDICT_ABI,
    functionName: "predictions",
    args: pending ? [pending.id] : [0n],
    query: { enabled: !!pending && !!FTSO_PREDICT_ADDRESS },
  });

  // Parse PredictionPlaced from place receipt
  useEffect(() => {
    if (!placeReceipt) return;
    for (const log of placeReceipt.logs) {
      if (
        !FTSO_PREDICT_ADDRESS ||
        log.address.toLowerCase() !== FTSO_PREDICT_ADDRESS.toLowerCase()
      )
        continue;
      try {
        const decoded = decodeEventLog({
          abi: FTSO_PREDICT_ABI,
          data: log.data,
          topics: log.topics,
          eventName: "PredictionPlaced",
        });
        if (decoded) {
          const args = decoded.args as {
            id: bigint;
            player: string;
            amount: bigint;
            bullish: boolean;
            openPrice: bigint;
            openDecimals: bigint;
          };
          setPending({
            id: args.id,
            openBlock: 0n, // will be read from contract
            openPrice: args.openPrice,
            bullish: args.bullish,
            amount: args.amount,
          });
          break;
        }
      } catch {
        // continue
      }
    }
  }, [placeReceipt]);

  // Once pending is set, read openBlock from contract
  useEffect(() => {
    if (!pending || pending.openBlock !== 0n) return;
    if (predData) {
      // predData is a tuple: [player, amount, bullish, openPrice, openDecimals, openBlock, ...]
      const tuple = predData as unknown as [
        string,    // player
        bigint,    // amount
        boolean,   // bullish
        bigint,    // openPrice
        bigint,    // openDecimals
        bigint,    // openBlock
        ...unknown[]
      ];
      setPending((p) => p ? { ...p, openBlock: tuple[5] } : p);
    }
  }, [predData, pending]);

  // Countdown timer polling
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!pending || pending.openBlock === 0n) return;

    const update = async () => {
      const current = await getBlockNumber();
      const targetBlock = Number(pending.openBlock) + RESOLVE_DELAY_BLOCKS;
      const blocksLeft = targetBlock - current;

      if (blocksLeft <= 0) {
        setCountdown(0);
        setCanResolve(true);
        if (pollRef.current) clearInterval(pollRef.current);
      } else {
        const secsLeft = blocksLeft * (BLOCK_TIME_MS / 1000);
        setCountdown(Math.ceil(secsLeft));
        setCanResolve(false);
      }
    };

    update();
    pollRef.current = setInterval(update, 5000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [pending]);

  // Parse PredictionResolved from resolve receipt
  useEffect(() => {
    if (!resolveReceipt) return;
    for (const log of resolveReceipt.logs) {
      if (
        !FTSO_PREDICT_ADDRESS ||
        log.address.toLowerCase() !== FTSO_PREDICT_ADDRESS.toLowerCase()
      )
        continue;
      try {
        const decoded = decodeEventLog({
          abi: FTSO_PREDICT_ABI,
          data: log.data,
          topics: log.topics,
          eventName: "PredictionResolved",
        });
        if (decoded) {
          const args = decoded.args as {
            id: bigint;
            player: string;
            won: boolean;
            closePrice: bigint;
            payout: bigint;
          };
          const openPrice = pending?.openPrice ?? 0n;
          const openDecimals = 5; // typical FTSO decimals
          const divisor = Math.pow(10, openDecimals);
          setResult({
            won: args.won,
            openPrice,
            closePrice: args.closePrice,
            payout: args.payout,
            bullish: pending?.bullish ?? true,
          });
          setResultVisible(true);
          setPending(null);
          setCountdown(null);
          setCanResolve(false);
          if (args.won) playWinSound();
          else playLoseSound();
          break;
        }
      } catch {
        // continue
      }
    }
  }, [resolveReceipt, pending]);

  // Auto-dismiss result
  useEffect(() => {
    if (!resultVisible) return;
    const timer = setTimeout(() => setResultVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [resultVisible]);

  const handlePlaceBet = useCallback(() => {
    if (!isConnected || !choice || isPlacePending || isPlaceConfirming) return;
    const betWei = parseEther(betAmount || "0");
    const minBet = parseEther("0.1");
    const maxBet = parseEther("5");
    if (betWei < minBet || betWei > maxBet) return;

    playClickSound();
    writePlaceBet({
      address: FTSO_PREDICT_ADDRESS,
      abi: FTSO_PREDICT_ABI,
      functionName: "placeBet",
      args: [choice === "up"],
      value: betWei,
    });
  }, [isConnected, choice, isPlacePending, isPlaceConfirming, betAmount, writePlaceBet]);

  const handleResolve = useCallback(() => {
    if (!pending || isResolvePending || isResolveConfirming) return;
    playClickSound();
    writeResolveBet({
      address: FTSO_PREDICT_ADDRESS,
      abi: FTSO_PREDICT_ABI,
      functionName: "resolveBet",
      args: [pending.id],
    });
  }, [pending, isResolvePending, isResolveConfirming, writeResolveBet]);

  const handleReset = () => {
    resetPlace();
    resetResolve();
    setPending(null);
    setResult(null);
    setResultVisible(false);
    setCountdown(null);
    setCanResolve(false);
    setChoice(null);
  };

  const betNum = parseFloat(betAmount || "0");
  const betValid = betNum >= 0.1 && betNum <= 5;
  const isProcessing =
    isPlacePending || isPlaceConfirming || isResolvePending || isResolveConfirming;

  const formatPrice = (raw: bigint, decimals = 5): string => {
    const num = Number(raw) / Math.pow(10, decimals);
    return `$${num.toFixed(5)}`;
  };

  if (!FTSO_PREDICT_ADDRESS) {
    return (
      <div
        className="rounded-2xl p-8 text-center w-full"
        style={{
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="text-3xl mb-3">📈</div>
        <p className="text-sm font-medium" style={{ color: "#64748b" }}>
          Coming soon — deploy FtsoPredict contract
        </p>
        <p className="text-xs mt-2" style={{ color: "#475569" }}>
          Run{" "}
          <code
            className="px-1.5 py-0.5 rounded text-xs"
            style={{ background: "rgba(255,255,255,0.06)", color: "#e8491d" }}
          >
            npx hardhat run scripts/deployFtsoPredict.ts --network coston2
          </code>
        </p>
      </div>
    );
  }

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
      {/* Price header */}
      <div
        className="px-6 py-5 text-center border-b"
        style={{ borderColor: "rgba(255,255,255,0.06)" }}
      >
        <p className="text-xs font-semibold tracking-widest uppercase mb-2" style={{ color: "#475569" }}>
          FLR / USD (FTSO)
        </p>
        <div className="text-4xl font-black" style={{ color: "#f1f5f9" }}>
          {priceLoading || !ftsoPrice ? (
            <span className="shimmer rounded px-8 py-1" style={{ color: "transparent" }}>
              $0.0000
            </span>
          ) : (
            `$${ftsoPrice}`
          )}
        </div>
        <p className="text-xs mt-1" style={{ color: "#64748b" }}>
          Price in ~{RESOLVE_DELAY_BLOCKS * 5}s
        </p>
      </div>

      <div className="px-5 pb-5 pt-4 space-y-4">
        {/* Result banner */}
        <AnimatePresence>
          {result && resultVisible && (
            <motion.div
              key="predict-result"
              initial={{ opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -8 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className={clsx("rounded-xl p-4 text-center", result.won ? "flash-win" : "flash-lose")}
              style={{
                background: result.won ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
                border: `1px solid ${result.won ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
              }}
            >
              {result.won ? (
                <>
                  <div className="text-3xl font-black mb-1" style={{ color: "#22c55e" }}>
                    YOU WIN!
                  </div>
                  <div className="text-sm font-bold mb-2" style={{ color: "#86efac" }}>
                    +{parseFloat(formatEther(result.payout)).toFixed(4)} C2FLR
                  </div>
                </>
              ) : (
                <div className="text-2xl font-black mb-2" style={{ color: "#ef4444" }}>
                  WRONG CALL
                </div>
              )}
              <div className="text-xs space-y-1" style={{ color: "#64748b" }}>
                <div>
                  Open: <span style={{ color: "#94a3b8" }}>{formatPrice(result.openPrice)}</span>
                </div>
                <div>
                  Close:{" "}
                  <span
                    style={{
                      color: result.closePrice >= result.openPrice ? "#22c55e" : "#ef4444",
                    }}
                  >
                    {formatPrice(result.closePrice)}{" "}
                    {result.closePrice >= result.openPrice ? "▲" : "▼"}
                  </span>
                </div>
              </div>
              <button
                onClick={handleReset}
                className="mt-3 text-xs px-3 py-1.5 rounded-full transition-all"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  color: "#94a3b8",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                Predict again
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pending prediction countdown */}
        {pending && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl p-4 text-center"
            style={{
              background: "rgba(232,73,29,0.06)",
              border: "1px solid rgba(232,73,29,0.2)",
            }}
          >
            <p className="text-xs font-semibold mb-1" style={{ color: "#e8491d" }}>
              Prediction placed — {pending.bullish ? "📈 UP" : "📉 DOWN"}
            </p>
            <p className="text-xs" style={{ color: "#64748b" }}>
              Open price: {formatPrice(pending.openPrice)}
            </p>
            {countdown !== null && countdown > 0 && (
              <p className="text-sm font-bold mt-2" style={{ color: "#94a3b8" }}>
                Resolves in ~{countdown}s
              </p>
            )}
            {canResolve && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleResolve}
                disabled={isResolvePending || isResolveConfirming}
                className="mt-3 w-full py-2.5 rounded-xl font-black text-sm tracking-widest transition-all"
                style={{
                  background: isResolvePending || isResolveConfirming
                    ? "rgba(255,255,255,0.05)"
                    : "linear-gradient(135deg, #e8491d 0%, #ff6b35 100%)",
                  color: isResolvePending || isResolveConfirming ? "#4b5563" : "#fff",
                  boxShadow:
                    isResolvePending || isResolveConfirming
                      ? "none"
                      : "0 4px 16px rgba(232,73,29,0.4)",
                }}
              >
                {isResolvePending
                  ? "Confirm in wallet..."
                  : isResolveConfirming
                  ? "Resolving..."
                  : "RESOLVE NOW"}
              </motion.button>
            )}
            {isPlaceConfirming && !pending.openBlock && (
              <p className="text-xs mt-2" style={{ color: "#475569" }}>
                Confirming transaction...
              </p>
            )}
          </motion.div>
        )}

        {/* Direction choice — only show when no pending */}
        {!pending && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {(["down", "up"] as const).map((c) => {
                const isSelected = choice === c;
                const isUp = c === "up";
                return (
                  <motion.button
                    key={c}
                    whileHover={{ scale: isProcessing ? 1 : 1.02 }}
                    whileTap={{ scale: isProcessing ? 1 : 0.97 }}
                    onClick={() => {
                      if (!isProcessing) {
                        setChoice(c);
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
                        ? isUp
                          ? "linear-gradient(135deg, rgba(34,197,94,0.2), rgba(34,197,94,0.1))"
                          : "linear-gradient(135deg, rgba(239,68,68,0.2), rgba(239,68,68,0.1))"
                        : "rgba(255,255,255,0.04)",
                      border: isSelected
                        ? `2px solid ${isUp ? "rgba(34,197,94,0.6)" : "rgba(239,68,68,0.6)"}`
                        : "2px solid rgba(255,255,255,0.08)",
                      boxShadow: isSelected
                        ? `0 0 24px ${isUp ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`
                        : "none",
                      color: isSelected ? "#f1f5f9" : "#94a3b8",
                    }}
                  >
                    <span className="text-2xl">{isUp ? "📈" : "📉"}</span>
                    <span
                      className="font-black text-base tracking-wide"
                      style={{
                        color: isSelected
                          ? isUp
                            ? "#22c55e"
                            : "#ef4444"
                          : "#64748b",
                      }}
                    >
                      {isUp ? "UP ▲" : "DOWN ▼"}
                    </span>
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
                    {userBalance
                      ? parseFloat(formatEther(userBalance.value)).toFixed(2)
                      : "—"}{" "}
                    C2FLR
                  </span>
                </span>
              </div>

              {/* Quick pick */}
              <div className="grid grid-cols-5 sm:flex gap-1.5 mb-2">
                {QUICK_BETS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      if (!isProcessing) {
                        setBetAmount(opt.value);
                        playClickSound();
                      }
                    }}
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
              style={{
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.05)",
              }}
            >
              <span className="text-xs font-medium" style={{ color: "#64748b" }}>
                Potential win
              </span>
              <span className="text-sm font-bold" style={{ color: "#22c55e" }}>
                {betValid ? (betNum * 1.9).toFixed(4) : "—"} C2FLR
              </span>
            </div>

            {/* Place Bet button */}
            <motion.button
              whileHover={
                isConnected && choice && betValid && !isProcessing
                  ? { scale: 1.015, y: -1 }
                  : {}
              }
              whileTap={
                isConnected && choice && betValid && !isProcessing ? { scale: 0.98 } : {}
              }
              onClick={handlePlaceBet}
              disabled={!isConnected || !choice || !betValid || isProcessing}
              className={clsx(
                "w-full py-4 rounded-xl font-black text-base tracking-widest transition-all duration-300",
                (!isConnected || !choice || !betValid || isProcessing) &&
                  "cursor-not-allowed"
              )}
              style={{
                background:
                  isConnected && choice && betValid && !isProcessing
                    ? "linear-gradient(135deg, #e8491d 0%, #ff6b35 50%, #e8491d 100%)"
                    : "rgba(255,255,255,0.05)",
                backgroundSize: "200% 100%",
                color:
                  isConnected && choice && betValid && !isProcessing
                    ? "#fff"
                    : "#4b5563",
                boxShadow:
                  isConnected && choice && betValid && !isProcessing
                    ? "0 8px 32px rgba(232,73,29,0.45)"
                    : "none",
                border:
                  isConnected && choice && betValid && !isProcessing
                    ? "none"
                    : "1px solid rgba(255,255,255,0.07)",
              }}
            >
              {isPlacePending
                ? "Confirm in wallet..."
                : isPlaceConfirming
                ? "Placing bet on-chain..."
                : !isConnected
                ? "Connect wallet to predict"
                : !choice
                ? "Pick UP or DOWN first"
                : !betValid
                ? "Invalid bet amount"
                : "📈  PLACE BET  📈"}
            </motion.button>
          </>
        )}
      </div>
    </div>
  );
}
