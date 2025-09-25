import { JsonRpcProvider, Contract, ethers } from "ethers";
import type { FhevmInstance } from "../../fhevmTypes";

type Metadata = { ACLAddress: `0x${string}`; InputVerifierAddress: `0x${string}`; KMSVerifierAddress: `0x${string}` };

// Lightweight mock: expose only the APIs needed to work with a local FHEVM Hardhat node
export async function fhevmMockCreateInstance(parameters: { rpcUrl: string; chainId: number; metadata: Metadata }): Promise<FhevmInstance> {
  const { rpcUrl, chainId, metadata } = parameters;
  const provider = new JsonRpcProvider(rpcUrl);

  // 简化：mock 所需 API
  const instance: FhevmInstance = {
    getChainId() { return chainId; },
    getPublicKey() { return { publicKeyId: "mock", publicKey: new Uint8Array([1]) } as any; },
    getPublicParams() { return { publicParamsId: "mock", publicParams: new Uint8Array([1]) } as any; },
    getPublicParamsBits() { return 2048; },
    generateKeypair() { return { publicKey: ethers.hexlify(ethers.randomBytes(32)), privateKey: ethers.hexlify(ethers.randomBytes(32)) }; },
    createEncryptedInput(contractAddress: string, userAddress: string) {
      // 使用 Hardhat FHEVM 扩展的 relayer RPC 流程
      const values: number[] = [];
      return {
        add32(v: number) { values.push(Number(v)); },
        async encrypt() {
          const fhevmTypeEuint32 = 4; // FhevmType.euint32
          const fheTypeUint32 = 4;    // FheType.Uint32

          // 组装 mockCiphertextWithInputVerification: keccak256( [type(1) | value(4) | rand(32)] * n )
          let concatBytes = new Uint8Array(0);
          const random32List: string[] = [];
          for (let i = 0; i < values.length; ++i) {
            const typeByte = new Uint8Array([fheTypeUint32]);
            const valueBytes = ethers.getBytes(ethers.zeroPadValue(ethers.toBeHex(BigInt(values[i])), 4));
            const rand = ethers.randomBytes(32);
            random32List.push(ethers.hexlify(rand));
            const part = new Uint8Array(typeByte.length + valueBytes.length + rand.length);
            part.set(typeByte, 0);
            part.set(valueBytes, typeByte.length);
            part.set(rand, typeByte.length + valueBytes.length);
            const tmp = new Uint8Array(concatBytes.length + part.length);
            tmp.set(concatBytes, 0);
            tmp.set(part, concatBytes.length);
            concatBytes = tmp;
          }
          const mockCiphertextWithZKProofHex = ethers.keccak256(concatBytes);

          const payload = {
            contractAddress: ethers.getAddress(contractAddress),
            userAddress: ethers.getAddress(userAddress),
            ciphertextWithInputVerification: mockCiphertextWithZKProofHex,
            contractChainId: "0x" + chainId.toString(16),
            extraData: "0x00",
            mockData: {
              clearTextValuesBigIntHex: values.map((v) => ethers.toBeHex(BigInt(v))),
              metadatas: values.map(() => ({ blockNumber: 0, index: 0, transactionHash: ethers.ZeroHash })),
              fheTypes: values.map(() => fheTypeUint32),
              fhevmTypes: values.map(() => fhevmTypeEuint32),
              aclContractAddress: metadata.ACLAddress,
              random32List,
            },
          } as any;

          const res = await provider.send("fhevm_relayer_v1_input_proof", [payload]);

          // 生成 inputProof: 1B(handlesLen) | 1B(signersLen) | handles | signatures | extraData
          const toHexByte = (n: number) => n.toString(16).padStart(2, "0");
          const numHandlesHex = toHexByte(res.handles.length);
          const numSignersHex = toHexByte(res.signatures.length);
          const handlesConcat = (res.handles as string[]).map((h) => h.replace(/^0x/, "")).join("");
          const sigsConcat = (res.signatures as string[]).map((s) => s.replace(/^0x/, "")).join("");
          const extraDataNo0x = "00"; // 0x00
          const inputProofHex = "0x" + numHandlesHex + numSignersHex + handlesConcat + sigsConcat + extraDataNo0x;

          return {
            handles: (res.handles as string[]).map((h: string) => (h.startsWith("0x") ? h : ("0x" + h))),
            inputProof: ethers.getBytes(inputProofHex),
          } as any;
        }
      } as any;
    },
    createEIP712(publicKey: string, contracts: `0x${string}`[], start: number, duration: number) {
      // 与 Hardhat 节点的签名校验保持一致（Decryption 域）
      const GATEWAY_DECRYPTION_ADDRESS = "0x5ffdaAB0373E62E2ea2944776209aEf29E631A64";
      const domain = { name: "Decryption", version: "1", chainId, verifyingContract: GATEWAY_DECRYPTION_ADDRESS };
      const types = { UserDecryptRequestVerification: [
        { name: "publicKey", type: "bytes" },
        { name: "contractAddresses", type: "address[]" },
        { name: "contractsChainId", type: "uint256" },
        { name: "startTimestamp", type: "uint256" },
        { name: "durationDays", type: "uint256" },
        { name: "extraData", type: "bytes" },
      ] } as const;
      const message = {
        publicKey,
        contractAddresses: contracts,
        contractsChainId: chainId,
        startTimestamp: start,
        durationDays: duration,
        extraData: "0x00",
      } as const;
      return { domain, types, message, primaryType: "UserDecryptRequestVerification" } as any;
    },
    async userDecrypt(
      items: { handle: string; contractAddress: `0x${string}` }[],
      priv: string,
      pub: string,
      sig: string,
      contracts: `0x${string}`[],
      user: `0x${string}`,
      start: number,
      duration: number
    ): Promise<Record<string, string | bigint | boolean>> {
      // 通过 Hardhat FHEVM relayer RPC 执行用户解密
      const payload = {
        handleContractPairs: items.map((it) => ({ handle: ethers.hexlify(ethers.zeroPadValue(ethers.toBeHex(it.handle), 32)), contractAddress: ethers.getAddress(it.contractAddress) })),
        requestValidity: { startTimestamp: String(start), durationDays: String(duration) },
        contractsChainId: String(chainId),
        contractAddresses: contracts.map((c) => ethers.getAddress(c)),
        userAddress: ethers.getAddress(user),
        signature: sig,
        publicKey: pub,
        extraData: "0x00",
      } as any;

      const result = await provider.send("fhevm_relayer_v1_user_decrypt", [payload]);
      const decrypted = (result?.payload?.decrypted_values ?? []) as string[];
      const mapping: Record<string, string | bigint | boolean> = {};
      for (let i = 0; i < items.length; ++i) {
        const h = items[i].handle;
        const v = decrypted[i] ?? "0x";
        mapping[h] = v === "0x" ? 0n : ethers.toBigInt(v);
      }
      return mapping;
    },
  } as any;

  return instance;
}


