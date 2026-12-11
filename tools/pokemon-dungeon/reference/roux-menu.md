# Roux title and sprites

The heading, native sea, and original edition-ribbon silhouette come from
Blue's DS title. Only the edition ribbon gets new colors and lettering. The
file choices still open immediately, as requested for the browser adaptation.

| Observed comparison | Result in this build |
| --- | --- |
| [Blue retail title](https://www.mobygames.com/game/24322/pokemon-mystery-dungeon-blue-rescue-team/screenshots/nintendo-ds/287133/) and [Red retail title](https://mysterydungeonwiki.com/wiki/File:Rescue_Team_-_Red_Startup_NA_logo.png): both use a tiered logo, curved edition mark, and sky/water; Red uses an orange sunset and a single GBA display. | Keeps Blue's ocean and cloud field rather than using flat blue or importing Red game pixels. The existing title is not an animation or boot-sequence restoration. |
| [Blue NA file menu](https://mysterydungeonwiki.com/wiki/File:Rescue_Team_-_Blue_NA_Menu_%26_Controls.png): character art behind blue file panels and help; secondary dialogs use the same family of panels. | Reuses the actual Tiny Woods opening clearing and the gameplay Roux (2× nearest-neighbor), with room for file panels. Save and secondary panels remain unobstructed. |
| Native Eevee, Skitty and Pikachu atlas idle footprints: 15–24 px wide and 18–26 px tall; per-pose linework uses 4–10 colors. | Replaces resampled illustration bodies with original, dark-edged native-grid pixel clusters: chocolate coat, cream bib/paws, curled tail and readable eyes. Movement, attack, sleep and all eight directions retain their existing frame IDs, ticks and anchors. The four approved dialogue portraits remain separate, as in the originals. |

- [Blue title capture and geometry](../art/blue/native-scenery/title-sources.json), [Blue sprite corroboration](../art/blue/native-reference/sprite-pixel-corroboration.json), and the [Roux atlas](../art/roux/body.mjs) document the source split.
- Red NA reference SHA-256: `8d62d15dafd66ff8d4ceab8481c57bc60324261a9f90b6f8917a29d20b42cc23`. An original game capture is comparative evidence, not a reuse grant.
