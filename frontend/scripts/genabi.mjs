import fs from 'fs';
import path from 'path';

// Read Hardhat deployments output for contract address & ABI
// Expect backend deployments under ../../Calendar/backend/deployments

const ROOT = path.resolve(process.cwd(), '..');
const BACKEND_DEPLOYMENTS = path.join(ROOT, 'backend', 'deployments');
const FRONTEND_ABI_DIR = path.join(process.cwd(), 'src', 'abi');

if (!fs.existsSync(FRONTEND_ABI_DIR)) {
  fs.mkdirSync(FRONTEND_ABI_DIR, { recursive: true });
}

function writeTS(modulePath, exportName, obj) {
  const content = `export const ${exportName} = ${JSON.stringify(obj, null, 2)} as const;\n`;
  fs.writeFileSync(modulePath, content, 'utf-8');
}

const addresses = {};
let abi = undefined;

if (fs.existsSync(BACKEND_DEPLOYMENTS)) {
  const networks = fs.readdirSync(BACKEND_DEPLOYMENTS);
  for (const net of networks) {
    const p = path.join(BACKEND_DEPLOYMENTS, net, 'Calendar.json');
    if (fs.existsSync(p)) {
      const j = JSON.parse(fs.readFileSync(p, 'utf-8'));
      // Normalize known networks → numeric chain ids
      const KNOWN_CHAIN_IDS = { hardhat: 31337, localhost: 31337, sepolia: 11155111 };
      const addr = j.address ?? j.receipt?.contractAddress ?? '0x0000000000000000000000000000000000000000';
      const detectedChainId = Number.isInteger(j.chainId) ? j.chainId : KNOWN_CHAIN_IDS[net];

      if (detectedChainId) {
        // Always write numeric key so frontend can index by chainId.toString()
        addresses[String(detectedChainId)] = {
          chainId: detectedChainId,
          chainName: net,
          address: addr,
        };
      } else {
        // Fallback to textual key if chainId is completely unknown
        addresses[net] = {
          chainId: undefined,
          chainName: net,
          address: addr,
        };
      }

      // Update ABI (same for all networks for this contract)
      abi = j.abi;
    }
  }
}

writeTS(path.join(FRONTEND_ABI_DIR, 'CalendarAddresses.ts'), 'CalendarAddresses', addresses);
if (abi) {
  writeTS(path.join(FRONTEND_ABI_DIR, 'CalendarABI.ts'), 'CalendarABI', { abi });
}

console.log('ABI & addresses generated in src/abi');



