// ChamTerm's own setup, which materia-baseline's startup.ps1 and startup.sh run once the machine is ready.
import process from 'node:process';

// The Electron spike is the starting point for the product. The others are evidence, and install only when used.
const install = Bun.spawnSync(['pnpm', 'install', '--frozen-lockfile'], { cwd: 'spikes/electron-poc', stdio: ['inherit', 'inherit', 'inherit'] });
process.exit(install.exitCode);
