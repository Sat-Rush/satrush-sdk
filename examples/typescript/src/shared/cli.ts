export type Log = (line: string) => void;

export const log: Log = line =>
  console.log(`${new Date().toISOString()}  ${line}`);

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Runs an example and ends the process: with exit code 1 and the message if it throws. */
export function runExample(main: () => Promise<void>): void {
  main().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(messageOf(error));
      process.exit(1);
    }
  );
}
