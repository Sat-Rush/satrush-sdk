//! Conveniences over the generated account types.
//!
//! The on-chain layouts hold no `Option`s (every field sits at a fixed
//! offset): an optional value is a plain field plus a presence flag. These
//! accessors give the optional view back.

use crate::accounts::{EpochVaultIteration, PublicDeployment, Round};
use solana_address::Address;

impl Round {
    /// The winning tile, once the round has been revealed.
    pub fn winning_tile(&self) -> Option<u8> {
        self.is_winning_tile_revealed.then_some(self.winning_tile)
    }
}

impl PublicDeployment {
    /// The `PublicAutomation` PDA that created this deployment; `None` for a
    /// manual deploy.
    pub fn automation(&self) -> Option<Address> {
        self.has_automation.then_some(self.automation)
    }
}

/// One selected winner of an epoch draw. On chain the winners are four
/// parallel arrays on the iteration; this is one rank read across them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EpochWinner {
    pub authority: Address,
    pub page_index: u16,
    pub tickets: u64,
    pub distributed: bool,
}

impl EpochVaultIteration {
    /// Every winner slot in rank order. Only the first `winners_selected`
    /// slots hold a selected winner.
    pub fn winners(&self) -> Vec<EpochWinner> {
        (0..self.winners_authorities.len())
            .map(|rank| EpochWinner {
                authority: self.winners_authorities[rank],
                page_index: self.winners_page_indexes[rank],
                tickets: self.winners_tickets[rank],
                distributed: self.winners_distributed[rank],
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use borsh::BorshDeserialize;

    #[test]
    fn winners_reads_each_rank_across_the_parallel_arrays() {
        let mut iteration = EpochVaultIteration::try_from_slice(&[0u8; EpochVaultIteration::LEN]).unwrap();
        iteration.winners_authorities[2] = Address::new_from_array([9; 32]);
        iteration.winners_page_indexes[2] = 5;
        iteration.winners_tickets[2] = 77;
        iteration.winners_distributed[2] = true;

        let winners = iteration.winners();

        assert_eq!(winners.len(), 21);
        assert_eq!(
            winners[2],
            EpochWinner {
                authority: Address::new_from_array([9; 32]),
                page_index: 5,
                tickets: 77,
                distributed: true
            }
        );
        assert_eq!(winners[1].tickets, 0);
    }

    #[test]
    fn winning_tile_is_none_until_revealed() {
        let mut round = Round::try_from_slice(&[0u8; Round::LEN]).unwrap();
        round.winning_tile = 7;
        assert_eq!(round.winning_tile(), None, "a stale tile value is not a reveal");
        round.is_winning_tile_revealed = true;
        assert_eq!(round.winning_tile(), Some(7));
        round.winning_tile = 0;
        assert_eq!(round.winning_tile(), Some(0), "tile 0 is a real tile");
    }

    #[test]
    fn automation_is_none_for_manual_deploys() {
        let mut deployment = PublicDeployment::try_from_slice(&[0u8; PublicDeployment::LEN]).unwrap();
        assert_eq!(deployment.automation(), None);
        deployment.automation = Address::new_from_array([3; 32]);
        deployment.has_automation = true;
        assert_eq!(deployment.automation(), Some(Address::new_from_array([3; 32])));
    }
}
