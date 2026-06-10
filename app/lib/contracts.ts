import { type Address } from "viem";

export const FLARE_DICE_ADDRESS = process.env
  .NEXT_PUBLIC_CONTRACT_ADDRESS as Address;

export const FTSO_PREDICT_ADDRESS = (process.env
  .NEXT_PUBLIC_FTSO_PREDICT_ADDRESS || "") as Address;

export const REGISTRY_ADDRESS: Address =
  "0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019";

// ─── FlareDice ABI ────────────────────────────────────────────────────────────
export const FLARE_DICE_ABI = [
  // Constructor
  {
    type: "constructor",
    inputs: [{ name: "_registry", type: "address" }],
    stateMutability: "payable",
  },

  // Constants
  {
    type: "function",
    name: "MIN_BET",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "MAX_BET",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "WIN_NUMERATOR",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "WIN_DENOMINATOR",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },

  // State vars
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "registry",
    inputs: [],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },

  // Core game
  {
    type: "function",
    name: "play",
    inputs: [{ name: "pickHigh", type: "bool" }],
    outputs: [],
    stateMutability: "payable",
  },

  // View functions
  {
    type: "function",
    name: "getRecentGames",
    inputs: [{ name: "count", type: "uint256" }],
    outputs: [
      {
        type: "tuple[]",
        components: [
          { name: "player", type: "address" },
          { name: "bet", type: "uint256" },
          { name: "pickedHigh", type: "bool" },
          { name: "roll", type: "uint8" },
          { name: "won", type: "bool" },
          { name: "payout", type: "uint256" },
          { name: "timestamp", type: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "totalGames",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "gameHistory",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "player", type: "address" },
      { name: "bet", type: "uint256" },
      { name: "pickedHigh", type: "bool" },
      { name: "roll", type: "uint8" },
      { name: "won", type: "bool" },
      { name: "payout", type: "uint256" },
      { name: "timestamp", type: "uint256" },
    ],
    stateMutability: "view",
  },

  // Owner functions
  {
    type: "function",
    name: "fund",
    inputs: [],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "withdraw",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },

  // Events
  {
    type: "event",
    name: "GamePlayed",
    inputs: [
      { name: "player", type: "address", indexed: true },
      { name: "gameId", type: "uint256", indexed: true },
      { name: "bet", type: "uint256", indexed: false },
      { name: "pickedHigh", type: "bool", indexed: false },
      { name: "roll", type: "uint8", indexed: false },
      { name: "won", type: "bool", indexed: false },
      { name: "payout", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ContractFunded",
    inputs: [
      { name: "funder", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },

  // Custom errors
  { type: "error", name: "BetTooSmall", inputs: [] },
  { type: "error", name: "BetTooLarge", inputs: [] },
  { type: "error", name: "InsufficientContractBalance", inputs: [] },
  { type: "error", name: "TransferFailed", inputs: [] },
  { type: "error", name: "NotOwner", inputs: [] },
] as const;

// ─── FtsoPredict ABI ──────────────────────────────────────────────────────────
export const FTSO_PREDICT_ABI = [
  // Constructor
  {
    type: "constructor",
    inputs: [{ name: "_registry", type: "address" }],
    stateMutability: "payable",
  },
  // Constants
  { type: "function", name: "MIN_BET", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { type: "function", name: "MAX_BET", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { type: "function", name: "WIN_NUMERATOR", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { type: "function", name: "WIN_DENOMINATOR", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { type: "function", name: "RESOLVE_DELAY", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  // State vars
  { type: "function", name: "owner", inputs: [], outputs: [{ type: "address" }], stateMutability: "view" },
  { type: "function", name: "totalPredictions", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
  // predictions array accessor
  {
    type: "function",
    name: "predictions",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "player", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "bullish", type: "bool" },
      { name: "openPrice", type: "uint256" },
      { name: "openDecimals", type: "uint256" },
      { name: "openBlock", type: "uint256" },
      { name: "resolved", type: "bool" },
      { name: "won", type: "bool" },
      { name: "payout", type: "uint256" },
      { name: "closePrice", type: "uint256" },
      { name: "timestamp", type: "uint256" },
    ],
    stateMutability: "view",
  },
  // Core
  {
    type: "function",
    name: "placeBet",
    inputs: [{ name: "bullish", type: "bool" }],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "resolveBet",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "getPlayerPredictions",
    inputs: [{ name: "player", type: "address" }],
    outputs: [{ type: "uint256[]" }],
    stateMutability: "view",
  },
  // Owner
  { type: "function", name: "fund", inputs: [], outputs: [], stateMutability: "payable" },
  {
    type: "function",
    name: "withdraw",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  // Events
  {
    type: "event",
    name: "PredictionPlaced",
    inputs: [
      { name: "id", type: "uint256", indexed: true },
      { name: "player", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "bullish", type: "bool", indexed: false },
      { name: "openPrice", type: "uint256", indexed: false },
      { name: "openDecimals", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PredictionResolved",
    inputs: [
      { name: "id", type: "uint256", indexed: true },
      { name: "player", type: "address", indexed: true },
      { name: "won", type: "bool", indexed: false },
      { name: "closePrice", type: "uint256", indexed: false },
      { name: "payout", type: "uint256", indexed: false },
    ],
  },
  // Errors
  { type: "error", name: "BetTooSmall", inputs: [] },
  { type: "error", name: "BetTooLarge", inputs: [] },
  { type: "error", name: "TooEarlyToResolve", inputs: [] },
  { type: "error", name: "AlreadyResolved", inputs: [] },
  { type: "error", name: "InsufficientContractBalance", inputs: [] },
  { type: "error", name: "TransferFailed", inputs: [] },
  { type: "error", name: "PriceFeedUnavailable", inputs: [] },
  { type: "error", name: "NotOwner", inputs: [] },
] as const;

// ─── Registry ABI ─────────────────────────────────────────────────────────────
export const REGISTRY_ABI = [
  {
    type: "function",
    name: "getContractAddressByName",
    inputs: [{ name: "_name", type: "string" }],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },
] as const;
