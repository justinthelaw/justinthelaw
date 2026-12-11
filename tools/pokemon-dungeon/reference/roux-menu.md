# Roux title and sprites

The browser opens directly on the file menu. It preserves the upper screen's
existing logo, sea and sky outside the edition ribbon, not a boot sequence.

| Reference | Design decision |
| --- | --- |
| [Blue DS](https://www.mobygames.com/game/24322/pokemon-mystery-dungeon-blue-rescue-team/screenshots/nintendo-ds/287133/) and [Red GBA](https://mysterydungeonwiki.com/wiki/File:Rescue_Team_-_Red_Startup_NA_logo.png) use a tiered wordmark and a curved edition label. Red has a warmer sunset and one screen. | Fit wider cream letters, a gold paw and a cocoa edge into the existing Blue ribbon silhouette. Red supplied comparison only. |
| [Blue file menu](https://mysterydungeonwiki.com/wiki/File:Rescue_Team_-_Blue_NA_Menu_%26_Controls.png) places blue windows over character art. | Draw a separate lower-screen coastal illustration instead of enlarging a dungeon sprite. Keep choices left of Roux's face, line help up below his paws and retain 24-pixel hit rows. |
| Eevee, Skitty and Pikachu idle poses span 15–24 pixels wide and 18–26 high, with 4–10 colors per pose. | Draw the coastal Roux with short legs, a curled cream tail, a chocolate coat and a broad ruff. Resting poses span 16–23 by 17–18 pixels. See the [common-scale comparison](../../../docs/reviews/roux-sprite/sprite-scale.png). |

## Sources and reproduction

- [Blue capture and geometry](../art/blue/native-scenery/title-sources.json) and [sprite corroboration](../art/blue/native-reference/sprite-pixel-corroboration.json) qualify the original exports. Red NA screenshot SHA-256: `8d62d15dafd66ff8d4ceab8481c57bc60324261a9f90b6f8917a29d20b42cc23`. A capture is not a reuse grant.
- On 2026-12-11, `image_gen` used the owner's darker-chocolate Roux avatar (SHA-256 `b8f52c00d19880d2e1bc900ca831fbc822f1a0f5b46dca1ce12918c7b996fc1b`) for an original 1448×1086 scene: a bounding Pomeranian at right on a flowering cliff, open sea at left, no text. No original-game image was used for the illustration.
- The [indexed master](../art/roux/coast.png) uses a 512×384 Lanczos reduction (blur 0.79, 224 colors, no dithering). [The offline exporter](../art/roux/menu.mjs) samples the same pixel in each 2×2 block; [the manifest](../../../games/pokemon-dungeon-reimagined/assets/roux/menu-manifest.json) pins the original generation, master and two 256×192 runtime PNGs.
- The owner approved both title canvases. [Body cels](../art/roux/body.mjs) and [40px expressions](../art/roux/portraits.mjs) were drawn from those markings and colors, without reducing the title painting for either view. The [opening review](../../../games/pokemon-dungeon-reimagined/plan/BLUE-OPENING-REVIEW.md) separates the manual run from reproducible static checks.
