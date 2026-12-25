# Rebuilding World scenes

**Goal:** real demos made from the kit as it is now, and an honest account of what was awkward. The scenes matter. The account matters as much, because it decides what the kit gains next.

Read the [worklist](../world-worklist.md) and the [notes](../world-worklist-notes.md) for your scenes, then the World source, then the kit guides the scene needs. Keep the scene's idea and its best interaction. Do not copy its code or its errors.

## How to make one

1. Say in a sentence what a viewer should see or be able to try. Drop whatever does not serve it.
2. Put the mathematics in `model.ts` with no drawing, and check one number in it that you can derive by hand.
3. Draw it with `kit/three`. Look at `demos/tumbling-body`, `demos/mobius-plane` and `demos/implicit-clebsch` for shape and size.
4. Open it in a browser, use every control, and look at it beside World's version.

A demo is done when you would show it to a class. Its code should read like an example in a book.

## Do not

- Change the kit, or write a helper in one demo that belongs in it. Write the short local version, and record it.
- Copy a block from one demo to the next without recording it. That is the evidence.

## Report

`docs/library/library-work/reports/world-<batch>.md`: for each scene, what it shows, a screenshot path and what you left out. Then a table of everything you wrote twice, or wished the kit had, with file and line numbers and how many scenes needed it. Rank it. Finish with what in the kit was a pleasure, so nobody removes it.
