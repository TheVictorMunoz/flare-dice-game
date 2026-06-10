# Flare Dice

A production-ready, provably fair HIGH/LOW dice game built on the **Flare Network**.

- **Smart contract**: Hardhat + Solidity 0.8.20 deployed on Coston2 testnet (or Flare mainnet)
- **Randomness**: Flare native `RandomNumberV2` contract with secure fallback
- **Price feed**: Flare FTSO v2 — live FLR/USD price in the header
- **Frontend**: Next.js 14 + wagmi v2 + RainbowKit + Framer Motion

---

## Game Rules

| | |
|---|---|
| **Pick** | HIGH (roll 4–6) or LOW (roll 1–3) |
| **Odds** | 50 / 50 |
| **Min bet** | 0.1 FLR / C2FLR |
| **Max bet** | 5 FLR / C2FLR |
| **Win payout** | 1.9× the bet (5% house edge) |

---

## Directory Structure

```
flare-dice/
  contract/       Hardhat project — FlareDice.sol + tests
  app/            Next.js 14 frontend
  README.md
```

---

## 1 — Run Contract Tests

```bash
cd contract
npm install
npm test
```

All 25 tests should pass, covering:
- Deployment, constants, ownership
- `play()` — min/max bet validation, GamePlayed event, payout math
- `getRecentGames()` — slice correctness
- `fund()` / `withdraw()` — owner-only access
- `InsufficientContractBalance` — edge case

---

## 2 — Deploy to Coston2 Testnet

### Get testnet C2FLR

Visit the [Coston2 faucet](https://faucet.flare.network/) and request C2FLR.

### Configure environment

```bash
cd contract
cp .env.example .env
# Edit .env and set your private key:
# PRIVATE_KEY=0xabc123...
```

### Deploy

```bash
npm run deploy:coston2
```

The deploy script will:
1. Deploy `FlareDice` with the Coston2 Flare Registry (`0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019`)
2. Fund the contract with **100 C2FLR** from the deployer
3. Print the deployed address and the env line to copy

Example output:
```
============================================================
Deploying FlareDice contract
============================================================
Network:   coston2 (chainId: 114)
Deployer:  0xYourAddress
Balance:   150.0 C2FLR
Registry:  0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019
Funding:   100.0 FLR
------------------------------------------------------------
Deploying...
============================================================
✓ FlareDice deployed to: 0xDeployedAddress
============================================================

Add this to your frontend .env:
NEXT_PUBLIC_CONTRACT_ADDRESS=0xDeployedAddress
```

### Deploy to Flare Mainnet

```bash
npm run deploy:flare
```

---

## 3 — Set Up Frontend .env

```bash
cd app
cp .env.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_CONTRACT_ADDRESS=0xYourDeployedContractAddress
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_wc_project_id
```

Get a free WalletConnect Project ID at [cloud.walletconnect.com](https://cloud.walletconnect.com/).

---

## 4 — Run Dev Server

```bash
cd app
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## 5 — Build for Production

```bash
cd app
npm run build
npm start
```

---

## Contract Architecture

```
FlareDice
├── play(bool pickHigh) payable    ← main game function
├── getRecentGames(uint256 count)  ← last N games
├── totalGames()                   ← total games played
├── fund() payable onlyOwner       ← add liquidity
└── withdraw(uint256) onlyOwner    ← remove liquidity

Randomness:
  1. registry.getContractAddressByName("RandomNumberV2")
  2. IRandomNumberV2.getRandomNumber() → (seed, isSecure, timestamp)
  3. If not secure → fallback to keccak256(blockhash + timestamp + prevrandao)
  4. Mix: keccak256(seed, msg.sender, nonce++)
  5. Roll = (mixed % 6) + 1
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Smart Contract | Solidity 0.8.20, Hardhat 2.22 |
| Testing | Mocha + Chai + Hardhat fixtures |
| Frontend | Next.js 14 (App Router) |
| Web3 | wagmi v2 + viem v2 |
| Wallet | RainbowKit v2 |
| Animations | Framer Motion v11 |
| Styling | Tailwind CSS v3 |
| Price Feed | Flare FTSO v2 |
| Randomness | Flare RandomNumberV2 |

---

## Network Details

| | Coston2 (Testnet) | Flare (Mainnet) |
|---|---|---|
| Chain ID | 114 | 14 |
| Symbol | C2FLR | FLR |
| RPC | `https://coston2-api.flare.network/ext/C/rpc` | `https://flare-api.flare.network/ext/C/rpc` |
| Explorer | `https://coston2-explorer.flare.network` | `https://flare-explorer.flare.network` |
| Registry | `0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019` | `0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019` |
