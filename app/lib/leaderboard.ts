// Scan GamePlayed events from the contract in chunks of 25 blocks
// Cache results in localStorage with 5-minute TTL

import { keccak256 } from "viem";

const sig = "GamePlayed(address,uint256,uint256,bool,uint8,bool,uint256)";
export const GAME_PLAYED_TOPIC = keccak256(
  `0x${Buffer.from(sig).toString("hex")}` as `0x${string}`
);

export interface GameEvent {
  player: string;
  gameId: bigint;
  bet: bigint;
  pickedHigh: boolean;
  roll: number;
  won: boolean;
  payout: bigint;
  txHash: string;
  blockNumber: number;
}

export interface PlayerStat {
  address: string;
  games: number;
  wins: number;
  totalWagered: bigint;
  netPnl: bigint; // positive = profit
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getCacheKey(contractAddress: string) {
  return `flare-dice-events-${contractAddress}`;
}

interface CacheEntry {
  timestamp: number;
  events: GameEvent[];
}

function loadCache(contractAddress: string): GameEvent[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(getCacheKey(contractAddress));
    if (!raw) return null;
    const entry: CacheEntry = JSON.parse(raw, (key, value) => {
      // Revive bigint fields stored as strings with "n" suffix
      if (typeof value === "string" && value.endsWith("__bigint__")) {
        return BigInt(value.replace("__bigint__", ""));
      }
      return value;
    });
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) return null;
    return entry.events;
  } catch {
    return null;
  }
}

function saveCache(contractAddress: string, events: GameEvent[]) {
  if (typeof window === "undefined") return;
  try {
    // Serialize bigints
    const entry: CacheEntry = { timestamp: Date.now(), events };
    const raw = JSON.stringify(entry, (_key, value) => {
      if (typeof value === "bigint") return value.toString() + "__bigint__";
      return value;
    });
    localStorage.setItem(getCacheKey(contractAddress), raw);
  } catch {
    // Storage full or unavailable — ignore
  }
}

function parseLog(log: {
  topics: string[];
  data: string;
  transactionHash: string;
  blockNumber: string;
}): GameEvent | null {
  try {
    const topics = log.topics;
    if (topics.length < 3) return null;

    // topics[1] = player (left-padded address, 32 bytes)
    const player = "0x" + topics[1].slice(-40);
    // topics[2] = gameId (uint256)
    const gameId = BigInt(topics[2]);

    // data = ABI-encoded: bet(uint256), pickedHigh(bool), roll(uint8), won(bool), payout(uint256)
    // Each field is 32 bytes
    const d = log.data.startsWith("0x") ? log.data.slice(2) : log.data;
    if (d.length < 5 * 64) return null;

    const bet = BigInt("0x" + d.slice(0, 64));
    const pickedHigh = BigInt("0x" + d.slice(64, 128)) !== 0n;
    const roll = Number(BigInt("0x" + d.slice(128, 192)));
    const won = BigInt("0x" + d.slice(192, 256)) !== 0n;
    const payout = BigInt("0x" + d.slice(256, 320));

    return {
      player: player.toLowerCase(),
      gameId,
      bet,
      pickedHigh,
      roll,
      won,
      payout,
      txHash: log.transactionHash,
      blockNumber: parseInt(log.blockNumber, 16),
    };
  } catch {
    return null;
  }
}

async function rpcCall(
  rpcUrl: string,
  method: string,
  params: unknown[]
): Promise<unknown> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = (await res.json()) as { result?: unknown; error?: { message: string } };
  if (json.error) throw new Error(json.error.message);
  return json.result;
}

/**
 * Fetch last ~200 blocks of events (8 chunks × 25 blocks)
 * Returns raw GameEvent[] sorted newest-first
 */
export async function fetchRecentEvents(
  rpcUrl: string,
  contractAddress: string
): Promise<GameEvent[]> {
  const cached = loadCache(contractAddress);
  if (cached) return cached;

  // Get latest block
  const latestHex = (await rpcCall(rpcUrl, "eth_blockNumber", [])) as string;
  const latest = parseInt(latestHex, 16);

  const CHUNK = 25;
  const NUM_CHUNKS = 8;
  const start = Math.max(0, latest - CHUNK * NUM_CHUNKS);

  const allEvents: GameEvent[] = [];

  // Fetch all chunks in parallel
  const chunkPromises = [];
  for (let i = 0; i < NUM_CHUNKS; i++) {
    const fromBlock = start + i * CHUNK;
    const toBlock = Math.min(fromBlock + CHUNK - 1, latest);
    chunkPromises.push(
      rpcCall(rpcUrl, "eth_getLogs", [
        {
          address: contractAddress,
          topics: [GAME_PLAYED_TOPIC],
          fromBlock: "0x" + fromBlock.toString(16),
          toBlock: "0x" + toBlock.toString(16),
        },
      ])
    );
  }

  const results = await Promise.allSettled(chunkPromises);
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const logs = result.value as Array<{
      topics: string[];
      data: string;
      transactionHash: string;
      blockNumber: string;
    }>;
    for (const log of logs) {
      const event = parseLog(log);
      if (event) allEvents.push(event);
    }
  }

  // Sort newest-first
  allEvents.sort((a, b) => b.blockNumber - a.blockNumber);

  saveCache(contractAddress, allEvents);
  return allEvents;
}

/**
 * Build leaderboard sorted by wins desc
 */
export function buildLeaderboard(events: GameEvent[]): PlayerStat[] {
  const map = new Map<string, PlayerStat>();

  for (const e of events) {
    const addr = e.player.toLowerCase();
    let stat = map.get(addr);
    if (!stat) {
      stat = { address: addr, games: 0, wins: 0, totalWagered: 0n, netPnl: 0n };
      map.set(addr, stat);
    }
    stat.games++;
    if (e.won) stat.wins++;
    stat.totalWagered += e.bet;
    // netPnl: payout - bet (payout is 0 if lost)
    stat.netPnl += e.payout - e.bet;
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.games - a.games;
  });
}

/**
 * Filter events for a single player
 */
export function getPlayerStats(
  events: GameEvent[],
  address: string
): PlayerStat | null {
  const addr = address.toLowerCase();
  const playerEvents = events.filter((e) => e.player.toLowerCase() === addr);
  if (playerEvents.length === 0) return null;

  let wins = 0;
  let totalWagered = 0n;
  let netPnl = 0n;

  for (const e of playerEvents) {
    if (e.won) wins++;
    totalWagered += e.bet;
    netPnl += e.payout - e.bet;
  }

  return {
    address: addr,
    games: playerEvents.length,
    wins,
    totalWagered,
    netPnl,
  };
}
