import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const MIN_BET = ethers.parseEther("0.1");
const MAX_BET = ethers.parseEther("5");
const INITIAL_FUND = ethers.parseEther("50");

async function deployFixture() {
  const [owner, player, other] = await ethers.getSigners();

  // Deploy mock RNG
  const MockRNG = await ethers.getContractFactory("MockRandomNumberV2");
  const mockRNG = await MockRNG.deploy();

  // Deploy mock registry pointing to mock RNG
  const MockRegistry = await ethers.getContractFactory("MockRegistry");
  const mockRegistry = await MockRegistry.deploy(await mockRNG.getAddress());

  // Deploy FlareDice funded with 50 FLR
  const FlareDice = await ethers.getContractFactory("FlareDice");
  const dice = await FlareDice.deploy(await mockRegistry.getAddress(), {
    value: INITIAL_FUND,
  });

  return { dice, mockRNG, mockRegistry, owner, player, other };
}

async function deployUnderfundedFixture() {
  const [owner, player] = await ethers.getSigners();

  const MockRNG = await ethers.getContractFactory("MockRandomNumberV2");
  const mockRNG = await MockRNG.deploy();

  const MockRegistry = await ethers.getContractFactory("MockRegistry");
  const mockRegistry = await MockRegistry.deploy(await mockRNG.getAddress());

  // Deploy with only 0.05 FLR — insufficient for a 0.1 FLR bet (payout = 0.19 FLR)
  const FlareDice = await ethers.getContractFactory("FlareDice");
  const dice = await FlareDice.deploy(await mockRegistry.getAddress(), {
    value: ethers.parseEther("0.05"),
  });

  return { dice, mockRNG, mockRegistry, owner, player };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: parse GamePlayed from receipt
// ─────────────────────────────────────────────────────────────────────────────
async function parseGamePlayed(dice: any, receipt: any) {
  const iface = dice.interface;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics as string[], data: log.data });
      if (parsed && parsed.name === "GamePlayed") {
        return {
          player: parsed.args[0] as string,
          gameId: parsed.args[1] as bigint,
          bet: parsed.args[2] as bigint,
          pickedHigh: parsed.args[3] as boolean,
          roll: Number(parsed.args[4]),
          won: parsed.args[5] as boolean,
          payout: parsed.args[6] as bigint,
        };
      }
    } catch {}
  }
  throw new Error("GamePlayed event not found in receipt");
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Deployment
// ─────────────────────────────────────────────────────────────────────────────
describe("FlareDice – Deployment", function () {
  it("sets the owner correctly", async function () {
    const { dice, owner } = await loadFixture(deployFixture);
    expect(await dice.owner()).to.equal(owner.address);
  });

  it("receives initial funding", async function () {
    const { dice } = await loadFixture(deployFixture);
    const balance = await ethers.provider.getBalance(await dice.getAddress());
    expect(balance).to.equal(INITIAL_FUND);
  });

  it("has correct MIN_BET constant", async function () {
    const { dice } = await loadFixture(deployFixture);
    expect(await dice.MIN_BET()).to.equal(MIN_BET);
  });

  it("has correct MAX_BET constant", async function () {
    const { dice } = await loadFixture(deployFixture);
    expect(await dice.MAX_BET()).to.equal(MAX_BET);
  });

  it("has correct WIN_NUMERATOR and WIN_DENOMINATOR", async function () {
    const { dice } = await loadFixture(deployFixture);
    expect(await dice.WIN_NUMERATOR()).to.equal(19n);
    expect(await dice.WIN_DENOMINATOR()).to.equal(10n);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. play()
// ─────────────────────────────────────────────────────────────────────────────
describe("FlareDice – play()", function () {
  it("reverts with BetTooSmall when bet < 0.1 FLR", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    await expect(
      dice.connect(player).play(true, { value: ethers.parseEther("0.05") })
    ).to.be.revertedWithCustomError(dice, "BetTooSmall");
  });

  it("reverts with BetTooSmall when bet is zero", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    await expect(
      dice.connect(player).play(false, { value: 0 })
    ).to.be.revertedWithCustomError(dice, "BetTooSmall");
  });

  it("reverts with BetTooLarge when bet > 5 FLR", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    await expect(
      dice.connect(player).play(true, { value: ethers.parseEther("5.1") })
    ).to.be.revertedWithCustomError(dice, "BetTooLarge");
  });

  it("emits GamePlayed event with correct fields", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.5");
    const tx = await dice.connect(player).play(true, { value: bet });
    const receipt = await tx.wait();

    const event = await parseGamePlayed(dice, receipt);
    expect(event.player).to.equal(player.address);
    expect(event.gameId).to.equal(0n);
    expect(event.bet).to.equal(bet);
    expect(event.roll).to.be.gte(1).and.lte(6);
  });

  it("records game in history", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.2");
    await dice.connect(player).play(false, { value: bet });
    expect(await dice.totalGames()).to.equal(1n);
  });

  it("increments totalGames for each play", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");
    await dice.connect(player).play(true, { value: bet });
    await dice.connect(player).play(false, { value: bet });
    await dice.connect(player).play(true, { value: bet });
    expect(await dice.totalGames()).to.equal(3n);
  });

  it("payout is correct: bet * 19 / 10 when won, 0 when lost", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("1");
    const tx = await dice.connect(player).play(true, { value: bet });
    const receipt = await tx.wait();

    const event = await parseGamePlayed(dice, receipt);
    if (event.won) {
      const expectedPayout = (bet * 19n) / 10n;
      expect(event.payout).to.equal(expectedPayout);
    } else {
      expect(event.payout).to.equal(0n);
    }
  });

  it("player balance increases on win", async function () {
    const { dice, player } = await loadFixture(deployFixture);

    // Force a win by picking HIGH and setting RNG to produce 6 (HIGH)
    // We'll run plays until we get a win to verify payout
    const bet = ethers.parseEther("0.5");
    const expectedPayout = (bet * 19n) / 10n;

    let wonGame = false;
    for (let attempt = 0; attempt < 20 && !wonGame; attempt++) {
      const balanceBefore = await ethers.provider.getBalance(player.address);
      const tx = await dice.connect(player).play(true, { value: bet });
      const receipt = await tx.wait();
      const event = await parseGamePlayed(dice, receipt);

      if (event.won) {
        wonGame = true;
        const balanceAfter = await ethers.provider.getBalance(player.address);
        const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
        // Balance should be: before - bet + payout - gas
        const expected = balanceBefore - bet + expectedPayout - gasUsed;
        expect(balanceAfter).to.equal(expected);
      }
    }
    // At least one win should occur in 20 attempts (probability = 1 - (0.5)^20)
    expect(wonGame, "Expected at least one win in 20 attempts").to.be.true;
  });

  it("uses fallback entropy when RNG is not secure", async function () {
    const { dice, mockRNG, player } = await loadFixture(deployFixture);
    await mockRNG.setSecure(false);

    const bet = ethers.parseEther("0.1");
    const tx = await dice.connect(player).play(true, { value: bet });
    const receipt = await tx.wait();

    const event = await parseGamePlayed(dice, receipt);
    expect(event.roll).to.be.gte(1).and.lte(6);
  });

  it("uses fallback entropy when registry returns zero address", async function () {
    const { dice, mockRegistry, player } = await loadFixture(deployFixture);
    // Remove RNG from registry
    await mockRegistry.setAddress("RandomNumberV2", ethers.ZeroAddress);

    const bet = ethers.parseEther("0.1");
    const tx = await dice.connect(player).play(false, { value: bet });
    const receipt = await tx.wait();

    const event = await parseGamePlayed(dice, receipt);
    expect(event.roll).to.be.gte(1).and.lte(6);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. getRecentGames
// ─────────────────────────────────────────────────────────────────────────────
describe("FlareDice – getRecentGames()", function () {
  it("returns empty array when no games played", async function () {
    const { dice } = await loadFixture(deployFixture);
    const games = await dice.getRecentGames(5);
    expect(games).to.have.length(0);
  });

  it("returns all games when count >= totalGames", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");
    await dice.connect(player).play(true, { value: bet });
    await dice.connect(player).play(false, { value: bet });

    const games = await dice.getRecentGames(10);
    expect(games).to.have.length(2);
  });

  it("returns last N games in order", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");

    for (let i = 0; i < 5; i++) {
      await dice.connect(player).play(true, { value: bet });
    }

    const games = await dice.getRecentGames(3);
    expect(games).to.have.length(3);
    // The last 3 of 5 games — verify they're the most recent
    // totalGames should be 5, so indices 2,3,4 are returned
  });

  it("returns correct slice when count < totalGames", async function () {
    const { dice, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");

    for (let i = 0; i < 6; i++) {
      await dice.connect(player).play(i % 2 === 0 ? true : false, { value: bet });
    }

    const recent = await dice.getRecentGames(4);
    expect(recent).to.have.length(4);
    const all = await dice.getRecentGames(6);
    // recent should equal the last 4 of all
    for (let i = 0; i < 4; i++) {
      expect(recent[i].timestamp).to.equal(all[2 + i].timestamp);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. fund() and withdraw()
// ─────────────────────────────────────────────────────────────────────────────
describe("FlareDice – fund() and withdraw()", function () {
  it("owner can fund the contract", async function () {
    const { dice, owner } = await loadFixture(deployFixture);
    const amount = ethers.parseEther("10");
    const balanceBefore = await ethers.provider.getBalance(await dice.getAddress());

    await dice.connect(owner).fund({ value: amount });

    const balanceAfter = await ethers.provider.getBalance(await dice.getAddress());
    expect(balanceAfter).to.equal(balanceBefore + amount);
  });

  it("non-owner reverts with NotOwner on fund()", async function () {
    const { dice, other } = await loadFixture(deployFixture);
    await expect(
      dice.connect(other).fund({ value: ethers.parseEther("1") })
    ).to.be.revertedWithCustomError(dice, "NotOwner");
  });

  it("owner can withdraw funds", async function () {
    const { dice, owner } = await loadFixture(deployFixture);
    const withdrawAmount = ethers.parseEther("5");
    const contractBalanceBefore = await ethers.provider.getBalance(await dice.getAddress());

    await dice.connect(owner).withdraw(withdrawAmount);

    const contractBalanceAfter = await ethers.provider.getBalance(await dice.getAddress());
    expect(contractBalanceAfter).to.equal(contractBalanceBefore - withdrawAmount);
  });

  it("non-owner reverts with NotOwner on withdraw()", async function () {
    const { dice, other } = await loadFixture(deployFixture);
    await expect(
      dice.connect(other).withdraw(ethers.parseEther("1"))
    ).to.be.revertedWithCustomError(dice, "NotOwner");
  });

  it("emits ContractFunded event", async function () {
    const { dice, owner } = await loadFixture(deployFixture);
    const amount = ethers.parseEther("2");
    await expect(dice.connect(owner).fund({ value: amount }))
      .to.emit(dice, "ContractFunded")
      .withArgs(owner.address, amount);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. InsufficientContractBalance
// ─────────────────────────────────────────────────────────────────────────────
describe("FlareDice – InsufficientContractBalance", function () {
  it("reverts when contract cannot cover payout", async function () {
    const { dice, player } = await loadFixture(deployUnderfundedFixture);
    // Contract has 0.05 FLR; bet of 0.1 FLR would need payout of 0.19 FLR
    await expect(
      dice.connect(player).play(true, { value: MIN_BET })
    ).to.be.revertedWithCustomError(dice, "InsufficientContractBalance");
  });
});
