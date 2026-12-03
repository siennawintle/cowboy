# cowboy-whip 🤠

A Claude Code mod. When Claude takes a long time to answer, a cartoon stick-figure
cowboy rides onto the chat window's background and cracks his whip, with a speech
bubble and sparks, while the conversation stays readable on top. Light-hearted cartoon
slapstick: nobody gets hurt, except one hourglass.

## What he does

- If Claude is still working after **20 seconds**, he starts performing a random move
  behind the chat, then a new one every 15 seconds while Claude keeps working.
- When Claude finishes he jumps for joy and tips his hat under falling confetti, then
  leaves the background empty again about 7 seconds later.
- He only reacts to your main conversation, not to Claude's background helper tasks.

## Moves

| Move | What happens |
| --- | --- |
| Whip crack | Winds up, snaps the whip, "CRACK!" with sparks |
| Mega whip crack | Overhead swing, two cracks, then the screen "shatters": MEGA-ULTRA-GIGA CRACK!!! |
| Air strike | Two bombers cross the window, drop a row of bombs, and an anvil goes BONK on a "LAG" hourglass |
| Duel with Claude | High noon, tumbleweed, a popgun "BANG!" flag, and Claude hops out of the way |
| Lasso the spinner | Twirls a lasso and ropes a loading spinner. YOINK! |

## The menu

Type `/cowboy` to open a side pane with the moves. Each has a **▶** button to play it now
and a toggle for whether it's **in the mix** for random picks (remembered across sessions).
**Hush, cowboy** clears the background.

The background show is drawn in the Claude desktop app. In a plain terminal, the
`/cowboy` pane shows him as small text art instead.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install cowboy-whip --marketplace siennawintle/cowboy
```

Answer `y` to add the marketplace, then press Enter to pick the user scope. He's active
straight away, and in every session you start after.

From a shell:

```bash
claude plugin install cowboy-whip --marketplace siennawintle/cowboy
```

In the Claude desktop app: click **+** next to the prompt box, then **Plugins**,
**Add marketplace** with `siennawintle/cowboy`, then **Add plugin**.

## Good to know

The mod sets the session's background theme, so it replaces any other background theme
you use. The chat panels are made partly see-through so he shows behind the text.

## Changing the timings

The delays are constants at the top of `hooks/register.tsx`:
`FIRST_MOVE_AFTER_MS`, `NEXT_MOVE_EVERY_MS` and `CLOSE_AFTER_DONE_MS`.

## License

MIT
