import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";
import { createPublicClient, formatEther, http, isAddress } from "npm:viem@2.58.8";
import { mainnet, polygon } from "npm:viem@2.58.8/chains";
import { JsonRpcProvider } from "npm:ethers@6.17.0";

type ChainKey = "ethereum" | "polygon";
const CHAINS = {
  ethereum: { chain: mainnet, chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", name: "Ethereum" },
  polygon: { chain: polygon, chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com", name: "Polygon" },
} as const;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://project-nexus-ai.risus8154.workers.dev",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS_HEADERS },
  });
}

async function readChainHealth() {
  const results = await Promise.all(Object.entries(CHAINS).map(async ([key, cfg]) => {
    const client = createPublicClient({ chain: cfg.chain, transport: http(cfg.rpc, { timeout: 12_000, retryCount: 1 }) });
    const provider = new JsonRpcProvider(cfg.rpc, cfg.chainId);
    try {
      const [viemChainId, viemBlock, ethersNetwork, ethersBlock] = await Promise.all([
        client.getChainId(),
        client.getBlockNumber(),
        provider.getNetwork(),
        provider.getBlockNumber(),
      ]);
      const ok = viemChainId === cfg.chainId && Number(ethersNetwork.chainId) === cfg.chainId;
      return {
        chain: key,
        name: cfg.name,
        status: ok ? "healthy" : "chain_id_mismatch",
        expected_chain_id: cfg.chainId,
        viem_chain_id: viemChainId,
        ethers_chain_id: Number(ethersNetwork.chainId),
        viem_latest_block: viemBlock.toString(),
        ethers_latest_block: ethersBlock,
        libraries: ["viem@2.58.8", "ethers@6.17.0"],
        rpc_provider: "PublicNode public RPC",
      };
    } finally {
      provider.destroy();
    }
  }));
  return {
    success: results.every((r) => r.status === "healthy"),
    service: "NEXUS Web3 Read-only Gateway",
    checked_at: new Date().toISOString(),
    policy: "Read-only public chain data only. No private keys, signers, transactions, token approvals, transfers, or wallet custody.",
    chains: results,
  };
}

const authenticatedFetch = withSupabase(
  { auth: ["user"] },
  async (req, ctx) => {
    if (req.method !== "POST") return json({ error: "POST is required for authenticated read operations." }, 405);
    if (ctx.authMode !== "user") return json({ error: "A signed-in NEXUS account is required." }, 401);

    const { data: authData, error: authError } = await ctx.supabase.auth.getUser();
    if (authError || !authData?.user?.id) return json({ error: "User authentication could not be verified." }, 401);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }

    if (body.action !== "read_balance") {
      return json({ error: "Unsupported action. Allowed action: read_balance." }, 400);
    }

    const chainKey = body.chain;
    if (chainKey !== "ethereum" && chainKey !== "polygon") {
      return json({ error: "chain must be ethereum or polygon." }, 400);
    }

    const address = typeof body.address === "string" ? body.address.trim() : "";
    if (address.length > 64 || !isAddress(address)) {
      return json({ error: "A valid EVM public address is required." }, 400);
    }

    const cfg = CHAINS[chainKey as ChainKey];
    const client = createPublicClient({ chain: cfg.chain, transport: http(cfg.rpc, { timeout: 12_000, retryCount: 1 }) });
    const provider = new JsonRpcProvider(cfg.rpc, cfg.chainId);

    try {
      const [chainId, blockNumber] = await Promise.all([client.getChainId(), client.getBlockNumber()]);
      if (chainId !== cfg.chainId) return json({ error: "RPC returned an unexpected chain ID." }, 502);
      const [viemBalance, ethersBalance] = await Promise.all([
        client.getBalance({ address: address as `0x${string}`, blockNumber }),
        provider.getBalance(address, Number(blockNumber)),
      ]);
      return json({
        success: true,
        chain: chainKey,
        chain_id: cfg.chainId,
        block_number: blockNumber.toString(),
        address,
        native_symbol: chainKey === "ethereum" ? "ETH" : "POL",
        balance_wei: viemBalance.toString(),
        balance_native: formatEther(viemBalance),
        verified_with: ["viem@2.58.8", "ethers@6.17.0"],
        sdk_results_match: viemBalance === ethersBalance,
        data_mode: "read_only",
      });
    } finally {
      provider.destroy();
    }
  },
);

export default {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    if (req.method === "GET" && url.pathname.endsWith("/health")) {
      try {
        return json(await readChainHealth());
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown RPC error";
        return json({ success: false, service: "NEXUS Web3 Read-only Gateway", error: message }, 502);
      }
    }
    try {
      const res = await authenticatedFetch(req);
      const headers = new Headers(res.headers);
      for (const [key, value] of Object.entries(CORS_HEADERS)) headers.set(key, value);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    } catch (error) {
      console.error("NEXUS Web3 read-only request failed:", error);
      return json({ error: "Web3 read-only request failed." }, 500);
    }
  },
};
