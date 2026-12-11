# Roux title and rescue-trail menu

The title screen retains the complete upper Blue Rescue Team logo crop and its
blue backdrop. An arched chocolate-and-gold subtitle takes the place of the
original edition ribbon without covering the logo. The lower screen places the
native-style file choices and help at left and bottom, with Roux beside the trail
facing the choices.

- [Menu manifest](../../../games/pokemon-dungeon-reimagined/assets/roux/menu-manifest.json) records placement, source pins, image dimensions and hashes.
- [Menu exporter](../art/roux/menu.mjs) rebuilds the scenes and the 64×56 southwest Roux from the approved artwork, not from an enlarged gameplay sprite. `--check` verifies reproducibility and source correspondence; `--preview` produces disposable comparisons.
- [Atlas exporter](../art/roux/export.mjs) blends covered-area and source-center sampling, then quantizes the result so the coat and cream markings read at gameplay size. Body anchors, animation selectors, timing and portrait windows stay unchanged.
- The [Blue source ledger](../art/blue/native-ui-sources.json) and [pixel evidence](../art/blue/native-reference/panel-pixel-corroboration.json) document the retained logo. The lower landscape, subtitle and Roux art are authored adaptations, not native pixel parity or a publisher reuse grant.
