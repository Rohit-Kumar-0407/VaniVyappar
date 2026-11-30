/** Cross-platform wrapper for the opt-in live Deepgram STT test. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jestBin = path.resolve(here, '..', 'node_modules', 'jest', 'bin', 'jest.js');

const result = spawnSync(
  process.execPath,
  ['--experimental-vm-modules', jestBin, '--runInBand', '--testMatch=**/live.test.js'],
  {
    stdio: 'inherit',
    env: { ...process.env, LIVE_STT: '1' },
  },
);

process.exit(result.status ?? 1);
