/** `pnpm` passes one Ctrl-C on twice, some milliseconds apart. */
const SAME_KEY_PRESS_MS = 1_000;

/** Handles Ctrl-C: the first one stops the bot, the next one exits at once. */
export function createInterruptHandler(
  stop: () => void,
  exit: () => void
): () => void {
  let stoppedAt: number | null = null;
  return () => {
    if (stoppedAt === null) {
      stoppedAt = Date.now();
      stop();
    } else if (Date.now() - stoppedAt >= SAME_KEY_PRESS_MS) {
      exit();
    }
  };
}
