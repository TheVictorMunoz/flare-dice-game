import { ethers } from "hardhat";

const FLARE_REGISTRY_COSTON2 = "0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019";
const FLARE_REGISTRY_MAINNET = "0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019";
const FUND_AMOUNT = ethers.parseEther("8");

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("=".repeat(60));
  console.log("Deploying FtsoPredict contract");
  console.log("=".repeat(60));
  console.log(`Network:   ${network.name} (chainId: ${network.chainId})`);
  console.log(`Deployer:  ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Balance:   ${ethers.formatEther(balance)} FLR`);

  if (balance < FUND_AMOUNT) {
    throw new Error(
      `Insufficient balance. Need at least ${ethers.formatEther(FUND_AMOUNT)} FLR to fund the contract.`
    );
  }

  const registryAddress =
    network.chainId === 14n ? FLARE_REGISTRY_MAINNET : FLARE_REGISTRY_COSTON2;

  console.log(`Registry:  ${registryAddress}`);
  console.log(`Funding:   ${ethers.formatEther(FUND_AMOUNT)} FLR`);
  console.log("-".repeat(60));

  const FtsoPredict = await ethers.getContractFactory("FtsoPredict");

  console.log("Deploying...");
  const predict = await FtsoPredict.deploy(registryAddress, {
    value: FUND_AMOUNT,
  });

  await predict.waitForDeployment();
  const address = await predict.getAddress();

  console.log("=".repeat(60));
  console.log(`FtsoPredict deployed to: ${address}`);
  console.log("=".repeat(60));
  console.log("");
  console.log("Add this to your frontend .env:");
  console.log(`NEXT_PUBLIC_FTSO_PREDICT_ADDRESS=${address}`);
  console.log("");
  console.log("Verify on explorer:");

  if (network.chainId === 114n) {
    console.log(`https://coston2-explorer.flare.network/address/${address}`);
  } else if (network.chainId === 14n) {
    console.log(`https://flare-explorer.flare.network/address/${address}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
