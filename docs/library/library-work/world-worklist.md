# World worklist

**Goal:** `docs/library/world-worklist.md`, a page that tells Steve which of World's scenes he could build today, what each remaining one needs, and what to build next to unlock the most.

This is reading, not building. Change no code.

## Read

Every scene under `/Users/stevejtrettel/Code/World/worlds`, 146 by an earlier count, skipping `_OLD`. Read the code of each scene and the items it uses, not only its name. Then read `kit/README.md` and the kit's public exports so you know what exists.

An earlier chat sorted the scenes by folder name and made guesses. The table is in the conversation, not in the repo, and was rough. Do not rely on it.

## Produce

1. **One line per scene:** the mathematical point it makes in plain words, the mathematics it needs, what it draws, what you can change or grab, and one status.
   - **Ready:** the kit can do it now. Name the functions.
   - **Close:** one named piece is missing.
   - **Later:** several are missing.
   - **Skip:** a duplicate, a test or superseded. Say by what.
2. **The missing pieces, ranked** by how many scenes each unlocks, split into mathematics and drawing.
3. **The twenty scenes most worth rebuilding first**, chosen for the mathematics and the picture, with a sentence on why each matters.
4. **What World did well** as a way of writing demos, with three examples from the code.
5. **Bugs or mathematical errors** you noticed, with file and line.

Use subagents to read folders in parallel if that helps, but check a sample of their lines yourself against the code. Spot-check at least five "ready" claims by writing the core of the scene in a scratch file and running it.

Keep the page easy to scan. Put the ranked list at the top and the full table at the bottom.
