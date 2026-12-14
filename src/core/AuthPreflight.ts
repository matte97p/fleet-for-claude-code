import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const pexec = promisify(execFile);

export interface AuthEnvResult {
  /** Environment to hand each ChatSession subprocess. */
  env: NodeJS.ProcessEnv;
  /** True if the env carries an API-based auth method (API key, gateway token,
   *  Bedrock, Vertex or Foundry). Sessions refuse to start without one. */
  hasApiAuth: boolean;
  /** Resolved path to a `claude` binary, if we found one to prefer. */
  claudePath?: string;
  /** Human-readable notes for the status/preflight message. */
  notes: string[];
}

/** Env vars that select an API-billed provider instead of the Anthropic API key. */
const PROVIDER_FLAGS = ["CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"];

/** Shown when no API auth is configured. Fleet never falls back to a claude.ai login. */
export const NO_API_AUTH_MESSAGE =
  "Fleet needs an Anthropic API key (or Bedrock, Vertex or Foundry credentials). " +
  "Run \"Fleet: Set Anthropic API Key\" or set ANTHROPIC_API_KEY. " +
  "Fleet does not use a claude.ai subscription login.";

/** True if `env` selects an API-based auth method. */
export function hasApiAuth(env: NodeJS.ProcessEnv): boolean {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return true;
  return PROVIDER_FLAGS.some((k) => env[k] === "1" || env[k] === "true");
}

/**
 * Build the subprocess environment for a session.
 *
 * Fleet authenticates only with API-based methods: an Anthropic API key (from
 * VS Code's secret storage or the environment), an API gateway token, or a
 * cloud provider. Anthropic does not allow third-party tools to offer
 * claude.ai login, so a subscription OAuth token is removed from the env and a
 * session without API auth does not start (see ChatSession.startQuery).
 */
export async function buildAuthEnv(
  configuredClaudePath: string,
  apiKey?: string
): Promise<AuthEnvResult> {
  const notes: string[] = [];
  const env: NodeJS.ProcessEnv = { ...process.env };

  if (apiKey) {
    env.ANTHROPIC_API_KEY = apiKey;
    notes.push("Using the Anthropic API key saved in VS Code secret storage.");
  }
  // A subscription OAuth token must never authenticate a Fleet session.
  if (env.CLAUDE_CODE_OAUTH_TOKEN) {
    delete env.CLAUDE_CODE_OAUTH_TOKEN;
    notes.push("Ignored CLAUDE_CODE_OAUTH_TOKEN: Fleet does not use claude.ai subscription login.");
  }
  const apiAuth = hasApiAuth(env);
  if (!apiAuth) notes.push(NO_API_AUTH_MESSAGE);

  // Detach our background subprocess from the VS Code IDE integration. If the
  // `claude` we spawn inherits the IDE-connection vars, it attaches to the
  // running editor and the official Claude Code extension reacts by opening
  // Monaco-based diff/lock UI, which, with its web workers failing, spins the
  // main renderer into an infinite loop and freezes the whole window. Our
  // sessions must run headless (no IDE attach), so strip those vars.
  const idePrefixes = ["CLAUDE_CODE_SSE_PORT", "CLAUDE_CODE_IDE", "ENABLE_IDE_INTEGRATION"];
  let strippedIde = false;
  for (const key of Object.keys(env)) {
    if (idePrefixes.some((p) => key === p || key.startsWith(p))) {
      delete env[key];
      strippedIde = true;
    }
  }
  if (strippedIde) {
    notes.push("Detached background sessions from the VS Code IDE integration (avoids editor-lock/Monaco conflicts).");
  }

  const claudePath = await resolveClaude(configuredClaudePath, notes);
  return { env, hasApiAuth: apiAuth, claudePath, notes };
}

async function resolveClaude(
  configured: string,
  notes: string[]
): Promise<string | undefined> {
  if (configured && existsSync(configured)) {
    notes.push(`Using configured claude binary: ${configured}`);
    return configured;
  }
  // Try the login shell's PATH (GUI apps on macOS often don't inherit it).
  const candidates = [
    process.env.CLAUDE_BIN_PATH,
    `${process.env.HOME}/.local/bin/claude`,
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (existsSync(c)) {
      notes.push(`Found claude binary at ${c}.`);
      return c;
    }
  }
  // Ask a login shell where claude is (picks up nvm / custom PATH).
  try {
    const { stdout } = await pexec(
      process.env.SHELL || "/bin/zsh",
      ["-l", "-c", "command -v claude"],
      { timeout: 4000 }
    );
    const p = stdout.trim();
    if (p && existsSync(p)) {
      notes.push(`Resolved claude via login shell: ${p}.`);
      return p;
    }
  } catch {
    /* fall through: SDK will use its bundled binary */
  }
  notes.push(
    "No external claude binary found; relying on the one bundled with the Agent SDK."
  );
  return undefined;
}
