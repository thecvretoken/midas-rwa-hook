# Publishing MidasRWAHook

Order matters. Registries fetch **verified source from the block explorer**, so the contract has to be deployed and verified before any listing will take.

```
1. run tests        →  2. push source to GitHub
                        ↓
3. deploy to 4663   →  4. verify on Blockscout
                        ↓
5. Uniswap hooklist →  6. Hook Atlas
```

---

## 1. Run the tests

```bash
cd ~/midas-rwa && forge build && forge test -vv
```

Do not proceed past red tests. The launch-decay and sell-multiplier assertions are the ones that matter — they encode the fee behaviour every adopter is trusting.

## 2. Push the source

Registries and adopters both want a readable repo. Nothing here is secret.

```bash
cd ~/midas-rwa
git init && git add -A && git commit -m "MidasRWAHook: RWA-quoted launch hook with GOLD buy-and-burn"
gh repo create midas-rwa-hook --public --source=. --push
```

`lib/` is gitignored — anyone cloning re-runs the same five `git clone` commands from the README.

## 3. Deploy

Requires a funded key on Robinhood Chain. The address is CREATE2-derived, so it only lands at the predicted address with **exactly** these arguments and compiler settings.

```bash
export ROBINHOOD_RPC_URL=<your rpc>
export PRIVATE_KEY=<deployer key>

cd ~/midas-rwa && forge create src/MidasRWAHook.sol:MidasRWAHook \
  --rpc-url $ROBINHOOD_RPC_URL \
  --private-key $PRIVATE_KEY \
  --constructor-args \
    0x8366a39CC670B4001A1121B8F6A443A643e40951 \
    0xD40Cc7c09869Ba402d5cA322839Bb150a36827f0 \
    0x7689f33dac018e92A33EF6F49CC51D150544f393 \
  --salt 0x000000000000000000000000000000000000000000000000000000000000d310
```

Expected address: **`0xdDC52E0aF031A82CbE01C5BE35B5B8A484396088`**

If it lands anywhere else, stop — the bytecode differs from what was mined and the permission bits won't validate. `BaseHook`'s constructor calls `_validateHookAddress`, so a wrong address reverts the deploy rather than shipping a broken hook. That's the safety net; heed it rather than working around it.

## 4. Verify the source

```bash
cd ~/midas-rwa && forge verify-contract \
  0xdDC52E0aF031A82CbE01C5BE35B5B8A484396088 \
  src/MidasRWAHook.sol:MidasRWAHook \
  --chain-id 4663 \
  --verifier blockscout \
  --verifier-url https://robinhoodchain.blockscout.com/api \
  --constructor-args $(cast abi-encode "constructor(address,address,address)" \
    0x8366a39CC670B4001A1121B8F6A443A643e40951 \
    0xD40Cc7c09869Ba402d5cA322839Bb150a36827f0 \
    0x7689f33dac018e92A33EF6F49CC51D150544f393)
```

Blockscout's spinner can hang while the job succeeds server-side — you hit this with CVRE. Check directly instead of resubmitting:

```bash
curl -s "https://robinhoodchain.blockscout.com/api?module=contract&action=getsourcecode&address=0xdDC52E0aF031A82CbE01C5BE35B5B8A484396088" | head -c 400
```

## 5. Uniswap hooklist

Robinhood Chain is supported — `chains.json` has `"robinhood": { "chainId": 4663, "explorer": "blockscout" }`.

Submission is an issue, not a PR: <https://github.com/Uniswap/hooklist/issues/new?template=submit-hook.yml>

Their workflow fetches your verified source, decodes the flags from the address bitmask, and opens the PR itself. Provide:

- **Chain:** Robinhood Chain (4663)
- **Address:** `0xdDC52E0aF031A82CbE01C5BE35B5B8A484396088`
- **Name:** MidasRWAHook
- **Description:** *Launch hook for tokens quoted in real-world assets. 1.00% steady-state fee split between LPs (0.35%), a GOLD buy-and-burn (0.35%), the pool deployer (0.22%), and a template royalty (0.08%). 8.00% launch fee decaying to steady state over 120 seconds; sells pay 1.5x buys. No owner, no setters, immutable.*
- **Deployer:** the address you deploy from
- **Audit URL:** leave blank

`hooklist-entry.json` in this repo mirrors their schema if you'd rather hand them the file.

## 6. Hook Atlas

<https://hookatlas.com> — same route you used for MidasAntiSnipeSuperhook and GoldStandardHook. Contact on file is `thecvretoken@gmail.com`.

---

## Before you publish

**Identity: Midas, everywhere.** Contract header, README, LICENSE, hooklist description, Hook Atlas, and the Pons email all say Midas. Two loose ends outside this repo: the earlier Atrium/Hook Atlas and Robinhood Chain outreach went out as "Ben," and whichever GitHub account pushes step 2 becomes the public author. Make sure that account reads as Midas before you push, because the repo URL is what the registries link to.

**Say it's unaudited, up front.** It's in the README and it should stay in the listing description too. You're asking strangers to route their launch fees through it; the first person who reads the source and finds the disclosure missing from the listing will say so publicly, and that costs more than the disclosure does.
