/**
 * Environment-free instruction builders.
 *
 * Thin composition helpers over the generated instruction builders: they derive
 * every PDA and associated token account from the program's fixed seeds, so a
 * caller only supplies the signing authority and the mint addresses.
 *
 * The authority is taken as a plain {@link Address} (not a signer) to keep these
 * builders environment-free. It is wrapped in a noop
 * signer so the account is marked as a signer in the built instruction; the
 * caller provides the real signature at send time.
 */

import {
  AccountRole,
  createNoopSigner,
  type Address,
  type Instruction
} from '@solana/kit';
import {
  findAssociatedTokenPda,
  TOKEN_PROGRAM_ADDRESS
} from '@solana-program/token';
import {
  getCancelPublicAutomationInstructionAsync,
  getClaimSatsInstructionAsync,
  getClaimTokenInstructionAsync,
  getClaimUsdInstructionAsync,
  getSetMinerTagInstruction,
  getCreatePublicAutomationInstructionAsync,
  getDeployPublicInstructionAsync,
  getExchangeAffiliatePointsInstruction,
  getExecutePublicAutomationInstructionAsync,
  getSetAffiliateRateInstruction,
  getSettleDeployPublicInstructionAsync,
  getTopUpPublicAutomationInstructionAsync,
  type AutomationStrategyArgs
} from './generated';
import {
  getAffiliateAddress,
  getAffiliateTagAddress,
  getBoardAddress,
  getEventAuthorityAddress,
  getMinerAddress,
  getPublicAutomationAddress,
  getPublicDeploymentAddress,
  getRoundAddress,
  getSatrushConfigAddress,
  getTokenVaultAddress,
  getTreasuryAddress
} from './pda';
import { getRngRemainingAccounts, withRemainingAccounts } from './utils/rng';
import { SATRUSH_PROGRAM_ADDRESS } from './generated';

/**
 * `deploy_public`: stake `amount` USD (base units, gross of fees) on the tiles
 * in `selectionMask` for round `roundId`, as the miner `authority`. The round
 * must be the board's current one and open for deploys; the miner profile and
 * deployment record PDAs are created by the instruction.
 */
