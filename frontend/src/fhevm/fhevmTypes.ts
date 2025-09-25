import type { Eip1193Provider } from "ethers";

export type FhevmRelayerSDKType = {
  __initialized__?: boolean;
  SepoliaConfig: {
    aclContractAddress: `0x${string}`;
    kmsAddress: `0x${string}`;
    inputVerifierAddress: `0x${string}`;
    eip712: unknown;
  } & Record<string, unknown>;
  initSDK: (options?: FhevmInitSDKOptions) => Promise<boolean>;
  createInstance: (config: FhevmInstanceConfig) => Promise<FhevmInstance>;
};

export type FhevmWindowType = Window & { relayerSDK: FhevmRelayerSDKType };

export type FhevmInstanceConfig = {
  network: Eip1193Provider | string;
  publicKey?: { data: Uint8Array | null; id: string | null };
  publicParams: { "2048": { publicParamsId: string; publicParams: Uint8Array } } | null;
} & Record<string, unknown>;

export type FhevmInstance = {
  getChainId(): number;
  getPublicKey(): { publicKeyId: string; publicKey: Uint8Array };
  getPublicParams(bits?: number): { publicParamsId: string; publicParams: Uint8Array };
  getPublicParamsBits(): number;
  generateKeypair(): { publicKey: string; privateKey: string };
  createEncryptedInput: (contractAddress: string, userAddress: string) => {
    add32: (value: number) => void;
    encrypt: () => Promise<{ handles: string[]; inputProof: string }>;
  };
  createEIP712: (
    publicKey: string,
    contracts: `0x${string}`[],
    startTimestamp: number,
    durationDays: number
  ) => { domain: any; types: any; message: any; primaryType: string };
  userDecrypt: (
    items: { handle: string; contractAddress: `0x${string}` }[],
    privateKey: string,
    publicKey: string,
    signature: string,
    contractAddresses: `0x${string}`[],
    userAddress: `0x${string}`,
    startTimestamp: number,
    durationDays: number
  ) => Promise<Record<string, string | bigint | boolean>>;
};

export type FhevmInitSDKOptions = Record<string, unknown> | undefined;
export type FhevmLoadSDKType = () => Promise<void>;
export type FhevmInitSDKType = (options?: FhevmInitSDKOptions) => Promise<boolean>;

export type EIP712Type = {
  domain: any;
  message: any;
  primaryType: string;
  types: any;
};

export type FhevmDecryptionSignatureType = {
  publicKey: string;
  privateKey: string;
  signature: string;
  startTimestamp: number;
  durationDays: number;
  contractAddresses: `0x${string}`[];
  userAddress: `0x${string}`;
  eip712: EIP712Type;
};


