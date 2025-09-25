"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { FhevmInstance } from "@/src/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/src/fhevm/FhevmDecryptionSignature";
import { GenericStringInMemoryStorage } from "@/src/fhevm/GenericStringStorage";

import { CalendarAddresses } from "@/src/abi/CalendarAddresses";
import { CalendarABI } from "@/src/abi/CalendarABI";

export type ClearValueType = { handle: string; clear: string | bigint | boolean };

type CalendarInfoType = { abi: typeof CalendarABI.abi; address?: `0x${string}`; chainId?: number; chainName?: string };

function getCalendarByChainId(chainId: number | undefined): CalendarInfoType {
  if (!chainId) return { abi: CalendarABI.abi } as any;
  const entry = (CalendarAddresses as any)[chainId.toString()];
  if (!entry || !("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: CalendarABI.abi, chainId } as any;
  }
  return { address: entry.address as `0x${string}` | undefined, chainId: entry.chainId ?? chainId, chainName: entry.chainName, abi: CalendarABI.abi } as any;
}

export const useCalendar = (parameters: {
  instance: FhevmInstance | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const { instance, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner } = parameters;

  const [countHandle, setCountHandle] = useState<string | undefined>(undefined);
  const [clearCount, setClearCount] = useState<ClearValueType | undefined>(undefined);
  const clearCountRef = useRef<ClearValueType>(undefined as any);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");

  const calendarRef = useRef<CalendarInfoType | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(isRefreshing);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const isSubmittingRef = useRef<boolean>(isSubmitting);

  const isDecrypted = countHandle && countHandle === clearCount?.handle;
  const storage = useMemo(() => new GenericStringInMemoryStorage(), []);

  const calendar = useMemo(() => {
    const c = getCalendarByChainId(chainId);
    calendarRef.current = c as any;
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!calendar) return undefined as any;
    return Boolean(calendar.address) && (calendar.address as any) !== ethers.ZeroAddress;
  }, [calendar]);

  const canGetCount = useMemo(() => {
    return (calendar as any).address && ethersReadonlyProvider && !isRefreshing;
  }, [(calendar as any).address, ethersReadonlyProvider, isRefreshing]);

  const refreshCountHandle = useCallback(() => {
    if (isRefreshingRef.current) return;
    if (!(calendarRef.current as any) || !(calendarRef.current as any)?.chainId || !(calendarRef.current as any)?.address || !ethersReadonlyProvider) {
      setCountHandle(undefined);
      return;
    }
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    const thisChainId = (calendarRef.current as any).chainId!;
    const thisAddress = (calendarRef.current as any).address!;
    const thisContract = new ethers.Contract(thisAddress, (calendarRef.current as any).abi, ethersReadonlyProvider);
    (thisContract as any)
      .getEncryptedPublicEventCount()
      .then((value: string) => {
        if ((sameChain.current?.(thisChainId) ?? false) && thisAddress === (calendarRef.current as any)?.address) {
          setCountHandle(value);
        }
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      })
      .catch((e: any) => {
        setMessage("Calendar.getEncryptedPublicEventCount() failed: " + e);
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      });
  }, [ethersReadonlyProvider, sameChain]);

  useEffect(() => { refreshCountHandle(); }, [refreshCountHandle]);

  const canDecrypt = useMemo(() => {
    return (calendar as any).address && instance && ethersSigner && !isRefreshing && !isDecrypting && countHandle && countHandle !== ethers.ZeroHash && countHandle !== clearCount?.handle;
  }, [(calendar as any).address, instance, ethersSigner, isRefreshing, isDecrypting, countHandle, clearCount]);

  const decryptCountHandle = useCallback(() => {
    if (isRefreshingRef.current || isDecryptingRef.current) return;
    if (!(calendar as any).address || !instance || !ethersSigner) return;
    if (countHandle === clearCountRef.current?.handle) return;
    if (!countHandle) { setClearCount(undefined as any); clearCountRef.current = undefined as any; return; }
    if (countHandle === ethers.ZeroHash) { setClearCount({ handle: countHandle, clear: BigInt(0) }); clearCountRef.current = { handle: countHandle, clear: BigInt(0) } as any; return; }

    const thisChainId = chainId;
    const thisAddress = (calendar as any).address;
    const thisHandle = countHandle;
    const thisSigner = ethersSigner;

    isDecryptingRef.current = true;
    setIsDecrypting(true);
    setMessage("Start decrypt");

    const run = async () => {
      const isStale = () =>
        thisAddress !== (calendarRef.current as any)?.address ||
        !(sameChain.current?.(thisChainId) ?? false) ||
        !(sameSigner.current?.(thisSigner) ?? false);
      try {
        const sig = await FhevmDecryptionSignature as any;
        const kps = await (sig as any).loadOrSign?.(
          instance,
          [thisAddress as `0x${string}`],
          thisSigner,
          storage
        );
        if (!kps) { setMessage("Unable to build FHEVM decryption signature"); return; }
        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }

        const res = await instance.userDecrypt(
          [{ handle: thisHandle, contractAddress: thisAddress }],
          (kps as any).privateKey,
          (kps as any).publicKey,
          (kps as any).signature,
          (kps as any).contractAddresses,
          (kps as any).userAddress,
          (kps as any).startTimestamp,
          (kps as any).durationDays
        );

        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }
        setClearCount({ handle: thisHandle, clear: (res as any)[thisHandle] });
        clearCountRef.current = { handle: thisHandle, clear: (res as any)[thisHandle] } as any;
        setMessage("Decrypted!");
      } finally {
        isDecryptingRef.current = false;
        setIsDecrypting(false);
      }
    };
    run();
  }, [storage, ethersSigner, (calendar as any).address, instance, countHandle, chainId, sameChain, sameSigner]);

  const canSubmit = useMemo(() => {
    return (calendar as any).address && instance && ethersSigner && !isRefreshing && !isSubmitting;
  }, [(calendar as any).address, instance, ethersSigner, isRefreshing, isSubmitting]);

  const submit = useCallback((eventId: string, titleHash: string, noteHash: string, eventType: number, timestamp: bigint, isPublic: boolean) => {
    if (isRefreshingRef.current || isSubmittingRef.current) return;
    if (!(calendar as any).address || !instance || !ethersSigner) return;
    const thisChainId = chainId;
    const thisAddress = (calendar as any).address;
    const thisSigner = ethersSigner;
    const thisContract = new ethers.Contract(thisAddress, (calendar as any).abi, thisSigner);

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setMessage("Start addEvent...");

    const run = async () => {
      const isStale = () =>
        thisAddress !== (calendarRef.current as any)?.address ||
        !(sameChain.current?.(thisChainId) ?? false) ||
        !(sameSigner.current?.(thisSigner) ?? false);
      try {
        await new Promise((r) => setTimeout(r, 100));
        const input = instance.createEncryptedInput(thisAddress, (thisSigner as any).address);
        input.add32(isPublic ? 1 : 0);
        const enc = await input.encrypt();
        if (isStale()) { setMessage("Ignore addEvent"); return; }

        const handle0 = (enc as any)?.handles?.[0];
        const handleHex = typeof handle0 === "string" ? (handle0.startsWith("0x") ? handle0 : ("0x" + handle0)) : ethers.hexlify(handle0);
        const handleBytes32 = ethers.zeroPadValue(handleHex, 32);

        const tx: ethers.TransactionResponse = await (thisContract as any).addEvent(
          eventId,
          titleHash,
          noteHash,
          eventType,
          timestamp,
          isPublic,
          handleBytes32,
          enc.inputProof
        );
        setMessage(`Wait tx:${tx.hash}...`);
        const receipt = await tx.wait();
        setMessage(`addEvent completed status=${receipt?.status}`);
        if (isStale()) { setMessage("Ignore addEvent"); return; }
        refreshCountHandle();
      } catch (e) {
        setMessage(`addEvent failed: ${String(e)}`);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    };
    run();
  }, [ethersSigner, (calendar as any).address, (calendar as any).abi, instance, chainId, refreshCountHandle, sameChain, sameSigner]);

  return {
    contractAddress: (calendar as any).address,
    canDecrypt,
    canGetCount,
    canSubmit,
    submit,
    decryptCountHandle,
    refreshCountHandle,
    isDecrypted,
    message,
    clear: clearCount?.clear,
    handle: countHandle,
    isDecrypting,
    isRefreshing,
    isSubmitting,
    isDeployed,
  } as const;
};