export async function buildDeployPublicInstruction(
  authority: Address,
  usdMint: Address,
  roundId: number,
  selectionMask: number,
  amount: number | bigint,
  affiliateAuthority?: Address
): Promise<Instruction> {
  const [authorityUsdAta] = await findAssociatedTokenPda({
    owner: authority,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await buildDeployPublicInstructionWithFunding(
    authority,
    usdMint,
    roundId,
    selectionMask,
    amount,
    authorityUsdAta,
    false,
    affiliateAuthority
  );
}

/**
 * `deploy_public` funded from the miner's grubstake balance: the stake is
 * pulled from the miner PDA's USD ATA and no hashrate is earned; settled USD
 * winnings return to the grubstake.
 */
export async function buildDeployPublicGrubstakeInstruction(
  authority: Address,
  usdMint: Address,
  roundId: number,
  selectionMask: number,
  amount: number | bigint,
  affiliateAuthority?: Address
): Promise<Instruction> {
  const [miner] = await getMinerAddress(authority);
  const [minerUsdAta] = await findAssociatedTokenPda({
    owner: miner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await buildDeployPublicInstructionWithFunding(
    authority,
    usdMint,
    roundId,
    selectionMask,
    amount,
    minerUsdAta,
    true,
    affiliateAuthority
  );
}

async function buildDeployPublicInstructionWithFunding(
  authority: Address,
  usdMint: Address,
  roundId: number,
  selectionMask: number,
  amount: number | bigint,
  fundingUsdAta: Address,
  isGrubstakeFunded: boolean,
  affiliateAuthority?: Address
): Promise<Instruction> {
  const [round] = await getRoundAddress(roundId);
  const [publicDeployment] = await getPublicDeploymentAddress(
    authority,
    roundId
  );
  const [eventAuthority] = await getEventAuthorityAddress();

  // A round's first entry activates it and arms the round rotor at the new
  // end slot via CPI, which needs the rng accounts appended.
  return withRemainingAccounts(
    await getDeployPublicInstructionAsync({
      authority: createNoopSigner(authority),
      usdMint,
      round,
      authorityUsdAta: fundingUsdAta,
      publicDeployment,
      selectionMask,
      amount,
      isGrubstakeFunded,
      affiliate: await resolveAffiliate(affiliateAuthority),
      eventAuthority,
      program: SATRUSH_PROGRAM_ADDRESS
    }),
    await getRngRemainingAccounts()
  );
}

/**
 * Resolve an optional affiliate authority to its PDA. Omitting it leaves the
 * account unset, which the generated client encodes as the program address —
 * the deploy then succeeds and simply accrues nothing.
 */
async function resolveAffiliate(
  affiliateAuthority?: Address
): Promise<Address | undefined> {
  if (affiliateAuthority === undefined) return undefined;
  const [affiliate] = await getAffiliateAddress(affiliateAuthority);
  return affiliate;
}

/**
 * `settle_deploy_public`: settle `deploymentAuthority`'s deployment in a
 * Settled round. `authority` signs — the deployment owner, or the round
 * authority when settling automation-created deployments. `rentRecipient`
 * must be the round authority for automated deployments (it fronted the
 * deployment rent at execute) and the deployment owner for manual ones.
 * `affiliate` is the miner's bound affiliate account (`Miner.affiliate`):
 * required whenever the deployment's `affiliatePointsUsdAmount` is non-zero
 * (a referred, wallet-funded play — settlement credits the points to the
 * affiliate), ignored by the program otherwise.
 */
export async function buildSettleDeployPublicInstruction(
  authority: Address,
  deploymentAuthority: Address,
  rentRecipient: Address,
  usdMint: Address,
  btcMint: Address,
  tokenMint: Address,
  roundId: number,
  affiliate?: Address
): Promise<Instruction> {
  const [round] = await getRoundAddress(roundId);
  const [publicDeployment] = await getPublicDeploymentAddress(
    deploymentAuthority,
    roundId
  );
  const [miner] = await getMinerAddress(deploymentAuthority);
  const [publicAutomation] =
    await getPublicAutomationAddress(deploymentAuthority);
  const [eventAuthority] = await getEventAuthorityAddress();
  const [automationUsdAta] = await findAssociatedTokenPda({
    owner: publicAutomation,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  const [minerUsdAta] = await findAssociatedTokenPda({
    owner: miner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  // The generated code does not derive the board ATAs, so they are derived here.
  const [board] = await getBoardAddress();
  const [[boardUsdAta], [boardBtcAta]] = await Promise.all([
    findAssociatedTokenPda({
      owner: board,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: usdMint
    }),
    findAssociatedTokenPda({
      owner: board,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: btcMint
    })
  ]);
  const [tokenVault] = await getTokenVaultAddress();
  const [[boardTokenAta], [tokenVaultTokenAta]] = await Promise.all([
    findAssociatedTokenPda({
      owner: board,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: tokenMint
    }),
    findAssociatedTokenPda({
      owner: tokenVault,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: tokenMint
    })
  ]);
  const instruction = await getSettleDeployPublicInstructionAsync({
    authority: createNoopSigner(authority),
    rentRecipient,
    round,
    publicDeployment,
    miner,
    publicAutomation,
    automationUsdAta,
    minerUsdAta,
    affiliate,
    btcMint,
    usdMint,
    boardUsdAta,
    boardBtcAta,
    tokenVault,
    eventAuthority,
    program: SATRUSH_PROGRAM_ADDRESS
  });
  // The token accounts are passed as remaining accounts; the program checks
  // every address.
  // Order matters: token mint, board token ATA, token vault token ATA.
  return withRemainingAccounts(instruction, [
    { address: tokenMint, role: AccountRole.READONLY },
    { address: boardTokenAta, role: AccountRole.WRITABLE },
    { address: tokenVaultTokenAta, role: AccountRole.WRITABLE }
  ]);
}

/**
 * `claim_sats`: redeem `shares` of the miner `authority`'s sats vault shares
 * for BTC and, coupled to it, the same fraction of their token vault shares
 * for SatRush tokens. The exit fee is withheld in each vault; the net BTC and
 * tokens transfer to the authority's token accounts.
 */
export async function buildClaimSatsInstruction(
  authority: Address,
  btcMint: Address,
  tokenMint: Address,
  shares: number | bigint
): Promise<Instruction> {
  const [eventAuthority] = await getEventAuthorityAddress();
  return await getClaimSatsInstructionAsync({
    authority: createNoopSigner(authority),
    btcMint,
    tokenMint,
    shares,
    eventAuthority,
    program: SATRUSH_PROGRAM_ADDRESS
  });
}

/**
 * `claim_token`: the mirror of `claim_sats` with the token side exact — redeem
 * `tokenShares` for SatRush tokens plus the same fraction of the miner's sats
 * vault shares for BTC (zero for a miner who never won BTC).
 */
export async function buildClaimTokenInstruction(
  authority: Address,
  tokenMint: Address,
  btcMint: Address,
  tokenShares: number | bigint
): Promise<Instruction> {
  const [eventAuthority] = await getEventAuthorityAddress();
  return await getClaimTokenInstructionAsync({
    authority: createNoopSigner(authority),
    tokenMint,
    btcMint,
    tokenShares,
    eventAuthority,
    program: SATRUSH_PROGRAM_ADDRESS
  });
}

/**
 * `claim_usd`: withdraw `amount` of the miner `authority`'s unclaimed USD
 * winnings from the board's USD pool to the authority's USD account. No exit
 * fee — the full amount transfers.
 */
export async function buildClaimUsdInstruction(
  authority: Address,
  usdMint: Address,
  amount: number | bigint
): Promise<Instruction> {
  return await getClaimUsdInstructionAsync({
    authority: createNoopSigner(authority),
    usdMint,
    amount
  });
}

/**
 * `create_public_automation`: escrow `depositUsdAmount` and configure the crank
 * to deploy `perRoundUsdAmount` per round on `authority`'s behalf. One
 * automation per authority.
 *
 * `selectionMask` must be a non-empty 21-bit mask for `Static` (used every
 * round) and `Random` (its tile count seeds each generated mask), and exactly
 * `0` for `Discretionary`, where the crank supplies a mask per round.
 */
export async function buildCreatePublicAutomationInstruction(
  authority: Address,
  usdMint: Address,
  strategy: AutomationStrategyArgs,
  selectionMask: number,
  perRoundUsdAmount: number | bigint,
  reload: boolean,
  depositUsdAmount: number | bigint,
  affiliateAuthority?: Address
): Promise<Instruction> {
  const [authorityUsdAta] = await findAssociatedTokenPda({
    owner: authority,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await buildCreatePublicAutomationInstructionWithFunding(
    authority,
    usdMint,
    strategy,
    selectionMask,
    perRoundUsdAmount,
    reload,
    depositUsdAmount,
    authorityUsdAta,
    false,
    affiliateAuthority
  );
}

/**
 * `create_public_automation` funded from the miner's grubstake balance: the
 * deposit is pulled from the miner PDA's USD ATA, and every deployment the
 * automation creates plays as grubstake-funded.
 */
export async function buildCreatePublicAutomationGrubstakeInstruction(
  authority: Address,
  usdMint: Address,
  strategy: AutomationStrategyArgs,
  selectionMask: number,
  perRoundUsdAmount: number | bigint,
  reload: boolean,
  depositUsdAmount: number | bigint
): Promise<Instruction> {
  const [miner] = await getMinerAddress(authority);
  const [minerUsdAta] = await findAssociatedTokenPda({
    owner: miner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await buildCreatePublicAutomationInstructionWithFunding(
    authority,
    usdMint,
    strategy,
    selectionMask,
    perRoundUsdAmount,
    reload,
    depositUsdAmount,
    minerUsdAta,
    true
  );
}

async function buildCreatePublicAutomationInstructionWithFunding(
  authority: Address,
  usdMint: Address,
  strategy: AutomationStrategyArgs,
  selectionMask: number,
  perRoundUsdAmount: number | bigint,
  reload: boolean,
  depositUsdAmount: number | bigint,
  fundingUsdAta: Address,
  isGrubstakeFunded: boolean,
  affiliateAuthority?: Address
): Promise<Instruction> {
  return await getCreatePublicAutomationInstructionAsync({
    authority: createNoopSigner(authority),
    usdMint,
    authorityUsdAta: fundingUsdAta,
    strategy,
    selectionMask,
    perRoundUsdAmount,
    reload,
    depositUsdAmount,
    isGrubstakeFunded,
    affiliate: await resolveAffiliate(affiliateAuthority)
  });
}

/**
 * `top_up_public_automation`: move `amount` USD from `authority`'s account into
 * their automation's escrow, extending how many rounds it can play. For
 * grubstake automations use the grubstake variant — the program only accepts
 * the matching funding source.
 */
export async function buildTopUpPublicAutomationInstruction(
  authority: Address,
  usdMint: Address,
  amount: number | bigint
): Promise<Instruction> {
  const [authorityUsdAta] = await findAssociatedTokenPda({
    owner: authority,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await getTopUpPublicAutomationInstructionAsync({
    authority: createNoopSigner(authority),
    usdMint,
    authorityUsdAta,
    amount
  });
}

/**
 * `top_up_public_automation` for a grubstake automation: `amount` moves from
 * the miner PDA's USD ATA (debiting the grubstake balance) into the escrow.
 */
export async function buildTopUpPublicAutomationGrubstakeInstruction(
  authority: Address,
  usdMint: Address,
  amount: number | bigint
): Promise<Instruction> {
  const [miner] = await getMinerAddress(authority);
  const [minerUsdAta] = await findAssociatedTokenPda({
    owner: miner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await getTopUpPublicAutomationInstructionAsync({
    authority: createNoopSigner(authority),
    usdMint,
    authorityUsdAta: minerUsdAta,
    amount
  });
}

/**
 * `cancel_public_automation`: refund the escrow's full balance and close the
 * automation. Unconditional — deployments already in flight settle later into
 * the miner profile instead of reloading. Grubstake escrows refund into the
 * miner's grubstake instead of the wallet.
 */
export async function buildCancelPublicAutomationInstruction(
  authority: Address,
  usdMint: Address
): Promise<Instruction> {
  const [miner] = await getMinerAddress(authority);
  const [minerUsdAta] = await findAssociatedTokenPda({
    owner: miner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  return await getCancelPublicAutomationInstructionAsync({
    authority: createNoopSigner(authority),
    usdMint,
    minerUsdAta
  });
}

/**
 * `execute_public_automation`: the crank's per-round deploy for
 * `automationAuthority`, funded from their escrow. Signed by the config's round
 * authority, which also pays the deployment's rent and recovers it at settle.
 *
 * `selectionMask` must be supplied for a `Discretionary` automation and omitted
 * (`null`) otherwise — `Static` reuses the stored mask and `Random` generates
 * one on-chain.
 */
export async function buildExecutePublicAutomationInstruction(
  crankAuthority: Address,
  automationAuthority: Address,
  usdMint: Address,
  roundId: number,
  selectionMask: number | null,
  affiliateAuthority?: Address
): Promise<Instruction> {
  const [round] = await getRoundAddress(roundId);
  const [publicAutomation] =
    await getPublicAutomationAddress(automationAuthority);
  const [publicDeployment] = await getPublicDeploymentAddress(
    automationAuthority,
    roundId
  );
  const [miner] = await getMinerAddress(automationAuthority);
  const [board] = await getBoardAddress();

  const usdAta = (owner: Address) =>
    findAssociatedTokenPda({
      owner,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: usdMint
    });
  const [[automationUsdAta], [boardUsdAta]] = await Promise.all([
    usdAta(publicAutomation),
    usdAta(board)
  ]);
  const [eventAuthority] = await getEventAuthorityAddress();

  // Same first-entry rotor arming as a manual deploy.
  return withRemainingAccounts(
    await getExecutePublicAutomationInstructionAsync({
      authority: createNoopSigner(crankAuthority),
      round,
      publicAutomation,
      usdMint,
      automationUsdAta,
      boardUsdAta,
      publicDeployment,
      miner,
      selectionMask,
      affiliate: await resolveAffiliate(affiliateAuthority),
      eventAuthority,
      program: SATRUSH_PROGRAM_ADDRESS
    }),
    await getRngRemainingAccounts()
  );
}

/**
 * `set_miner_tag`: claim `tag` for `authority`, creating the wallet's
 * affiliate identity automatically. The affiliate PDA is seeded by the
 * authority, so a wallet can only ever register once; the tag registry PDA is
 * seeded by the tag, so a taken tag fails at creation.
 */
export async function buildSetMinerTagInstruction(
  authority: Address,
  tag: string
): Promise<Instruction> {
  const [affiliate] = await getAffiliateAddress(authority);
  const [affiliateTag] = await getAffiliateTagAddress(tag);
  return getSetMinerTagInstruction({
    authority: createNoopSigner(authority),
    affiliate,
    affiliateTag,
    tag
  });
}

/**
 * `set_affiliate_rate`: set the affiliate's share of the protocol fee leg, in
 * bps (admin authority only, max 10000). Shapes future accruals; points
 * already earned keep the value they accrued at.
 */
export async function buildSetAffiliateRateInstruction(
  authority: Address,
  affiliateAuthority: Address,
  rateBps: number
): Promise<Instruction> {
  const [satrushConfig] = await getSatrushConfigAddress();
  const [affiliate] = await getAffiliateAddress(affiliateAuthority);
  return getSetAffiliateRateInstruction({
    authority: createNoopSigner(authority),
    satrushConfig,
    affiliate,
    rateBps
  });
}

/**
 * `exchange_affiliate_points`: convert `pointsAmount` of the affiliate's
 * points into a grubstake credit on the affiliate's own miner. Points are USD
 * base units valued at accrual, so the exchange is 1:1.
 *
 * Points become exchangeable only once rotation sweeps them into the treasury,
 * so size this against the treasury's `grubstakeAffiliateReservedUsdAmount`,
 * not the affiliate's own counter.
 */
export async function buildExchangeAffiliatePointsInstruction(
  authority: Address,
  usdMint: Address,
  pointsAmount: number | bigint
): Promise<Instruction> {
  const [satrushConfig] = await getSatrushConfigAddress();
  const [affiliate] = await getAffiliateAddress(authority);
  const [miner] = await getMinerAddress(authority);
  const [treasury] = await getTreasuryAddress();

  const usdAta = (owner: Address) =>
    findAssociatedTokenPda({
      owner,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: usdMint
    });
  const [[treasuryUsdAta], [minerUsdAta]] = await Promise.all([
    usdAta(treasury),
    usdAta(miner)
  ]);

  return getExchangeAffiliatePointsInstruction({
    authority: createNoopSigner(authority),
    satrushConfig,
    affiliate,
    miner,
    treasury,
    usdMint,
    treasuryUsdAta,
    minerUsdAta,
    pointsAmount
  });
}
