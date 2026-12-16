//! Environment-free instruction builders.
//!
//! Thin composition helpers over the generated instruction structs: they derive
//! every PDA and associated token account from the program's fixed seeds, so a
//! caller only supplies the signing authority and the mint addresses.

use crate::instructions::{
    AirdropToken, AirdropTokenInstructionArgs, AirdropUsd, AirdropUsdInstructionArgs, BuybackBurnToken,
    BuybackBurnTokenInstructionArgs, CancelPublicAutomation, ClaimGrubstakeAirdrop, ClaimSats,
    ClaimSatsInstructionArgs, ClaimToken, ClaimTokenInstructionArgs, ClaimUsd, ClaimUsdInstructionArgs, CloseRound,
    CreateBoard, CreateEpochVault, CreateGrubstakeAirdrop, CreateGrubstakeAirdropInstructionArgs, CreateOneBtcVault,
    CreatePublicAutomation, CreatePublicAutomationInstructionArgs, CreateSatrushConfig,
    CreateSatrushConfigInstructionArgs, CreateSatsVault, CreateTokenVault, CreateTreasury, DeployPublic,
    DeployPublicInstructionArgs, DepositGrubstake, DepositGrubstakeInstructionArgs, ExchangeAffiliatePoints,
    ExchangeAffiliatePointsInstructionArgs, ExecutePublicAutomation, ExecutePublicAutomationInstructionArgs,
    FundEpochVault, FundEpochVaultInstructionArgs, OpenEpochDrawIteration, ReclaimGrubstakeAirdrop,
    ReclaimGrubstakeAutomation, ReclaimMinerGrubstake, RotateRound, SetAffiliateRate, SetAffiliateRateInstructionArgs,
    SetMinerTag, SetMinerTagInstructionArgs, SettleDeployPublic, SwapRoundStake, SwapRoundStakeInstructionArgs,
    TopUpPublicAutomation, TopUpPublicAutomationInstructionArgs, UpdateBoardRoundDuration,
    UpdateBoardRoundDurationInstructionArgs, UpdateBuybacksAuthority, UpdateBuybacksAuthorityInstructionArgs,
    UpdateDeployFees, UpdateDeployFeesInstructionArgs, UpdateDeploymentSettleGraceDuration,
    UpdateDeploymentSettleGraceDurationInstructionArgs, UpdateEpochVaultIterationDuration,
    UpdateEpochVaultIterationDurationInstructionArgs, UpdateFlags, UpdateFlagsInstructionArgs,
    UpdateMinDeployUsdAmount, UpdateMinDeployUsdAmountInstructionArgs, UpdateStrikeTriggerModulus,
    UpdateStrikeTriggerModulusInstructionArgs, UpdateUnclaimedHashrateBps, UpdateUnclaimedHashrateBpsInstructionArgs,
    WithdrawGrubstake, WithdrawGrubstakeInstructionArgs,
};
use crate::types::AutomationStrategy;
use crate::{
    get_affiliate_address, get_affiliate_tag_address, get_board_address, get_epoch_vault_address,
    get_epoch_vault_iteration_address, get_event_authority_address, get_miner_address, get_one_btc_vault_address,
    get_one_btc_vault_iteration_address, get_public_automation_address, get_public_deployment_address,
    get_round_address, get_satrush_config_address, get_sats_vault_address, get_token_vault_address,
    get_treasury_address, ASSOCIATED_TOKEN_PROGRAM_ID, SLOT_HASHES_ID, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID,
};
use solana_instruction::{AccountMeta, Instruction};
use solana_pubkey::Pubkey;

