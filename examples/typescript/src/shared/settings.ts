/** The settings every example has, and reading settings from the environment. */
import { homedir } from 'node:os';
import { join } from 'node:path';

import { config as loadEnvFiles } from 'dotenv';

import { parseUsd, U64_MAX } from './usd';

export type Env = Record<string, string | undefined>;

export type SharedSettings = {
  rpcUrl: string;
  wsUrl: string;
  keypairPath: string;
  priorityFeeMicroLamports: bigint;
  /** Send transactions. Otherwise they are only simulated. */
  live: boolean;
};

/** The `.env` at the root of the repository. */
const SHARED_ENV = join(import.meta.dirname, '../../../../.env');

/** The first file that sets a value wins, and the environment wins over both. */
export function loadEnv(): Env {
  loadEnvFiles({ path: ['.env', SHARED_ENV], quiet: true });
  return process.env;
}

/** Reads settings by name. An empty value counts as not set, so `.env.example` can list every name. */
export function settingsReader(env: Env) {
  const get = (name: string) => env[name]?.trim() || undefined;
  return {
    get,
    usd(name: string): bigint | null {
      const text = get(name);
      return text === undefined ? null : parseUsd(name, text);
    },
    whole(name: string, fallback: string): bigint {
      const text = get(name) ?? fallback;
      if (!/^\d+$/.test(text) || BigInt(text) > U64_MAX) {
        throw new Error(`${name} must be a whole number, got "${text}"`);
      }
      return BigInt(text);
    }
  };
}

/** The same address, except on a local validator: that one uses the next port. */
function websocketUrl(rpcUrl: string): string {
  const url = new URL(rpcUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  if (['localhost', '127.0.0.1'].includes(url.hostname) && url.port)
    url.port = String(Number(url.port) + 1);
  return url.href;
}

export function loadSharedSettings(env: Env, argv: string[]): SharedSettings {
  const unknown = argv.find(arg => arg !== '--live');
  if (unknown !== undefined)
    throw new Error(`Unknown argument "${unknown}". The only option is --live`);

  const { get, whole } = settingsReader(env);
  const rpcUrl = get('RPC_URL') ?? 'https://api.devnet.solana.com';
  if (!/^https?:\/\//.test(rpcUrl) || !URL.canParse(rpcUrl)) {
    throw new Error('RPC_URL must be an http(s) URL');
  }
  if (new URL(rpcUrl).username || new URL(rpcUrl).password) {
    throw new Error(
      'RPC_URL must not contain a user name or password: Node.js cannot use such URLs'
    );
  }

  const keypairPath = get('KEYPAIR_PATH');
  if (keypairPath === undefined)
    throw new Error(
      'KEYPAIR_PATH is required: the path of a Solana CLI keypair file'
    );

  const wsUrl = get('WS_URL') ?? websocketUrl(rpcUrl);
  if (!/^wss?:\/\//.test(wsUrl) || !URL.canParse(wsUrl)) {
    throw new Error('WS_URL must be a ws(s) URL');
  }

  return {
    rpcUrl,
    wsUrl,
    keypairPath: keypairPath.startsWith('~/')
      ? join(homedir(), keypairPath.slice(2))
      : keypairPath,
    priorityFeeMicroLamports: whole('PRIORITY_FEE_MICROLAMPORTS', '0'),
    live: argv.includes('--live')
  };
}
