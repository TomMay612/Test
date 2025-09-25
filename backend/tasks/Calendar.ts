import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:calendar:address", "Print Calendar address").setAction(async (_args: TaskArguments, hre) => {
  const { deployments } = hre;
  const d = await deployments.get("Calendar");
  console.log(`Calendar: ${d.address}`);
});

task("task:calendar:decrypt-public-count", "Decrypt encrypted public events count")
  .addOptionalParam("address", "Calendar contract address")
  .setAction(async (args: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = args.address ? { address: args.address } : await deployments.get("Calendar");
    const [signer] = await ethers.getSigners();

    const cal = await ethers.getContractAt("Calendar", deployment.address);
    const enc = await cal.getEncryptedPublicEventCount();

    if (enc === ethers.ZeroHash) {
      console.log(`encrypted: ${enc}`);
      console.log("clear    : 0");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, enc, deployment.address, signer);
    console.log(`encrypted: ${enc}`);
    console.log(`clear    : ${clear}`);
  });

task("task:calendar:add", "Add an event and update encrypted public counter")
  .addOptionalParam("address", "Calendar contract address")
  .addParam("public", "is public (0/1)")
  .setAction(async (args: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    const isPublicInt = parseInt(args.public);
    if (!Number.isInteger(isPublicInt) || (isPublicInt !== 0 && isPublicInt !== 1)) {
      throw new Error("--public must be 0 or 1");
    }

    await fhevm.initializeCLIApi();

    const deployment = args.address ? { address: args.address } : await deployments.get("Calendar");
    const [signer] = await ethers.getSigners();

    const cal = await ethers.getContractAt("Calendar", deployment.address);

    const encInput = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .add32(isPublicInt)
      .encrypt();

    const eventId = ethers.keccak256(ethers.randomBytes(32));
    const titleHash = ethers.keccak256(ethers.toUtf8Bytes("title"));
    const noteHash = ethers.keccak256(ethers.toUtf8Bytes("note"));
    const timestamp = Math.floor(Date.now() / 1000);
    const eventType = 3; // Custom

    const tx = await cal
      .connect(signer)
      .addEvent(
        eventId,
        titleHash,
        noteHash,
        eventType,
        timestamp,
        Boolean(isPublicInt),
        encInput.handles[0],
        encInput.inputProof,
      );
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);

    const enc = await cal.getEncryptedPublicEventCount();
    console.log("Encrypted public count:", enc);
  });


