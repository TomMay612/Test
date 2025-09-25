"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { useMetaMaskEthersSigner } from "@/src/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/src/fhevm/useFhevm";
import { useCalendar } from "@/src/hooks/useCalendar";
import { 
  Calendar, 
  Plus, 
  Lock, 
  Unlock, 
  RefreshCw, 
  Clock, 
  User, 
  Tag, 
  FileText, 
  Shield,
  Wallet,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  Loader2
} from "lucide-react";

export const CalendarApp = () => {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [timestamp, setTimestamp] = useState<string>("");
  const [eventType, setEventType] = useState<number>(3); // Custom default
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [entries, setEntries] = useState<{ eventId: string; owner: string; createdAt: bigint; titleHash: string; noteHash: string; title: string; note: string; eventType: number; timestamp: bigint; isPublic: boolean }[]>([]);
  const [isEntriesLoading, setIsEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | undefined>(undefined);
  const isEntriesLoadingRef = useRef(false);

  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersBrowserProvider,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const { instance, status, error } = useFhevm({ provider, chainId, initialMockChains, enabled: true });

  const calendar = useCalendar({
    instance,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const canLoadEntries = useMemo(() => Boolean(calendar.contractAddress && ethersReadonlyProvider && calendar.isDecrypted), [calendar.contractAddress, ethersReadonlyProvider, calendar.isDecrypted]);

  const hash32 = (s: string): `0x${string}` => {
    const enc = new TextEncoder().encode(s);
    let hex = "";
    for (let i = 0; i < enc.length; i++) hex += enc[i].toString(16).padStart(2, "0");
    return ("0x" + hex.slice(0, 64).padEnd(64, "0")) as `0x${string}`;
  };

  const bytes32ToText = (hex: string): string => {
    try {
      if (typeof hex !== "string" || !hex.startsWith("0x")) return "";
      const bytes = ethers.getBytes(hex);
      let end = bytes.length;
      while (end > 0 && bytes[end - 1] === 0) end--;
      const trimmed = bytes.slice(0, end);
      const text = new TextDecoder().decode(Uint8Array.from(trimmed));
      return text;
    } catch {
      return "";
    }
  };

  const doSubmit = async () => {
    if (!title || !timestamp) return;
    const titleHash = hash32(title);
    const noteHash = hash32(note);
    const ts = BigInt(Math.floor(new Date(timestamp).getTime() / 1000));
    const eventId = ethers.keccak256(ethers.solidityPacked(["address","bytes32","uint64","uint32"], [accounts?.[0] ?? ethers.ZeroAddress, titleHash, ts, Math.floor(Math.random()*1e9)]));
    calendar.submit(eventId, titleHash, noteHash, eventType, ts, isPublic);
  };

  const loadEntries = useCallback(async () => {
    if (!calendar.contractAddress || !ethersReadonlyProvider || !calendar.isDecrypted) return;
    if (isEntriesLoadingRef.current) return;
    isEntriesLoadingRef.current = true;
    setIsEntriesLoading(true);
    setEntriesError(undefined);
    try {
      const abi = (await import("@/src/abi/CalendarABI")).CalendarABI.abi as any;
      const contract = new ethers.Contract(calendar.contractAddress, abi, ethersReadonlyProvider);
      const tryGetEvent = async (eventId: string) => {
        try {
          return await (contract as any)["getEvent(bytes32)"](eventId);
        } catch (e1) {
          try {
            if (ethersBrowserProvider) {
              const c2 = new ethers.Contract(calendar.contractAddress, abi, ethersBrowserProvider);
              return await (c2 as any)["getEvent(bytes32)"](eventId);
            }
          } catch (e2) {
            try {
              if (ethersSigner) {
                const c3 = new ethers.Contract(calendar.contractAddress, abi, ethersSigner);
                return await (c3 as any)["getEvent(bytes32)"](eventId);
              }
            } catch (e3) {
              console.warn("getEvent failed (all providers)", { eventId, e1, e2, e3 });
            }
          }
        }
        return undefined;
      };
      const filter = (contract as any).filters.EventAdded?.() ?? { address: calendar.contractAddress, topics: [ethers.id("EventAdded(bytes32,address,bool,uint8,uint64)")] };
      // 仅查询最近一段区块，避免读取到旧部署产生的历史日志
      const latestBlock = (await (ethersReadonlyProvider as any).getBlockNumber?.()) as number | undefined;
      const fromBlock = typeof latestBlock === "number" ? Math.max(0, latestBlock - 5000) : 0;
      const logs = await contract.queryFilter(filter, fromBlock, "latest");
      const items = (await Promise.all(
        logs.map(async (log: any) => {
          const eventId: string = log.args?.eventId ?? log.args?.[0];
          const owner: string = log.args?.owner ?? log.args?.[1];
          const isPublic: boolean = log.args?.isPublic ?? log.args?.[2];
          const eventType: number = Number(log.args?.eventType ?? log.args?.[3] ?? 3);
          const timestamp: bigint = BigInt(log.args?.timestamp ?? log.args?.[4] ?? 0);
          let titleHash: string = "0x";
          let noteHash: string = "0x";
          let createdAt: bigint = 0n;
          try {
            const res = await tryGetEvent(eventId);
            titleHash = res?.titleHash ?? res?.[3] ?? "0x";
            noteHash = res?.noteHash ?? res?.[4] ?? "0x";
            createdAt = BigInt(res?.createdAt ?? res?.[6] ?? 0);
          } catch (err) {
            // 若读取存储失败，保留基于日志的最小信息，便于用户看到事件
            console.warn("getEvent failed for", eventId, err);
          }
          const title = bytes32ToText(titleHash);
          const note = bytes32ToText(noteHash);
          return { eventId, owner, createdAt, titleHash, noteHash, title, note, eventType, timestamp, isPublic };
        })
      )).filter(Boolean) as { eventId: string; owner: string; createdAt: bigint; titleHash: string; noteHash: string; title: string; note: string; eventType: number; timestamp: bigint; isPublic: boolean }[];
      setEntries(items.reverse());
    } catch (e) {
      setEntriesError(String(e));
    } finally {
      isEntriesLoadingRef.current = false;
      setIsEntriesLoading(false);
    }
  }, [calendar.contractAddress, ethersReadonlyProvider, calendar.isDecrypted]);

  useEffect(() => {
    if (calendar.isDecrypted) {
      loadEntries();
    } else {
      setEntries([]);
    }
  }, [calendar.isDecrypted, loadEntries]);

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
            <div className="mb-6">
              <div className="mx-auto w-16 h-16 bg-gradient-to-r from-primary-500 to-primary-600 rounded-full flex items-center justify-center mb-4">
                <Calendar className="w-8 h-8 text-white" />
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Encrypted Calendar</h1>
              <p className="text-gray-600">Secure & Private Event Management on Blockchain</p>
            </div>
            
            <div className="mb-8">
              <div className="flex items-center justify-center space-x-2 text-sm text-gray-500 mb-4">
                <Shield className="w-4 h-4" />
                <span>Powered by FHEVM Encryption</span>
              </div>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-3 bg-gray-50 rounded-lg">
                  <Lock className="w-5 h-5 mx-auto mb-1 text-primary-600" />
                  <div className="text-xs text-gray-600">Encrypted</div>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <Shield className="w-5 h-5 mx-auto mb-1 text-primary-600" />
                  <div className="text-xs text-gray-600">Secure</div>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <Eye className="w-5 h-5 mx-auto mb-1 text-primary-600" />
                  <div className="text-xs text-gray-600">Private</div>
                </div>
              </div>
            </div>

            <button 
              onClick={connect} 
              disabled={isConnected}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center justify-center space-x-2 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Wallet className="w-5 h-5" />
              <span>Connect MetaMask</span>
            </button>
            
            <p className="text-xs text-gray-500 mt-4">
              Make sure you have MetaMask installed and connected to the correct network
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getEventTypeIcon = (type: number) => {
    switch (type) {
      case 0: return "🎂";
      case 1: return "💕";
      case 2: return "📅";
      default: return "📝";
    }
  };

  const getEventTypeName = (type: number) => {
    switch (type) {
      case 0: return "Birthday";
      case 1: return "Anniversary";
      case 2: return "Meeting";
      default: return "Custom";
    }
  };

  const getStatusColor = (status: string) => {
    if (status.includes("ready")) return "text-green-600";
    if (status.includes("error")) return "text-red-600";
    return "text-yellow-600";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-r from-primary-500 to-primary-600 rounded-lg flex items-center justify-center">
                <Calendar className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Encrypted Calendar</h1>
                <p className="text-sm text-gray-600">Secure blockchain-based event management</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <div className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(status)} bg-gray-100`}>
                {status.includes("ready") ? <CheckCircle className="w-4 h-4" /> : 
                 status.includes("error") ? <AlertCircle className="w-4 h-4" /> : 
                 <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{status}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Controls */}
          <div className="lg:col-span-1 space-y-6">
            {/* Encryption Status Card */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                  <Shield className="w-5 h-5 text-primary-600" />
                  <span>Encryption Status</span>
                </h3>
              </div>
              
              <div className="space-y-4">
                <div className="p-3 bg-gray-50 rounded-lg">
                  <div className="text-sm text-gray-600 mb-1">Handle</div>
                  <code className="text-xs text-gray-800 break-all">{String(calendar.handle)}</code>
                </div>
                
                <div className="p-3 bg-gray-50 rounded-lg">
                  <div className="text-sm text-gray-600 mb-1">Public Count</div>
                  <div className="text-sm font-medium text-gray-900">
                    {calendar.isDecrypted ? String(calendar.clear) : "Not decrypted"}
                  </div>
                </div>
                
                <div className="flex space-x-2">
                  <button 
                    onClick={calendar.decryptCountHandle} 
                    disabled={!calendar.canDecrypt}
                    className="flex-1 bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 text-white font-medium py-2 px-3 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2 text-sm"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>Decrypt</span>
                  </button>
                  <button 
                    onClick={calendar.refreshCountHandle} 
                    disabled={!calendar.canGetCount}
                    className="flex-1 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-300 text-white font-medium py-2 px-3 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2 text-sm"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Add Event Card */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                  <Plus className="w-5 h-5 text-primary-600" />
                  <span>Add New Event</span>
                </h3>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Event Title</label>
                  <div className="relative">
                    <FileText className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input 
                      type="text"
                      placeholder="Enter event title" 
                      value={title} 
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors duration-200"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                  <textarea 
                    placeholder="Add event notes (optional)" 
                    value={note} 
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors duration-200 resize-none"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Date & Time</label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input 
                      type="datetime-local" 
                      value={timestamp} 
                      onChange={(e) => setTimestamp(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors duration-200"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Event Type</label>
                  <div className="relative">
                    <Tag className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <select 
                      value={eventType} 
                      onChange={(e) => setEventType(Number(e.target.value))}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors duration-200 appearance-none bg-white"
                    >
                      <option value={0}>🎂 Birthday</option>
                      <option value={1}>💕 Anniversary</option>
                      <option value={2}>📅 Meeting</option>
                      <option value={3}>📝 Custom</option>
          </select>
        </div>
      </div>

                <div className="flex items-center space-x-3">
                  <input 
                    type="checkbox" 
                    id="isPublic"
                    checked={isPublic} 
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                  />
                  <label htmlFor="isPublic" className="text-sm font-medium text-gray-700 flex items-center space-x-2">
                    {isPublic ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    <span>Make event public</span>
                  </label>
                </div>
                
                <button 
                  onClick={doSubmit} 
                  disabled={!calendar.canSubmit || !title.trim() || !timestamp}
                  className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:from-gray-300 disabled:to-gray-400 text-white font-semibold py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center space-x-2 shadow-lg hover:shadow-xl disabled:cursor-not-allowed"
                >
                  <Plus className="w-5 h-5" />
                  <span>Create Event</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column - Events List */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200">
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                    <Calendar className="w-5 h-5 text-primary-600" />
                    <span>Public Events</span>
                  </h3>
                  {calendar.isDecrypted && (
                    <button 
                      onClick={loadEntries} 
                      disabled={!canLoadEntries || isEntriesLoading}
                      className="bg-primary-100 hover:bg-primary-200 text-primary-700 font-medium py-2 px-4 rounded-lg transition-colors duration-200 flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isEntriesLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      <span>{isEntriesLoading ? "Loading..." : "Refresh Events"}</span>
                    </button>
                  )}
                </div>
              </div>
              
              <div className="p-6">
                {!calendar.isDecrypted ? (
                  <div className="text-center py-12">
                    <Lock className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">Events Encrypted</h4>
                    <p className="text-gray-600 mb-4">Please decrypt the counter to view public events</p>
                    <button 
                      onClick={calendar.decryptCountHandle} 
                      disabled={!calendar.canDecrypt}
                      className="bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200 flex items-center space-x-2 mx-auto"
                    >
                      <Unlock className="w-4 h-4" />
                      <span>Decrypt Now</span>
                    </button>
                  </div>
                ) : entries.length === 0 ? (
                  <div className="text-center py-12">
                    <Calendar className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">No Events Yet</h4>
                    <p className="text-gray-600">Create your first encrypted event to get started</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                {entries.map((e) => (
                      <div key={e.eventId} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow duration-200">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center space-x-3">
                            <div className="text-2xl">{getEventTypeIcon(e.eventType)}</div>
                            <div>
                              <h4 className="font-semibold text-gray-900">
                                {e.title || <code className="text-xs text-gray-500 break-all">{e.titleHash}</code>}
                              </h4>
                              <div className="flex items-center space-x-4 text-sm text-gray-600 mt-1">
                                <span className="flex items-center space-x-1">
                                  <Tag className="w-3 h-3" />
                                  <span>{getEventTypeName(e.eventType)}</span>
                                </span>
                                <span className="flex items-center space-x-1">
                                  <Clock className="w-3 h-3" />
                                  <span>{new Date(Number(e.timestamp) * 1000).toLocaleString()}</span>
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            {e.isPublic ? (
                              <div title="Public Event">
                                <Eye className="w-4 h-4 text-green-600" />
                              </div>
                            ) : (
                              <div title="Private Event">
                                <EyeOff className="w-4 h-4 text-gray-400" />
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {e.note && (
                          <div className="mb-3 p-3 bg-gray-50 rounded-lg">
                            <p className="text-sm text-gray-700">
                              {e.note || <code className="text-xs text-gray-500 break-all">{e.noteHash}</code>}
                            </p>
                          </div>
                        )}
                        
                        <div className="flex items-center justify-between text-xs text-gray-500">
                          <div className="flex items-center space-x-1">
                            <User className="w-3 h-3" />
                            <span className="font-mono">{e.owner.slice(0, 6)}...{e.owner.slice(-4)}</span>
                          </div>
                          <div className="font-mono">
                            ID: {e.eventId.slice(0, 8)}...
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};



