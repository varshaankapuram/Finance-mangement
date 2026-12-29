import { spawn } from 'node:child_process';

const children = [
  spawn('npm', ['run', 'dev:server'], { stdio: 'inherit', shell: process.platform === 'win32' }),
  spawn('npm', ['run', 'dev:client'], { stdio: 'inherit', shell: process.platform === 'win32' }),
];

function shutdown() {
  for (const child of children) child.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

let stopping = false;
for (const child of children) {
  child.on('exit', (code) => {
    if (stopping) return;
    stopping = true;
    for (const other of children) {
      if (other.exitCode === null && other.signalCode === null) other.kill('SIGTERM');
    }
    process.exit(code ?? 0);
  });
}