/// Derive the canonical associated token account for `wallet` holding `mint`.
pub fn get_associated_token_address(wallet: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[wallet.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
        &ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    .0
}

/// `create_satrush_config`: the config PDA holding authorities, mints and fee
/// parameters. `authority` pays and must equal the program's upgrade authority.
pub fn get_create_satrush_config_instruction(
    authority: Pubkey,
    args: CreateSatrushConfigInstructionArgs,
) -> Instruction {
    CreateSatrushConfig {
        authority,
        satrush_config: get_satrush_config_address().0,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(args)
}

/// `create_board`: the board singleton, its USD/BTC pools and the initial round
/// (id 1). Signed by the config's admin authority.
pub fn get_create_board_instruction(authority: Pubkey, usd_mint: Pubkey, btc_mint: Pubkey) -> Instruction {
    let board = get_board_address().0;
    CreateBoard {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        initial_round: get_round_address(1).0,
        usd_mint,
        btc_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        board_btc_ata: get_associated_token_address(&board, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `update_board_round_duration`: overwrite the board's `round_duration` (slots).
/// Applies to future round activations only; the active round keeps its window.
/// Signed by the config's admin authority.
pub fn get_update_board_round_duration_instruction(authority: Pubkey, new_round_duration: u32) -> Instruction {
    UpdateBoardRoundDuration {
        authority,
        satrush_config: get_satrush_config_address().0,
        board: get_board_address().0,
    }
    .instruction(UpdateBoardRoundDurationInstructionArgs { new_round_duration })
}

/// `update_min_deploy_usd_amount`: overwrite the config's minimum gross deploy
/// size (USD mint base units). Applies to every subsequent manual deploy,
/// automation creation and automation execution. Signed by the config's admin
/// authority.
pub fn get_update_min_deploy_usd_amount_instruction(authority: Pubkey, new_min_deploy_usd_amount: u64) -> Instruction {
    UpdateMinDeployUsdAmount {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateMinDeployUsdAmountInstructionArgs {
        new_min_deploy_usd_amount,
    })
}

/// `update_unclaimed_hashrate_bps`: overwrite the config's deferred hashrate
/// bonus ratio (bps of each settled play's reward). Signed by the config's
/// admin authority.
pub fn get_update_unclaimed_hashrate_bps_instruction(
    authority: Pubkey,
    new_unclaimed_hashrate_bps: u32,
) -> Instruction {
    UpdateUnclaimedHashrateBps {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateUnclaimedHashrateBpsInstructionArgs {
        new_unclaimed_hashrate_bps,
    })
}

/// `update_deploy_fees`: atomically overwrite the six configurable fee legs.
/// The protocol leg must be above zero and the six must sum to exactly 1,100
/// bps (11%); the split may vary but the total never changes. The seventh
/// leg, the 1% round sats, is fixed in the program. Signed by the config's
/// admin authority.
pub fn get_update_deploy_fees_instruction(
    authority: Pubkey,
    new_strike_fee_bps: u32,
    new_epoch_fee_bps: u32,
    new_one_btc_fee_bps: u32,
    new_protocol_fee_bps: u32,
    new_buybacks_fee_bps: u32,
    new_staking_fee_bps: u32,
) -> Instruction {
    UpdateDeployFees {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateDeployFeesInstructionArgs {
        new_strike_fee_bps,
        new_epoch_fee_bps,
        new_one_btc_fee_bps,
        new_protocol_fee_bps,
        new_buybacks_fee_bps,
        new_staking_fee_bps,
    })
}

/// `update_epoch_vault_iteration_duration`: overwrite the config's epoch vault
/// iteration length (slots). Applies to the currently accumulating iteration
/// immediately. Signed by the config's admin authority.
pub fn get_update_epoch_vault_iteration_duration_instruction(
    authority: Pubkey,
    new_iteration_duration: u64,
) -> Instruction {
    UpdateEpochVaultIterationDuration {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateEpochVaultIterationDurationInstructionArgs { new_iteration_duration })
}

/// `update_strike_trigger_modulus`: admin retunes the Sat Strike odds (the
/// jackpot fires when `rng % modulus == 0`). Signed by the config's admin
/// authority.
pub fn get_update_strike_trigger_modulus_instruction(authority: Pubkey, new_modulus: u16) -> Instruction {
    UpdateStrikeTriggerModulus {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateStrikeTriggerModulusInstructionArgs { new_modulus })
}

/// `update_flags`: admin replaces the config's feature pause bits (`FLAG_*`;
/// a set bit disables its feature). Signed by the config's admin authority.
pub fn get_update_flags_instruction(authority: Pubkey, new_flags: u8) -> Instruction {
    UpdateFlags {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateFlagsInstructionArgs { new_flags })
}

/// `update_buybacks_authority`: the config's owner hands `buyback_burn_token`
/// to `new_buybacks_authority`. Refused for the all-zero address.
pub fn get_update_buybacks_authority_instruction(authority: Pubkey, new_buybacks_authority: Pubkey) -> Instruction {
    UpdateBuybacksAuthority {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateBuybacksAuthorityInstructionArgs { new_buybacks_authority })
}

/// `fund_epoch_vault`: the admin adds a prize to the Epoch Vault's pool while
/// the current draw iteration is pending or open, from its own token accounts. Zero
/// amounts are skipped; at least one must be above zero.
#[allow(clippy::too_many_arguments)]
pub fn get_fund_epoch_vault_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    iteration_id: u32,
    usd_amount: u64,
    btc_amount: u64,
    token_amount: u64,
) -> Instruction {
    let epoch_vault = get_epoch_vault_address().0;
    FundEpochVault {
        authority,
        satrush_config: get_satrush_config_address().0,
        epoch_vault,
        epoch_vault_iteration: get_epoch_vault_iteration_address(iteration_id).0,
        usd_mint,
        btc_mint,
        token_mint,
        authority_usd_ata: get_associated_token_address(&authority, &usd_mint),
        authority_btc_ata: get_associated_token_address(&authority, &btc_mint),
        authority_token_ata: get_associated_token_address(&authority, &token_mint),
        epoch_vault_usd_ata: get_associated_token_address(&epoch_vault, &usd_mint),
        epoch_vault_btc_ata: get_associated_token_address(&epoch_vault, &btc_mint),
        epoch_vault_token_ata: get_associated_token_address(&epoch_vault, &token_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction(FundEpochVaultInstructionArgs {
        usd_amount,
        btc_amount,
        token_amount,
    })
}

/// `open_epoch_draw_iteration`: the admin opens the pending draw iteration
/// `iteration_id`. Passes the previous iteration and the epoch rotor's arm
/// accounts.
pub fn get_open_epoch_draw_iteration_instruction(authority: Pubkey, iteration_id: u32) -> Instruction {
    OpenEpochDrawIteration {
        authority,
        satrush_config: get_satrush_config_address().0,
        epoch_vault: get_epoch_vault_address().0,
        epoch_vault_iteration: get_epoch_vault_iteration_address(iteration_id).0,
        previous_epoch_vault_iteration: get_epoch_vault_iteration_address(iteration_id.wrapping_sub(1)).0,
    }
    .instruction_with_remaining_accounts(&crate::rng::get_rng_remaining_accounts_for(crate::rng::EPOCH_ROTOR_TAG))
}

/// `update_deployment_settle_grace_duration`: admin retunes the settle grace
/// window (slots after a round settles before stale deployments may be
/// force-cleaned; 0 disables cleanup).
pub fn get_update_deployment_settle_grace_duration_instruction(
    authority: Pubkey,
    new_grace_duration: u64,
) -> Instruction {
    UpdateDeploymentSettleGraceDuration {
        authority,
        satrush_config: get_satrush_config_address().0,
    }
    .instruction(UpdateDeploymentSettleGraceDurationInstructionArgs { new_grace_duration })
}

/// `create_epoch_vault`: the epoch vault singleton, its USD/BTC pools and the
/// first iteration (id 1).
pub fn get_create_epoch_vault_instruction(authority: Pubkey, usd_mint: Pubkey, btc_mint: Pubkey) -> Instruction {
    let epoch_vault = get_epoch_vault_address().0;
    CreateEpochVault {
        authority,
        satrush_config: get_satrush_config_address().0,
        epoch_vault,
        epoch_vault_iteration: get_epoch_vault_iteration_address(1).0,
        usd_mint,
        btc_mint,
        epoch_vault_usd_ata: get_associated_token_address(&epoch_vault, &usd_mint),
        epoch_vault_btc_ata: get_associated_token_address(&epoch_vault, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `create_one_btc_vault`: the 1 BTC vault singleton, its USD/BTC pools and the
/// first iteration (id 1).
pub fn get_create_one_btc_vault_instruction(authority: Pubkey, usd_mint: Pubkey, btc_mint: Pubkey) -> Instruction {
    let one_btc_vault = get_one_btc_vault_address().0;
    CreateOneBtcVault {
        authority,
        satrush_config: get_satrush_config_address().0,
        one_btc_vault,
        one_btc_vault_iteration: get_one_btc_vault_iteration_address(1).0,
        usd_mint,
        btc_mint,
        one_btc_vault_usd_ata: get_associated_token_address(&one_btc_vault, &usd_mint),
        one_btc_vault_btc_ata: get_associated_token_address(&one_btc_vault, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `create_treasury`: the treasury singleton and its USD fee pool.
pub fn get_create_treasury_instruction(authority: Pubkey, usd_mint: Pubkey) -> Instruction {
    let treasury = get_treasury_address().0;
    CreateTreasury {
        authority,
        satrush_config: get_satrush_config_address().0,
        treasury,
        usd_mint,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `deploy_public`: stake `amount` USD (base units; all fees are deducted from
/// it, so the miner parts with exactly `amount`) on the tiles
/// in `selection_mask` for round `round_id`, as the miner `authority`. The round
/// must be the board's current one and open for deploys; the miner profile and
/// deployment record PDAs are created by the instruction.
pub fn get_deploy_public_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: u32,
    amount: u64,
) -> Instruction {
    let funding_usd_ata = get_associated_token_address(&authority, &usd_mint);
    build_deploy_public_instruction(authority, usd_mint, round_id, selection_mask, amount, funding_usd_ata, false, None)
}

/// `deploy_public` carrying the affiliate account of `affiliate_authority`:
/// binds the miner when this deploy creates it, and accrues the affiliate's
/// rate share of the deploy's protocol fee leg
/// (`protocol_fee × rate_bps / 10_000`) as points.
pub fn get_deploy_public_with_affiliate_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: u32,
    amount: u64,
    affiliate_authority: Pubkey,
) -> Instruction {
    let funding_usd_ata = get_associated_token_address(&authority, &usd_mint);
    build_deploy_public_instruction(
        authority,
        usd_mint,
        round_id,
        selection_mask,
        amount,
        funding_usd_ata,
        false,
        Some(get_affiliate_address(affiliate_authority).0),
    )
}

/// `deploy_public` funded from the miner's grubstake balance: the stake is
/// pulled from the miner PDA's USD ATA and no hashrate is earned; settled USD
/// winnings return to the grubstake.
pub fn get_deploy_public_grubstake_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: u32,
    amount: u64,
) -> Instruction {
    let miner = get_miner_address(authority).0;
    let funding_usd_ata = get_associated_token_address(&miner, &usd_mint);
    build_deploy_public_instruction(authority, usd_mint, round_id, selection_mask, amount, funding_usd_ata, true, None)
}

/// Grubstake-funded `deploy_public` carrying the affiliate account of
/// `affiliate_authority`. The affiliate must match the miner's bound tag;
/// bonus-funded deploys accrue no points.
pub fn get_deploy_public_grubstake_with_affiliate_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: u32,
    amount: u64,
    affiliate_authority: Pubkey,
) -> Instruction {
    let miner = get_miner_address(authority).0;
    let funding_usd_ata = get_associated_token_address(&miner, &usd_mint);
    build_deploy_public_instruction(
        authority,
        usd_mint,
        round_id,
        selection_mask,
        amount,
        funding_usd_ata,
        true,
        Some(get_affiliate_address(affiliate_authority).0),
    )
}

#[allow(clippy::too_many_arguments)]
fn build_deploy_public_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: u32,
    amount: u64,
    funding_usd_ata: Pubkey,
    is_grubstake_funded: bool,
    affiliate: Option<Pubkey>,
) -> Instruction {
    let board = get_board_address().0;

    DeployPublic {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        usd_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        authority_usd_ata: funding_usd_ata,
        round: get_round_address(round_id).0,
        public_deployment: get_public_deployment_address(authority, round_id).0,
        miner: get_miner_address(authority).0,
        affiliate,
        token_program: TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction_with_remaining_accounts(
        DeployPublicInstructionArgs {
            selection_mask,
            amount,
            is_grubstake_funded,
        },
        // Always carried: when this deploy is the round's first entry it arms
        // the round rotor via CPI, and the caller cannot know in advance.
        &crate::rng::get_rng_remaining_accounts(),
    )
}

/// `rotate_round`: reveal `current_round_id`'s winning tile, sweep the round's
/// accumulated fee legs from the board pool to the epoch/1 BTC/treasury pools
/// (plus, on a strike trigger, the strike skim's USD and BTC legs to the epoch
/// vault), and deploy round `current_round_id + 1` as the board's new active
/// round. Signed by the config's round authority; valid once the round's
/// window elapsed.
pub fn get_rotate_round_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    oracle_pool: Pubkey,
    current_round_id: u32,
) -> Instruction {
    let board = get_board_address().0;
    let epoch_vault = get_epoch_vault_address().0;
    let one_btc_vault = get_one_btc_vault_address().0;
    let treasury = get_treasury_address().0;

    let mut instruction = RotateRound {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        current_round: get_round_address(current_round_id).0,
        next_round: get_round_address(current_round_id + 1).0,
        usd_mint,
        btc_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        board_btc_ata: get_associated_token_address(&board, &btc_mint),
        epoch_vault,
        epoch_vault_usd_ata: get_associated_token_address(&epoch_vault, &usd_mint),
        epoch_vault_btc_ata: get_associated_token_address(&epoch_vault, &btc_mint),
        one_btc_vault,
        one_btc_vault_usd_ata: get_associated_token_address(&one_btc_vault, &usd_mint),
        treasury,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        round_rotor: crate::rng::get_rotor_address(crate::rng::ROUND_ROTOR_TAG).0,
        token_program: TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction();
    // The token-side accounts are passed as remaining accounts; the program
    // checks every address. Order matters.
    instruction
        .accounts
        .extend(get_rotate_round_remaining_accounts(token_mint, oracle_pool));
    instruction
}

/// The nine remaining accounts `rotate_round` takes, in order: the board's
/// token ATA, the epoch vault's token ATA, the token mint, then the
/// satrush-mint program, its config, mine, oracle and authority PDAs, and the
/// Orca pool it prices the token on.
pub fn get_rotate_round_remaining_accounts(token_mint: Pubkey, oracle_pool: Pubkey) -> Vec<AccountMeta> {
    let board = get_board_address().0;
    let epoch_vault = get_epoch_vault_address().0;
    vec![
        AccountMeta::new(get_associated_token_address(&board, &token_mint), false),
        AccountMeta::new(get_associated_token_address(&epoch_vault, &token_mint), false),
        AccountMeta::new(token_mint, false),
        AccountMeta::new_readonly(crate::mint::SATRUSH_MINT_PROGRAM_ID, false),
        AccountMeta::new_readonly(crate::mint::get_satmint_config_address().0, false),
        AccountMeta::new(crate::mint::get_satmint_mine_address().0, false),
        AccountMeta::new(crate::mint::get_satmint_oracle_address().0, false),
        AccountMeta::new_readonly(crate::mint::get_satmint_authority_address().0, false),
        AccountMeta::new_readonly(oracle_pool, false),
    ]
}

/// `swap_round_stake`: swap the sats leg of revealed round `round_id` into
/// BTC for the round's winners through `swap_program` (the route's accounts
/// appended as remaining accounts, `swap_data` relayed verbatim) and settle
/// the round. One swap per round: it may spend up to the round's
/// `sats_pending_usd_amount`, and what it leaves is carried on the board into
/// the next round's sats budget. Signed by the config's game authority.
#[allow(clippy::too_many_arguments)]
pub fn get_swap_round_stake_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    round_id: u32,
    min_btc_out: u64,
    swap_program: Pubkey,
    swap_data: Vec<u8>,
    route_accounts: &[AccountMeta],
) -> Instruction {
    let board = get_board_address().0;
    SwapRoundStake {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        round: get_round_address(round_id).0,
        usd_mint,
        btc_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        board_btc_ata: get_associated_token_address(&board, &btc_mint),
        swap_program,
        token_program: TOKEN_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction_with_remaining_accounts(SwapRoundStakeInstructionArgs { min_btc_out, swap_data }, route_accounts)
}

/// `swap_round_stake` as a release: for a revealed round whose sats budget
/// cannot buy one BTC unit (the quote is zero, or no route takes the amount).
/// No swap is made (empty `swap_data`, no route): the whole budget is carried
/// on the board into the next round's sats budget and the round settles with
/// no sats. Signed by the config's game authority.
pub fn get_release_round_sats_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    round_id: u32,
    swap_program: Pubkey,
) -> Instruction {
    get_swap_round_stake_instruction(authority, usd_mint, btc_mint, round_id, 0, swap_program, Vec::new(), &[])
}

/// `buyback_burn_token`: swap the treasury's whole token buybacks USD balance
/// into SatRush tokens through `swap_program` (route appended as remaining
/// accounts, `swap_data` relayed verbatim) and burn every token bought.
/// Signed by the config's buybacks authority. Besides `min_token_out`, the
/// program holds the swap to the mint oracle: it may pay at most 5% above the
/// lower of the oracle's last observed price and its 1-hour TWAP, and the
/// oracle must have been observed (a round rotated) within the last ten
/// minutes.
pub fn get_buyback_burn_token_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    token_mint: Pubkey,
    min_token_out: u64,
    swap_program: Pubkey,
    swap_data: Vec<u8>,
    route_accounts: &[AccountMeta],
) -> Instruction {
    let treasury = get_treasury_address().0;
    BuybackBurnToken {
        authority,
        satrush_config: get_satrush_config_address().0,
        treasury,
        usd_mint,
        token_mint,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        treasury_token_ata: get_associated_token_address(&treasury, &token_mint),
        mint_oracle: crate::mint::get_satmint_oracle_address().0,
        swap_program,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction_with_remaining_accounts(
        BuybackBurnTokenInstructionArgs {
            min_token_out,
            swap_data,
        },
        route_accounts,
    )
}

/// `settle_deploy_public`: settle `deployment_authority`'s deployment in a
/// Settled round. `authority` signs (the owner, or the round authority for
/// automated deployments); `rent_recipient` must be the round authority for
/// automated deployments and the owner for manual ones. Deployments carrying
/// affiliate points (a referred, wallet-funded play) must be settled with
/// `get_settle_deploy_public_with_affiliate_instruction` instead.
pub fn get_settle_deploy_public_instruction(
    authority: Pubkey,
    deployment_authority: Pubkey,
    rent_recipient: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    round_id: u32,
) -> Instruction {
    build_settle_deploy_public_instruction(
        authority,
        deployment_authority,
        rent_recipient,
        usd_mint,
        btc_mint,
        token_mint,
        round_id,
        None,
    )
}

/// `settle_deploy_public` carrying `affiliate` — the miner's bound affiliate
/// account (`Miner::affiliate`), credited with the points the deployment
/// froze at deploy. Required for any deployment whose
/// `affiliate_points_usd_amount` is non-zero; ignored by the program
/// otherwise.
#[allow(clippy::too_many_arguments)]
pub fn get_settle_deploy_public_with_affiliate_instruction(
    authority: Pubkey,
    deployment_authority: Pubkey,
    rent_recipient: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    round_id: u32,
    affiliate: Pubkey,
) -> Instruction {
    build_settle_deploy_public_instruction(
        authority,
        deployment_authority,
        rent_recipient,
        usd_mint,
        btc_mint,
        token_mint,
        round_id,
        Some(affiliate),
    )
}

#[allow(clippy::too_many_arguments)]
fn build_settle_deploy_public_instruction(
    authority: Pubkey,
    deployment_authority: Pubkey,
    rent_recipient: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    round_id: u32,
    affiliate: Option<Pubkey>,
) -> Instruction {
    let board = get_board_address().0;
    let sats_vault = get_sats_vault_address().0;
    let token_vault = get_token_vault_address().0;
    let public_automation = get_public_automation_address(deployment_authority).0;
    let miner = get_miner_address(deployment_authority).0;
    let mut instruction = SettleDeployPublic {
        authority,
        rent_recipient,
        satrush_config: get_satrush_config_address().0,
        round: get_round_address(round_id).0,
        board,
        public_deployment: get_public_deployment_address(deployment_authority, round_id).0,
        miner,
        public_automation,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        miner_usd_ata: get_associated_token_address(&miner, &usd_mint),
        affiliate,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        sats_vault,
        btc_mint,
        usd_mint,
        board_btc_ata: get_associated_token_address(&board, &btc_mint),
        sats_vault_btc_ata: get_associated_token_address(&sats_vault, &btc_mint),
        token_vault,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction();
    // The token accounts are passed as remaining accounts; the program checks
    // every address. Order matters.
    instruction
        .accounts
        .extend(get_settle_deploy_public_remaining_accounts(token_mint));
    instruction
}

/// The three remaining accounts `settle_deploy_public` takes, in order: the
/// token mint, the board's token ATA, and the token vault's token ATA.
pub fn get_settle_deploy_public_remaining_accounts(token_mint: Pubkey) -> Vec<AccountMeta> {
    let board = get_board_address().0;
    let token_vault = get_token_vault_address().0;
    vec![
        AccountMeta::new_readonly(token_mint, false),
        AccountMeta::new(get_associated_token_address(&board, &token_mint), false),
        AccountMeta::new(get_associated_token_address(&token_vault, &token_mint), false),
    ]
}

/// `create_public_automation`: escrow `deposit_usd_amount` and configure the
/// crank to deploy `per_round_usd_amount` per round with the given strategy.
/// One automation per authority.
#[allow(clippy::too_many_arguments)]
pub fn get_create_public_automation_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    strategy: AutomationStrategy,
    selection_mask: u32,
    per_round_usd_amount: u64,
    reload: bool,
    deposit_usd_amount: u64,
) -> Instruction {
    let funding_usd_ata = get_associated_token_address(&authority, &usd_mint);
    build_create_public_automation_instruction(
        authority,
        usd_mint,
        strategy,
        selection_mask,
        per_round_usd_amount,
        reload,
        deposit_usd_amount,
        funding_usd_ata,
        false,
        None,
    )
}

/// `create_public_automation` carrying the affiliate account of
/// `affiliate_authority`: binds the miner when this creation initializes it.
/// The deposit itself accrues no points — volume accrues at execution.
#[allow(clippy::too_many_arguments)]
pub fn get_create_public_automation_with_affiliate_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    strategy: AutomationStrategy,
    selection_mask: u32,
    per_round_usd_amount: u64,
    reload: bool,
    deposit_usd_amount: u64,
    affiliate_authority: Pubkey,
) -> Instruction {
    let funding_usd_ata = get_associated_token_address(&authority, &usd_mint);
    build_create_public_automation_instruction(
        authority,
        usd_mint,
        strategy,
        selection_mask,
        per_round_usd_amount,
        reload,
        deposit_usd_amount,
        funding_usd_ata,
        false,
        Some(get_affiliate_address(affiliate_authority).0),
    )
}

/// `create_public_automation` funded from the miner's grubstake balance: the
/// deposit is pulled from the miner PDA's USD ATA, and every deployment the
/// automation creates plays as grubstake-funded.
#[allow(clippy::too_many_arguments)]
pub fn get_create_public_automation_grubstake_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    strategy: AutomationStrategy,
    selection_mask: u32,
    per_round_usd_amount: u64,
    reload: bool,
    deposit_usd_amount: u64,
) -> Instruction {
    let miner = get_miner_address(authority).0;
    let funding_usd_ata = get_associated_token_address(&miner, &usd_mint);
    build_create_public_automation_instruction(
        authority,
        usd_mint,
        strategy,
        selection_mask,
        per_round_usd_amount,
        reload,
        deposit_usd_amount,
        funding_usd_ata,
        true,
        None,
    )
}

#[allow(clippy::too_many_arguments)]
fn build_create_public_automation_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    strategy: AutomationStrategy,
    selection_mask: u32,
    per_round_usd_amount: u64,
    reload: bool,
    deposit_usd_amount: u64,
    funding_usd_ata: Pubkey,
    is_grubstake_funded: bool,
    affiliate: Option<Pubkey>,
) -> Instruction {
    let public_automation = get_public_automation_address(authority).0;
    CreatePublicAutomation {
        authority,
        satrush_config: get_satrush_config_address().0,
        public_automation,
        usd_mint,
        authority_usd_ata: funding_usd_ata,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        miner: get_miner_address(authority).0,
        affiliate,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(CreatePublicAutomationInstructionArgs {
        strategy,
        selection_mask,
        per_round_usd_amount,
        reload,
        deposit_usd_amount,
        is_grubstake_funded,
    })
}

/// `top_up_public_automation`: move `amount` USD from the authority's account
/// into the automation's escrow. For grubstake automations use
/// `get_top_up_public_automation_grubstake_instruction` — the program only
/// accepts the matching funding source.
pub fn get_top_up_public_automation_instruction(authority: Pubkey, usd_mint: Pubkey, amount: u64) -> Instruction {
    let funding_usd_ata = get_associated_token_address(&authority, &usd_mint);
    build_top_up_public_automation_instruction(authority, usd_mint, amount, funding_usd_ata)
}

/// `top_up_public_automation` for a grubstake automation: `amount` moves from
/// the miner PDA's USD ATA (debiting the grubstake balance) into the escrow.
pub fn get_top_up_public_automation_grubstake_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    amount: u64,
) -> Instruction {
    let miner = get_miner_address(authority).0;
    let funding_usd_ata = get_associated_token_address(&miner, &usd_mint);
    build_top_up_public_automation_instruction(authority, usd_mint, amount, funding_usd_ata)
}

fn build_top_up_public_automation_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    amount: u64,
    funding_usd_ata: Pubkey,
) -> Instruction {
    let public_automation = get_public_automation_address(authority).0;
    TopUpPublicAutomation {
        authority,
        satrush_config: get_satrush_config_address().0,
        public_automation,
        miner: get_miner_address(authority).0,
        usd_mint,
        authority_usd_ata: funding_usd_ata,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction(TopUpPublicAutomationInstructionArgs { amount })
}

/// `cancel_public_automation`: refund the full escrow balance and close the
/// automation and its token account. Unconditional; in-flight deployments
/// settle to the miner profile later. Grubstake escrows refund into the
/// miner's grubstake instead of the wallet.
pub fn get_cancel_public_automation_instruction(authority: Pubkey, usd_mint: Pubkey) -> Instruction {
    let public_automation = get_public_automation_address(authority).0;
    let miner = get_miner_address(authority).0;
    CancelPublicAutomation {
        authority,
        satrush_config: get_satrush_config_address().0,
        public_automation,
        miner,
        usd_mint,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        authority_usd_ata: get_associated_token_address(&authority, &usd_mint),
        miner_usd_ata: get_associated_token_address(&miner, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `execute_public_automation`: crank-signed per-round deploy funded from
/// `automation_authority`'s escrow. `selection_mask` must be `Some` for
/// Discretionary automations and `None` otherwise.
pub fn get_execute_public_automation_instruction(
    crank_authority: Pubkey,
    automation_authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: Option<u32>,
) -> Instruction {
    let board = get_board_address().0;
    let public_automation = get_public_automation_address(automation_authority).0;

    ExecutePublicAutomation {
        authority: crank_authority,
        satrush_config: get_satrush_config_address().0,
        board,
        round: get_round_address(round_id).0,
        public_automation,
        usd_mint,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        public_deployment: get_public_deployment_address(automation_authority, round_id).0,
        miner: get_miner_address(automation_authority).0,
        affiliate: None,
        slot_hashes: SLOT_HASHES_ID,
        token_program: TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction_with_remaining_accounts(
        ExecutePublicAutomationInstructionArgs { selection_mask },
        // Same first-entry rotor arming as the manual deploy builders.
        &crate::rng::get_rng_remaining_accounts(),
    )
}

/// `execute_public_automation` carrying the affiliate account of
/// `affiliate_authority`, so a bound miner's wallet-funded automation deploy
/// accrues points.
pub fn get_execute_public_automation_with_affiliate_instruction(
    crank_authority: Pubkey,
    automation_authority: Pubkey,
    usd_mint: Pubkey,
    round_id: u32,
    selection_mask: Option<u32>,
    affiliate_authority: Pubkey,
) -> Instruction {
    let board = get_board_address().0;
    let public_automation = get_public_automation_address(automation_authority).0;

    ExecutePublicAutomation {
        authority: crank_authority,
        satrush_config: get_satrush_config_address().0,
        board,
        round: get_round_address(round_id).0,
        public_automation,
        usd_mint,
        automation_usd_ata: get_associated_token_address(&public_automation, &usd_mint),
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        public_deployment: get_public_deployment_address(automation_authority, round_id).0,
        miner: get_miner_address(automation_authority).0,
        affiliate: Some(get_affiliate_address(affiliate_authority).0),
        slot_hashes: SLOT_HASHES_ID,
        token_program: TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction_with_remaining_accounts(
        ExecutePublicAutomationInstructionArgs { selection_mask },
        &crate::rng::get_rng_remaining_accounts(),
    )
}

/// `claim_usd`: withdraw `amount` of the miner `authority`'s unclaimed USD
/// winnings from the board's USD pool to the authority's USD account. No exit
/// fee — the full amount transfers.
pub fn get_claim_usd_instruction(authority: Pubkey, usd_mint: Pubkey, amount: u64) -> Instruction {
    let board = get_board_address().0;
    ClaimUsd {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        miner: get_miner_address(authority).0,
        usd_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        authority_usd_ata: get_associated_token_address(&authority, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(ClaimUsdInstructionArgs { amount })
}

/// `claim_sats`: redeem `shares` of the miner's sats vault shares for BTC and,
/// coupled to it, the same fraction of their token vault shares for SatRush
/// tokens. The exit fee is withheld in each vault; the net BTC and tokens
/// transfer to the authority's token accounts (created if needed).
pub fn get_claim_sats_instruction(authority: Pubkey, btc_mint: Pubkey, token_mint: Pubkey, shares: u64) -> Instruction {
    let sats_vault = get_sats_vault_address().0;
    let token_vault = get_token_vault_address().0;
    ClaimSats {
        authority,
        satrush_config: get_satrush_config_address().0,
        sats_vault,
        token_vault,
        miner: get_miner_address(authority).0,
        btc_mint,
        token_mint,
        sats_vault_btc_ata: get_associated_token_address(&sats_vault, &btc_mint),
        token_vault_token_ata: get_associated_token_address(&token_vault, &token_mint),
        authority_btc_ata: get_associated_token_address(&authority, &btc_mint),
        authority_token_ata: get_associated_token_address(&authority, &token_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction(ClaimSatsInstructionArgs { shares })
}

/// `claim_token`: the mirror of `claim_sats` with the token side exact —
/// redeem `token_shares` for SatRush tokens plus the same fraction of the
/// miner's sats vault shares for BTC (zero for a miner who never won BTC).
pub fn get_claim_token_instruction(
    authority: Pubkey,
    token_mint: Pubkey,
    btc_mint: Pubkey,
    token_shares: u64,
) -> Instruction {
    let sats_vault = get_sats_vault_address().0;
    let token_vault = get_token_vault_address().0;
    ClaimToken {
        authority,
        satrush_config: get_satrush_config_address().0,
        token_vault,
        sats_vault,
        miner: get_miner_address(authority).0,
        token_mint,
        btc_mint,
        token_vault_token_ata: get_associated_token_address(&token_vault, &token_mint),
        sats_vault_btc_ata: get_associated_token_address(&sats_vault, &btc_mint),
        authority_token_ata: get_associated_token_address(&authority, &token_mint),
        authority_btc_ata: get_associated_token_address(&authority, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction(ClaimTokenInstructionArgs { token_shares })
}

/// `airdrop_token`: deposit `token_amount` of `authority`'s SatRush tokens
/// into the Token Vault and credit the minted shares to `recipient`'s existing
/// miner profile. Signed by the config's admin authority; never creates the
/// miner, so the caller pays tokens only.
pub fn get_airdrop_token_instruction(
    authority: Pubkey,
    recipient: Pubkey,
    token_mint: Pubkey,
    token_amount: u64,
) -> Instruction {
    let token_vault = get_token_vault_address().0;
    AirdropToken {
        authority,
        satrush_config: get_satrush_config_address().0,
        token_vault,
        recipient,
        miner: get_miner_address(recipient).0,
        token_mint,
        authority_token_ata: get_associated_token_address(&authority, &token_mint),
        token_vault_token_ata: get_associated_token_address(&token_vault, &token_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction(AirdropTokenInstructionArgs { token_amount })
}

/// `airdrop_usd`: move `usd_amount` of `authority`'s USD into the board pool
/// and add it to the unclaimed USD of `recipient`'s existing miner profile,
/// to be withdrawn with `claim_usd`. Signed by the config's admin authority;
/// never creates the miner, so the caller pays USD only.
pub fn get_airdrop_usd_instruction(
    authority: Pubkey,
    recipient: Pubkey,
    usd_mint: Pubkey,
    usd_amount: u64,
) -> Instruction {
    let board = get_board_address().0;
    AirdropUsd {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        recipient,
        miner: get_miner_address(recipient).0,
        usd_mint,
        authority_usd_ata: get_associated_token_address(&authority, &usd_mint),
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction(AirdropUsdInstructionArgs { usd_amount })
}

/// `create_sats_vault`: the sats vault singleton and its BTC reserve pool.
pub fn get_create_sats_vault_instruction(authority: Pubkey, btc_mint: Pubkey) -> Instruction {
    let sats_vault = get_sats_vault_address().0;
    CreateSatsVault {
        authority,
        satrush_config: get_satrush_config_address().0,
        sats_vault,
        btc_mint,
        sats_vault_btc_ata: get_associated_token_address(&sats_vault, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `create_token_vault`: the token vault singleton and the three token
/// accounts the reward flow needs (board, epoch vault, vault reserves).
pub fn get_create_token_vault_instruction(authority: Pubkey, token_mint: Pubkey) -> Instruction {
    let token_vault = get_token_vault_address().0;
    let board = get_board_address().0;
    let epoch_vault = get_epoch_vault_address().0;
    CreateTokenVault {
        authority,
        satrush_config: get_satrush_config_address().0,
        token_vault,
        board,
        epoch_vault,
        token_mint,
        token_vault_token_ata: get_associated_token_address(&token_vault, &token_mint),
        board_token_ata: get_associated_token_address(&board, &token_mint),
        epoch_vault_token_ata: get_associated_token_address(&epoch_vault, &token_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `close_round`: tear down a Finished round, sweeping a no-winner round's
/// orphaned pot (USD and BTC) into the treasury. Signed by the config's admin
/// authority, which receives the round account's rent.
pub fn get_close_round_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    round_id: u32,
) -> Instruction {
    let board = get_board_address().0;
    let treasury = get_treasury_address().0;
    CloseRound {
        authority,
        satrush_config: get_satrush_config_address().0,
        board,
        round: get_round_address(round_id).0,
        treasury,
        usd_mint,
        btc_mint,
        board_usd_ata: get_associated_token_address(&board, &usd_mint),
        board_btc_ata: get_associated_token_address(&board, &btc_mint),
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        treasury_btc_ata: get_associated_token_address(&treasury, &btc_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
        event_authority: get_event_authority_address().0,
        program: crate::SATRUSH_ID,
    }
    .instruction()
}

/// `set_miner_tag`: claim `tag` for `authority`, creating the wallet's
/// affiliate identity automatically. The affiliate PDA is seeded by the
/// authority, so a wallet can only ever register once; the tag registry PDA
/// is seeded by the tag, so a taken tag fails at creation.
pub fn get_set_miner_tag_instruction(authority: Pubkey, tag: &str) -> Instruction {
    SetMinerTag {
        authority,
        affiliate: get_affiliate_address(authority).0,
        affiliate_tag: get_affiliate_tag_address(tag).0,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(SetMinerTagInstructionArgs { tag: tag.to_string() })
}

/// `exchange_affiliate_points`: convert `points_amount` of the affiliate's
/// spendable points into a grubstake credit on the affiliate's own miner.
/// Points are USD base units valued at accrual, so the exchange is 1:1.
pub fn get_exchange_affiliate_points_instruction(
    authority: Pubkey,
    usd_mint: Pubkey,
    points_amount: u64,
) -> Instruction {
    let miner = get_miner_address(authority).0;
    let treasury = get_treasury_address().0;
    ExchangeAffiliatePoints {
        authority,
        satrush_config: get_satrush_config_address().0,
        affiliate: get_affiliate_address(authority).0,
        miner,
        treasury,
        usd_mint,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        miner_usd_ata: get_associated_token_address(&miner, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(ExchangeAffiliatePointsInstructionArgs { points_amount })
}

/// `set_affiliate_rate`: set the affiliate's share of the protocol fee leg
/// (bps, admin only). Shapes future accruals; earned points keep their value.
pub fn get_set_affiliate_rate_instruction(
    authority: Pubkey,
    affiliate_authority: Pubkey,
    rate_bps: u16,
) -> Instruction {
    SetAffiliateRate {
        authority,
        satrush_config: get_satrush_config_address().0,
        affiliate: get_affiliate_address(affiliate_authority).0,
    }
    .instruction(SetAffiliateRateInstructionArgs { rate_bps })
}

/// `deposit_grubstake`: fund the treasury's grubstake pool with `usd_amount`
/// from `authority`'s own USD account. Admin authority or fee recipient.
pub fn get_deposit_grubstake_instruction(authority: Pubkey, usd_mint: Pubkey, usd_amount: u64) -> Instruction {
    let treasury = get_treasury_address().0;
    DepositGrubstake {
        authority,
        satrush_config: get_satrush_config_address().0,
        treasury,
        usd_mint,
        authority_usd_ata: get_associated_token_address(&authority, &usd_mint),
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction(DepositGrubstakeInstructionArgs { usd_amount })
}

/// `withdraw_grubstake`: pull `usd_amount` of unreserved grubstake back out to
/// `fee_recipient`. Only the portion not promised to issued airdrops may leave.
pub fn get_withdraw_grubstake_instruction(
    authority: Pubkey,
    fee_recipient: Pubkey,
    usd_mint: Pubkey,
    usd_amount: u64,
) -> Instruction {
    let treasury = get_treasury_address().0;
    WithdrawGrubstake {
        authority,
        satrush_config: get_satrush_config_address().0,
        treasury,
        usd_mint,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        fee_recipient,
        fee_recipient_usd_ata: get_associated_token_address(&fee_recipient, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(WithdrawGrubstakeInstructionArgs { usd_amount })
}

/// `create_grubstake_airdrop`: reserve `usd_amount` of the pool for
/// `airdrop_authority` to claim before `expiration_timestamp`. `airdrop` is a
/// fresh keypair's pubkey and must also sign the transaction. Fee recipient
/// only.
pub fn get_create_grubstake_airdrop_instruction(
    authority: Pubkey,
    airdrop: Pubkey,
    airdrop_authority: Pubkey,
    usd_amount: u64,
    expiration_timestamp: i64,
) -> Instruction {
    CreateGrubstakeAirdrop {
        authority,
        satrush_config: get_satrush_config_address().0,
        grubstake_airdrop: airdrop,
        treasury: get_treasury_address().0,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction(CreateGrubstakeAirdropInstructionArgs {
        airdrop_authority,
        usd_amount,
        expiration_timestamp,
    })
}

/// `claim_grubstake_airdrop`: claim `airdrop` as `authority`. The payout lands
/// in the miner PDA's USD account and opens the 14-day spend window.
pub fn get_claim_grubstake_airdrop_instruction(
    authority: Pubkey,
    airdrop: Pubkey,
    fee_recipient: Pubkey,
    usd_mint: Pubkey,
) -> Instruction {
    let treasury = get_treasury_address().0;
    let miner = get_miner_address(authority).0;
    ClaimGrubstakeAirdrop {
        authority,
        satrush_config: get_satrush_config_address().0,
        fee_recipient,
        grubstake_airdrop: airdrop,
        miner,
        treasury,
        usd_mint,
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        miner_usd_ata: get_associated_token_address(&miner, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    }
    .instruction()
}

/// `reclaim_grubstake_airdrop`: release an expired, unclaimed airdrop's
/// reservation back to the pool and close the account. Fee recipient only.
pub fn get_reclaim_grubstake_airdrop_instruction(authority: Pubkey, airdrop: Pubkey) -> Instruction {
    ReclaimGrubstakeAirdrop {
        authority,
        satrush_config: get_satrush_config_address().0,
        grubstake_airdrop: airdrop,
        treasury: get_treasury_address().0,
    }
    .instruction()
}

/// `reclaim_miner_grubstake`: sweep `miner_authority`'s expired grubstake into
/// the treasury's withdrawable protocol fees. Sized from the miner's grubstake
/// counter, so anything on the ATA above it is deliberately left behind. Fee
/// recipient only.
pub fn get_reclaim_miner_grubstake_instruction(
    authority: Pubkey,
    miner_authority: Pubkey,
    usd_mint: Pubkey,
) -> Instruction {
    let treasury = get_treasury_address().0;
    let miner = get_miner_address(miner_authority).0;
    ReclaimMinerGrubstake {
        authority,
        satrush_config: get_satrush_config_address().0,
        miner_authority,
        miner,
        treasury,
        usd_mint,
        miner_usd_ata: get_associated_token_address(&miner, &usd_mint),
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction()
}

/// `reclaim_grubstake_automation`: sweep a grubstake automation's escrow back
/// to the treasury once its owner's spend window has closed, and close the
/// automation. Fee recipient only.
pub fn get_reclaim_grubstake_automation_instruction(
    authority: Pubkey,
    automation_owner: Pubkey,
    usd_mint: Pubkey,
) -> Instruction {
    let treasury = get_treasury_address().0;
    let automation = get_public_automation_address(automation_owner).0;
    ReclaimGrubstakeAutomation {
        authority,
        satrush_config: get_satrush_config_address().0,
        public_automation: automation,
        miner: get_miner_address(automation_owner).0,
        automation_owner,
        treasury,
        usd_mint,
        automation_usd_ata: get_associated_token_address(&automation, &usd_mint),
        treasury_usd_ata: get_associated_token_address(&treasury, &usd_mint),
        token_program: TOKEN_PROGRAM_ID,
    }
    .instruction()
}
