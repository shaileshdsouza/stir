# Stir Next motion
Reference: Emil Kowalski’s [Apple Design skill](https://github.com/emilkowalski/skills/blob/main/skills/apple-design/SKILL.md), read as guidance and not installed. Primary sources: [Apple’s Motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion) and [Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/).

- Distinguish decorative storytelling from system feedback. The waveform, voice promise, and dish reveal happen once on entry. They neither request microphone access nor block the recipe form. Actual voice states use plain text and restrained color changes.
- Make routine controls respond immediately. Don't delay focus, submit, step navigation, audio playback, or countdowns to finish motion. Step changes give only the new heading a small entrance so attention and time stay anchored.
- Give scenic imagery a slower rhythm than controls. The carousel uses a 10.5-second dwell followed by a brief crossfade; it pauses during reading/input or when asked. Only the first two photos load at launch; further images load on demand.
- Respect reduced motion. The composition and state labels remain useful without the entrance, autoplay, step fade, or control animations.

## Interaction roles
- Buttons: immediate action, short press feedback. Cards: subtle hover lift on pointer devices only. Navigation and focus do not wait on either.
- Preview, prep, dialogs, and finish: short in-place reveal rather than a page slide. If the intended target is already visible, it gets focus without scrolling. Small deliberate reveals may ease into view; no animated scrolling with reduced-motion enabled.
- Cook: current dish, ingredient drawer, visible media, and focused step controls stay anchored. No forced scroll on spoken changes, Repeat, or timer commands. Timer text occupies a steady slot; spoken expiry guidance is unchanged. Mic changes retain readable labels.
- The decorative homepage entrance and scenic carousel are the only long movements.
