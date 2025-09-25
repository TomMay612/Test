# Encrypted Calendar (FHEVM) – Monorepo

This repository contains a minimal full-stack example of an encrypted on-chain Calendar built with:

- Frontend: Next.js 14 + React 18 + TailwindCSS
- Smart contracts: Hardhat + Solidity (FHEVM-enabled)
- Wallet: MetaMask (EIP-1193 provider)
- FHEVM: Zama FHEVM libraries for encryption/decryption and relayer SDK

The app lets users create events with optional encryption properties while keeping a public encrypted counter that can be decrypted client-side with appropriate FHEVM keys/signatures.

## Repository Structure

- `frontend/`: Next.js app; reads ABI and addresses generated from backend deployments; interacts with FHEVM and the deployed `Calendar` contract
- `backend/`: Hardhat project; compiles, tests, and deploys the `Calendar.sol` contract; emits deployment artifacts used by the frontend

## Prerequisites

- Node.js 18+ and npm 9+
- MetaMask extension installed in your browser
- For local development: a JSON-RPC at `http://localhost:8545` (Hardhat node or compatible)
- Optional for testnet: an Infura API key, Etherscan API key, and an HD wallet mnemonic with funded Sepolia account

## Quick Start – Local Development

Run everything locally on Hardhat with chainId 31337.

1) Install dependencies (run once):

```bash
cd backend && npm install
cd ../frontend && npm install
```

2) Start a local JSON-RPC (e.g., Hardhat node) in a separate terminal:

```bash
cd backend
npx hardhat node
```

- This exposes `http://127.0.0.1:8545` (alias `http://localhost:8545`)
- Chain ID is 31337. Pre-funded accounts are printed in the terminal

3) Deploy contracts to localhost:

```bash
cd backend
npm run deploy
```

- A `Calendar` deployment will be written to `backend/deployments/localhost/Calendar.json`

4) Generate frontend ABI and addresses:

```bash
cd frontend
npm run genabi
```

- This reads `backend/deployments/*/Calendar.json` and writes:
  - `frontend/src/abi/CalendarABI.ts`
  - `frontend/src/abi/CalendarAddresses.ts`
- By default, an entry for `31337` is ensured. Example:
  - `0x5FbDB2315678afecb367f032d93F642f64180aa3` for localhost

5) Run the frontend:

```bash
cd frontend
npm run dev
```

- Open `http://localhost:3001`
- The page wraps `CalendarApp` with `MetaMaskProvider` and `MetaMaskEthersSignerProvider`
- For localhost, `initialMockChains` points reads to `http://localhost:8545` for a clean readonly provider

6) Connect MetaMask:

- Switch MetaMask to Localhost 8545 (chainId 31337) or add it manually if not present
- Click “Connect MetaMask”
- Use the UI to create events and decrypt the public encrypted counter

## Testnet (Sepolia) Deployment

1) Prepare environment variables (suggested in your shell or a `.env` loaded before running Hardhat):

- `MNEMONIC`: 12-word HD wallet; account[0] must hold test ETH on Sepolia
- `INFURA_API_KEY`: for `https://sepolia.infura.io/v3/<key>`
- `ETHERSCAN_API_KEY`: optional, for verification

2) Deploy to Sepolia:

```bash
cd backend
npm run deploy:sepolia
```

3) Generate ABI and addresses for the frontend:

```bash
cd frontend
npm run genabi
```

- The script will add/update a `sepolia` entry using `backend/deployments/sepolia/Calendar.json`

4) Start the frontend against Sepolia:

```bash
cd frontend
npm run dev
```

- Switch MetaMask to Sepolia
- Open `http://localhost:3001`

## Scripts Reference

Backend (`backend/package.json`):

- `npm run compile`: Compile contracts
- `npm run deploy`: Deploy to `localhost` (Hardhat, chainId 31337)
- `npm run deploy:sepolia`: Deploy to Sepolia via Infura
- `npm run test`: Run Hardhat tests
- `npm run clean`: Remove build artifacts and regenerate types

Frontend (`frontend/package.json`):

- `npm run dev`: Run Next.js dev server on `:3001`
- `npm run build`: Build the app
- `npm run start`: Start production server on `:3001`
- `npm run genabi`: Generate `CalendarABI.ts` and `CalendarAddresses.ts` from backend deployments

## How Things Fit Together

- Contract: `backend/contracts/Calendar.sol` is deployed via `backend/deploy/deploy.ts`
- Deployments: written to `backend/deployments/<network>/Calendar.json`
- Frontend ABI/addresses: `frontend/scripts/genabi.mjs` reads those JSONs and writes TypeScript modules consumed by the app
- App wiring:
  - `frontend/src/app/page.tsx` provides MetaMask and Ethers contexts
  - `frontend/src/components/CalendarApp.tsx` contains the UI and calls hooks
  - `frontend/src/hooks/useCalendar.tsx` handles FHEVM encrypted counter read/decrypt and event submission
  - `frontend/src/fhevm/useFhevm.tsx` initializes FHEVM instance

## MetaMask and Networks

- Localhost: Use Hardhat node at `http://127.0.0.1:8545` with chainId 31337
- Sepolia: Requires valid RPC (Infura) and funded account
- The app conditionally uses a readonly provider to avoid MetaMask-cache side effects on localhost

## Common Issues & Tips

- After deploying, always re-run `npm run genabi` in `frontend/` so the app has the latest ABI/address
- If no events appear, ensure you clicked “Decrypt” first so the encrypted counter is decrypted
- If MetaMask shows a wrong network, switch to the correct one (31337 or Sepolia)
- If using a fresh Hardhat node, accounts differ from your MetaMask; fund your MetaMask account from a Hardhat pre-funded account
- For production, remember `next.config.mjs` removes console logs when `NODE_ENV=production`

## Production Build

```bash
cd frontend
npm run build
npm run start
```

- Serve at `http://localhost:3001`
- Ensure your `CalendarAddresses.ts` contains the correct deployed address for the target network

## License

MIT
