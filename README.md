# MidasRWAHook

A Uniswap v4 hook for tokens launched against a real-world-asset quote token — Robinhood Chain Stock Tokens (NVDA, AAPL, TSLA, …), stablecoins, or ETH.

**Chain:** Robinhood Chain (4663)
**Status:** compiles clean, **unaudited**, deployed and verified
**Author:** Midas

---

## Fee interest disclosure

Read this first.

The author of this contract receives **0.08% of swap volume** on every pool that uses it, and holds GOLD, which the burn share buys. A further **0.35%** of volume is spent buying GOLD on the open market and sending it to the dead address, which benefits GOLD holders including the author.

Every rate is a compile-time constant. The contract has **no owner, no setters, and no upgrade path** — the numbers below are the numbers, permanently, for every pool that uses this hook.

---

## Fee structure

Steady state, from 120 seconds after pool initialization:

| Recipient | Share |
|---|---|
| Liquidity providers | 0.35% |
| GOLD buy-and-burn | 0.35% |
| Pool deployer | 0.22% |
| Template royalty (author) | 0.08% |
| **Total** | **1.00%** |

**Launch window.** For the first 120 seconds the total fee starts at **8.00%** and decays linearly to 1.00%. Every bucket scales pro-rata, so the split is constant throughout — the launch window lifts the whole stack rather than distorting it. This monetizes launch snipers instead of trying to exclude them.

**Sell multiplier.** Swaps that move the launched token into the quote asset pay **1.5×** the buy fee. The buy side is what screeners display and routers price against.

**Ceiling.** `MAX_TOTAL_FEE = 8.00%`. Nothing in the contract can charge more, in any state.

For comparison: Bankr charges 1.75% total on Robinhood Chain; Clanker adds a 0.2% protocol fee on top of a creator-configured 0.5–1% LP fee, with a launch auction starting near 80%.

## The GOLD burn

The burn share accrues **in-kind** as ERC-6909 claims on the PoolManager and converts in batches via a permissionless `sweepAndBurn()` that pays the caller a 0.50% bounty.

Batched deliberately. An inline swap on every trade would add gas to every swap and make the buy predictable enough to sandwich every time.

Converted GOLD goes to `0x000000000000000000000000000000000000dEaD` and is unrecoverable by anyone, including the author.

### Why the permissionless entry point is safe

The hook is not deployed on the GOLD route pool, so it cannot read v4 observations from it. Instead it keeps its own slow reference price and refuses to trade far away from it. Three guards:

| Guard | Value | Stops |
|---|---|---|
| Rate limit | 1 sweep per route per hour | grinding the reference with repeated calls |
| Reference band | route spot within 10% (sqrt space) of stored reference | move-the-pool-then-sweep in a single block |
| Slippage floor | realised output within 3% of the pre-swap spot quote | routing through an empty or hostile pool |

The reference updates as `ref = (3·ref + spot) / 4`, so one sweep drags it at most a quarter of the way toward a manipulated price — holding a false price long enough to move it costs more than the burn bucket is worth.

`minGoldOut` remains as an additional caller-supplied floor on top of all three. And because output goes to the dead address, no path here lets a caller extract value; the guards protect the *size* of the burn, not custody.

## Deploying a pool with this hook

1. **Initialize with the dynamic fee flag.** `key.fee` must be `LPFeeLibrary.DYNAMIC_FEE_FLAG` (`0x800000`). The hook reverts on initialize otherwise — it needs to set the LP fee per swap.
2. **Call `setQuoteSide(key, quoteIsZero)`.** One-shot, deployer-only, permanent. v4's `initialize()` carries no `hookData`, so this can't be folded into `_beforeInitialize`. **Swaps revert until it's set** — a pool whose sell side is undefined must not trade.
3. **Add liquidity.** Normal v4; the hook doesn't gate it.
4. **Claim your share** any time with `claimDeployer(poolId, currency)`. Accrues in-kind, per currency, per pool.

The address that calls `initialize` is recorded as the deployer and receives 0.22% of that pool's volume permanently.

## Deployment

BaseHook validates that the hook address encodes its permission bits, so the address must be CREATE2-mined. Required: `(uint160(addr) & 0x3fff) == 0x2088` — `beforeInitialize | beforeSwap | beforeSwapReturnDelta`.

Parameters in `deploy-params.json`. Verified against the official Uniswap deployment record for chain 4663:

| | |
|---|---|
| PoolManager | `0x8366a39CC670B4001A1121B8F6A443A643e40951` |
| GOLD | `0xD40Cc7c09869Ba402d5cA322839Bb150a36827f0` |
| Royalty recipient | `0x7689f33dac018e92A33EF6F49CC51D150544f393` |
| CREATE2 deployer | `0x4e59b44847b379578588920cA78FbF26c0B4956C` |
| Salt | `0x330571ff484e3c7134679c8aa861263936cbdcf9677c3476d276929b0d9e97d0` |
| Predicted hook address | `0xC97C22C241EcD0B9fb5656307e47C8a674ee2088` |

The predicted address is only valid for exactly these constructor arguments and this compiler configuration (solc 0.8.26, optimizer on, 200 runs, viaIR, cancun). Change any of them and the salt must be re-mined.

## Build

No Foundry required to compile:

```
node compile.js
```

Dependencies are cloned into `lib/` (v4-core, v4-periphery, uniswap-hooks, forge-std, openzeppelin-contracts, solmate). With Foundry available, `forge build` and `forge test` work against the same remappings.

## Known limitations

- **Unaudited.** No third-party review.
- **The sweep reference is self-maintained, not an external oracle.** It is bootstrapped from the first sweep's spot price. A route pool that is manipulated *before* the very first sweep will seed a skewed reference, which then corrects over subsequent sweeps. Seeding the first sweep from a route with real depth avoids this.
- **No oracle, no circuit breaker.** The hook does not read prices and makes no attempt to protect LPs from volatility, gaps, or stale markets. On pools quoted in a tokenized equity, the quote asset's underlying market is closed nights and weekends while the pool trades continuously. LPs bear that gap risk unpriced.
- **Not suitable for deep, tight-spread pairs.** A 1.00% fee is priced for launch-tier pools with high turnover. It is uncompetitive for stock/stablecoin pairs that compete against RFQ and orderbook venues.

## Regulatory note

Pools quoted in tokenized equities trade a security on one leg. Deploying a pool with this hook means receiving transaction-based compensation on trades in that security. That has consequences that vary by jurisdiction and by who you are. Take your own advice.

## License

MIT

## Live

- Contract: [0xC97C22C241EcD0B9fb5656307e47C8a674ee2088](https://robinhoodchain.blockscout.com/address/0xC97C22C241EcD0B9fb5656307e47C8a674ee2088) — verified, Robinhood Chain (4663)
- Deploy tx: [0x02d3b788…52c](https://robinhoodchain.blockscout.com/tx/0x02d3b78870b50cb23abe4dff770aef3ff04cb2c8b8498f6360b833d86e92552c)
