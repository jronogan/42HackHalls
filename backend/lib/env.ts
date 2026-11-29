/**
 * Reads an environment variable with surrounding whitespace removed, so a value
 * pasted with a trailing space or newline (e.g. "mock\r" from a Windows shell)
 * still works. Returns undefined when unset or blank.
 */
export function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export const isMockMode = (): boolean => env("GRADER_MODE") === "mock";
