"use client";

import { MetaMaskProvider } from "@/src/hooks/metamask/useMetaMaskProvider";
import { MetaMaskEthersSignerProvider } from "@/src/hooks/metamask/useMetaMaskEthersSigner";
import { CalendarApp } from "@/src/components/CalendarApp";

export default function Page() {
  return (
    <MetaMaskProvider>
      <MetaMaskEthersSignerProvider initialMockChains={{ 31337: "http://localhost:8545" }}>
        <CalendarApp />
      </MetaMaskEthersSignerProvider>
    </MetaMaskProvider>
  );
}


