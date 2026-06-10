import { expect } from "chai";
import { ethers, network } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const MIN_BET = ethers.parseEther("0.1");
const MAX_BET = ethers.parseEther("5");
const INITIAL_FUND = ethers.parseEther("50");
const RESOLVE_DELAY = 10;

// Fast-forward N blocks
async function mineBlocks(n: number) {
  await network.provider.send("hardhat_mine", ["0x" + n.toString(16)]);
}

async function deployFixture() {
  const [owner, player, other] = await ethers.getSigners();

  // Deploy mock FtsoRegistry
  const MockFtso = await ethers.getContractFactory("MockFtsoRegistry");
  const mockFtso = await MockFtso.deploy();

  // Deploy mock registry (reuse existing MockRegistry)
  const MockRegistry = await ethers.getContractFactory("MockRegistry");
  // Pass zero address for RNG — not needed by FtsoPredict
  const mockRegistry = await MockRegistry.deploy(ethers.ZeroAddress);

  // Register FtsoRegistry
  await mockRegistry.setAddress("FtsoRegistry", await mockFtso.getAddress());

  // Deploy FtsoPredict funded with 50 FLR
  const FtsoPredict = await ethers.getContractFactory("FtsoPredict");
  const predict = await FtsoPredict.deploy(await mockRegistry.getAddress(), {
    value: INITIAL_FUND,
  });

  return { predict, mockFtso, mockRegistry, owner, player, other };
}

async function deployUnderfundedFixture() {
  const [owner, player] = await ethers.getSigners();

  const MockFtso = await ethers.getContractFactory("MockFtsoRegistry");
  const mockFtso = await MockFtso.deploy();

  const MockRegistry = await ethers.getContractFactory("MockRegistry");
  const mockRegistry = await MockRegistry.deploy(ethers.ZeroAddress);
  await mockRegistry.setAddress("FtsoRegistry", await mockFtso.getAddress());

  const FtsoPredict = await ethers.getContractFactory("FtsoPredict");
  // Deploy with only 0.05 FLR — insufficient for a 0.1 FLR bet (payout = 0.19 FLR)
  const predict = await FtsoPredict.deploy(await mockRegistry.getAddress(), {
    value: ethers.parseEther("0.05"),
  });

  return { predict, mockFtso, mockRegistry, owner, player };
}

// Helper: parse PredictionPlaced event
async function parsePredictionPlaced(predict: any, receipt: any) {
  const iface = predict.interface;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics as string[], data: log.data });
      if (parsed && parsed.name === "PredictionPlaced") {
        return {
          id: parsed.args[0] as bigint,
          player: parsed.args[1] as string,
          amount: parsed.args[2] as bigint,
          bullish: parsed.args[3] as boolean,
          openPrice: parsed.args[4] as bigint,
          openDecimals: parsed.args[5] as bigint,
        };
      }
    } catch {}
  }
  throw new Error("PredictionPlaced event not found in receipt");
}

