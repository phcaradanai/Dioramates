# ADR 0066: Capsule reveal timing

Status: Proposed 2026-12-18 · Pending human art approval.

## Decision

Stage the confirmed capsule receipt in the player overlay. Give it a rising wobble, a glowing seam and a held beat before the two shell halves separate. An expanding ring and brief shard arc introduce the reward card. Its visual emphasis follows the actual result. An incubating egg gets a neutral opening, with the friend and rarity still revealed at hatch.

The [capsule reveal recipe](../08-economy-rarity-gacha.md#collection-catalog) lives with the collection content. Older collection snapshots show the result directly. Skip, reduced motion and forced colors use the instant card. The receipt remains available in Wishes after Escape. The overlay clears its timers when it closes.

Study references V26, V68 and V73 informed the choreography. V15 informed the clear reward name and outcome. V74 was reviewed as a purchase-button comparison. The effect starts once the transaction has completed, after the player sees the price and odds.

## Verification

The Windows Electron Wishes trial exercised common and legendary Habitat results, a ticket egg, Style, Skip, Escape, keyboard focus and reduced motion. The captures used a disposable profile at the Standard desktop size. Audio was muted in the fixture. The recorded checks cover the live player UI and transaction path. [Runtime evidence](../../reports/screenshots/gacha-reveal/result.json) · [Studio candidate](../../candidates/20261218-070011-capsule-reveal-vfx/candidate.json).
