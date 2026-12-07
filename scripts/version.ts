import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function packageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as { version?: string };
    return pkg.version?.trim() || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function shortCommit(): string {
  const ciSha = process.env.GITHUB_SHA?.trim();
  if (ciSha) return ciSha.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "dev";
  }
}

/** Version stored in the client bundle and shown in-game. */
export function getBuildVersion(): string {
  return `v${packageVersion()}+${shortCommit()}`;
}

// Allows `bun scripts/version.ts` for the CD workflow without printing when
// Vite imports the function to define the client constant.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log(getBuildVersion());
}
