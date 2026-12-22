# Strategy

- One-glance read: a huge orange tabby fills the centre behind the counter,
  paw on the register, clerk cap + teal apron. Orange on deep blue gives the
  thumbnail contrast; everything else is supporting set dressing.
- Night cues without words: crescent moon and stars in the window, a wall
  clock with hands only (no numerals), drooping eyelids, a steaming coffee
  cup, and a mouse customer asleep under a striped blanket on the counter.
- Store cues: three shelves of blank-labelled colour blocks, twin glowing
  fridge doors with bottles and glass shine, register with green screen
  (dots only, no digits), blank receipt, coins, fish-shaped snack.
- Bold flat shapes with soft blended shading (lamp cone, fridge glow, rim
  light, grounding shadows, vignette) so it stays clean at small sizes.
- Pure Node TypeScript, deterministic, no randomness or network; hand-rolled
  PNG encoder (zlib deflate + CRC32 table) over an RGB pixel buffer with
  rect/ellipse/circle/line/arc/polygon helpers. Flat colour areas compress
  far below the 1 MiB cap.
- Output: `entry.png` 1024×1024 into `MAKEFUN_OUTPUT_DIR` or `/output`.

Validated locally before submission.
