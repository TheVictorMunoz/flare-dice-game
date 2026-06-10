"use client";

import { useState, useEffect } from "react";
import { useReadContract } from "wagmi";
import { REGISTRY_ADDRESS, REGISTRY_ABI } from "./contracts";

// FLR/USD feed ID bytes21: 0x01464c522f55534400000000000000000000000000
export const FLR_USD_FEED_ID =
  "0x01464c522f55534400000000000000000000000000" as `0x${string}`;

export const FTSO_V2_ABI = [
  {
    type: "function",
    name: "getFeedById",
    inputs: [{ name: "_feedId", type: "bytes21" }],
    outputs: [
      { name: "value", type: "uint256" },
      { name: "decimals", type: "int8" },
      { name: "timestamp", type: "uint64" },
    ],
    stateMutability: "view",
  },
] as const;

export function useFtsoPrice(): { price: string | null; loading: boolean } {
  const [price, setPrice] = useState<string | null>(null);
  const [ftsoAddress, setFtsoAddress] = useState<`0x${string}` | undefined>(
    undefined
  );

  // Step 1: Get FtsoV2 address from registry
  const { data: ftsoAddr, isSuccess: registrySuccess } = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "getContractAddressByName",
    args: ["FtsoV2"],
  });

  useEffect(() => {
    if (registrySuccess && ftsoAddr) {
      setFtsoAddress(ftsoAddr as `0x${string}`);
    }
  }, [ftsoAddr, registrySuccess]);

  // Step 2: Read FLR/USD price from FtsoV2
  const {
    data: feedData,
    isLoading,
    refetch,
  } = useReadContract({
    address: ftsoAddress,
    abi: FTSO_V2_ABI,
    functionName: "getFeedById",
    args: [FLR_USD_FEED_ID],
    query: {
      enabled: !!ftsoAddress,
      refetchInterval: 30_000,
    },
  });

  useEffect(() => {
    if (feedData) {
      const [rawValue, decimals] = feedData as [bigint, number, bigint];
      // value / 10^decimals gives the actual price
      const divisor = Math.pow(10, Math.abs(Number(decimals)));
      const priceNum = Number(rawValue) / divisor;
      setPrice(priceNum.toFixed(4));
    }
  }, [feedData]);

  // Refetch every 30s manually as a backup
  useEffect(() => {
    if (!ftsoAddress) return;
    const interval = setInterval(() => {
      refetch();
    }, 30_000);
    return () => clearInterval(interval);
  }, [ftsoAddress, refetch]);

  return {
    price,
    loading: isLoading && !price,
  };
}