async function parsePredictionResolved(predict: any, receipt: any) {
  const iface = predict.interface;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics as string[], data: log.data });
      if (parsed && parsed.name === "PredictionResolved") {
        return {
          id: parsed.args[0] as bigint,
          player: parsed.args[1] as string,
          won: parsed.args[2] as boolean,
          closePrice: parsed.args[3] as bigint,
          payout: parsed.args[4] as bigint,
        };
      }
    } catch {}
  }
  throw new Error("PredictionResolved event not found in receipt");
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Deployment and funding
// ─────────────────────────────────────────────────────────────────────────────
describe("FtsoPredict – Deployment", function () {
  it("sets owner correctly", async function () {
    const { predict, owner } = await loadFixture(deployFixture);
    expect(await predict.owner()).to.equal(owner.address);
  });

  it("receives initial funding", async function () {
    const { predict } = await loadFixture(deployFixture);
    const balance = await ethers.provider.getBalance(await predict.getAddress());
    expect(balance).to.equal(INITIAL_FUND);
  });

  it("has correct constants", async function () {
    const { predict } = await loadFixture(deployFixture);
    expect(await predict.MIN_BET()).to.equal(MIN_BET);
    expect(await predict.MAX_BET()).to.equal(MAX_BET);
    expect(await predict.WIN_NUMERATOR()).to.equal(19n);
    expect(await predict.WIN_DENOMINATOR()).to.equal(10n);
    expect(await predict.RESOLVE_DELAY()).to.equal(10n);
  });

  it("starts with zero predictions", async function () {
    const { predict } = await loadFixture(deployFixture);
    expect(await predict.totalPredictions()).to.equal(0n);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. placeBet()
// ─────────────────────────────────────────────────────────────────────────────
describe("FtsoPredict – placeBet()", function () {
  it("reverts with BetTooSmall when bet < 0.1 FLR", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    await expect(
      predict.connect(player).placeBet(true, { value: ethers.parseEther("0.05") })
    ).to.be.revertedWithCustomError(predict, "BetTooSmall");
  });

  it("reverts with BetTooSmall when bet is zero", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    await expect(
      predict.connect(player).placeBet(false, { value: 0 })
    ).to.be.revertedWithCustomError(predict, "BetTooSmall");
  });

  it("reverts with BetTooLarge when bet > 5 FLR", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    await expect(
      predict.connect(player).placeBet(true, { value: ethers.parseEther("5.1") })
    ).to.be.revertedWithCustomError(predict, "BetTooLarge");
  });

  it("emits PredictionPlaced with correct fields", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(2000);
    const bet = ethers.parseEther("0.5");
    const tx = await predict.connect(player).placeBet(true, { value: bet });
    const receipt = await tx.wait();

    const event = await parsePredictionPlaced(predict, receipt);
    expect(event.player).to.equal(player.address);
    expect(event.id).to.equal(0n);
    expect(event.amount).to.equal(bet);
    expect(event.bullish).to.equal(true);
    expect(event.openPrice).to.equal(2000n);
  });

  it("records openPrice from FTSO at bet time", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(3500);
    const bet = ethers.parseEther("0.1");
    const tx = await predict.connect(player).placeBet(false, { value: bet });
    const receipt = await tx.wait();

    const event = await parsePredictionPlaced(predict, receipt);
    expect(event.openPrice).to.equal(3500n);
  });

  it("increments totalPredictions", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");
    await predict.connect(player).placeBet(true, { value: bet });
    await predict.connect(player).placeBet(false, { value: bet });
    expect(await predict.totalPredictions()).to.equal(2n);
  });

  it("records prediction in playerPredictions", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.2");
    await predict.connect(player).placeBet(true, { value: bet });
    await predict.connect(player).placeBet(false, { value: bet });
    const ids = await predict.getPlayerPredictions(player.address);
    expect(ids).to.deep.equal([0n, 1n]);
  });

  it("reverts with InsufficientContractBalance when underfunded", async function () {
    const { predict, player } = await loadFixture(deployUnderfundedFixture);
    await expect(
      predict.connect(player).placeBet(true, { value: MIN_BET })
    ).to.be.revertedWithCustomError(predict, "InsufficientContractBalance");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. resolveBet()
// ─────────────────────────────────────────────────────────────────────────────
describe("FtsoPredict – resolveBet()", function () {
  it("reverts TooEarlyToResolve before RESOLVE_DELAY blocks", async function () {
    const { predict, player } = await loadFixture(deployFixture);
    const bet = ethers.parseEther("0.1");
    const tx = await predict.connect(player).placeBet(true, { value: bet });
    await tx.wait();

    // Mine only 5 blocks (less than RESOLVE_DELAY=10)
    await mineBlocks(5);

    await expect(
      predict.connect(player).resolveBet(0)
    ).to.be.revertedWithCustomError(predict, "TooEarlyToResolve");
  });

  it("resolves correctly when price goes up (bullish wins)", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(2000);

    const bet = ethers.parseEther("0.5");
    const tx = await predict.connect(player).placeBet(true, { value: bet });
    await tx.wait();

    // Advance blocks
    await mineBlocks(RESOLVE_DELAY + 1);

    // Set close price higher
    await mockFtso.setPrice(2500);

    const resolveTx = await predict.connect(player).resolveBet(0);
    const receipt = await resolveTx.wait();

    const event = await parsePredictionResolved(predict, receipt);
    expect(event.won).to.equal(true);
    const expectedPayout = (bet * 19n) / 10n;
    expect(event.payout).to.equal(expectedPayout);
    expect(event.closePrice).to.equal(2500n);
  });

  it("resolves correctly when price goes down (bearish wins)", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(3000);

    const bet = ethers.parseEther("0.5");
    await (await predict.connect(player).placeBet(false, { value: bet })).wait();

    await mineBlocks(RESOLVE_DELAY + 1);

    // Set close price lower
    await mockFtso.setPrice(2000);

    const resolveTx = await predict.connect(player).resolveBet(0);
    const receipt = await resolveTx.wait();

    const event = await parsePredictionResolved(predict, receipt);
    expect(event.won).to.equal(true);
    expect(event.payout).to.equal((bet * 19n) / 10n);
  });

  it("bullish loses when price goes down", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(3000);

    const bet = ethers.parseEther("0.1");
    await (await predict.connect(player).placeBet(true, { value: bet })).wait();

    await mineBlocks(RESOLVE_DELAY + 1);

    // Price drops
    await mockFtso.setPrice(1000);

    const resolveTx = await predict.connect(player).resolveBet(0);
    const receipt = await resolveTx.wait();

    const event = await parsePredictionResolved(predict, receipt);
    expect(event.won).to.equal(false);
    expect(event.payout).to.equal(0n);
  });

  it("draw (same price) counts as bearish win (!priceWentUp = bearish wins)", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    const price = 2000;
    await mockFtso.setPrice(price);

    const bet = ethers.parseEther("0.1");
    // Bearish bet
    await (await predict.connect(player).placeBet(false, { value: bet })).wait();

    await mineBlocks(RESOLVE_DELAY + 1);

    // Same price — priceWentUp = false → bearish wins
    await mockFtso.setPrice(price);

    const resolveTx = await predict.connect(player).resolveBet(0);
    const receipt = await resolveTx.wait();

    const event = await parsePredictionResolved(predict, receipt);
    expect(event.won).to.equal(true);
  });

  it("payout = bet * 19/10 on win", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(1000);

    const bet = ethers.parseEther("1");
    await (await predict.connect(player).placeBet(true, { value: bet })).wait();

    await mineBlocks(RESOLVE_DELAY + 1);
    await mockFtso.setPrice(2000);

    const resolveTx = await predict.connect(player).resolveBet(0);
    const receipt = await resolveTx.wait();

    const event = await parsePredictionResolved(predict, receipt);
    expect(event.payout).to.equal((bet * 19n) / 10n);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. AlreadyResolved
// ─────────────────────────────────────────────────────────────────────────────
describe("FtsoPredict – AlreadyResolved", function () {
  it("can't resolve the same prediction twice", async function () {
    const { predict, player, mockFtso } = await loadFixture(deployFixture);
    await mockFtso.setPrice(1000);

    const bet = ethers.parseEther("0.1");
    await (await predict.connect(player).placeBet(true, { value: bet })).wait();

    await mineBlocks(RESOLVE_DELAY + 1);
    await mockFtso.setPrice(2000);

    await (await predict.connect(player).resolveBet(0)).wait();

    await expect(
      predict.connect(player).resolveBet(0)
    ).to.be.revertedWithCustomError(predict, "AlreadyResolved");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. fund() and withdraw() owner guards
// ─────────────────────────────────────────────────────────────────────────────
describe("FtsoPredict – fund() and withdraw()", function () {
  it("owner can fund the contract", async function () {
    const { predict, owner } = await loadFixture(deployFixture);
    const amount = ethers.parseEther("10");
    const before = await ethers.provider.getBalance(await predict.getAddress());
    await predict.connect(owner).fund({ value: amount });
    const after = await ethers.provider.getBalance(await predict.getAddress());
    expect(after).to.equal(before + amount);
  });

  it("non-owner reverts with NotOwner on fund()", async function () {
    const { predict, other } = await loadFixture(deployFixture);
    await expect(
      predict.connect(other).fund({ value: ethers.parseEther("1") })
    ).to.be.revertedWithCustomError(predict, "NotOwner");
  });

  it("owner can withdraw funds", async function () {
    const { predict, owner } = await loadFixture(deployFixture);
    const withdrawAmount = ethers.parseEther("5");
    const before = await ethers.provider.getBalance(await predict.getAddress());
    await predict.connect(owner).withdraw(withdrawAmount);
    const after = await ethers.provider.getBalance(await predict.getAddress());
    expect(after).to.equal(before - withdrawAmount);
  });

  it("non-owner reverts with NotOwner on withdraw()", async function () {
    const { predict, other } = await loadFixture(deployFixture);
    await expect(
      predict.connect(other).withdraw(ethers.parseEther("1"))
    ).to.be.revertedWithCustomError(predict, "NotOwner");
  });
});
