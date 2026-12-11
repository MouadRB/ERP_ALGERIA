const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const ENTRY = path.resolve(__dirname, '..', 'src', 'index.js');

const freePort = () =>
  new Promise((resolve) => {
    const srv = net.createServer().listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

/** Starts the BFF with only the given env (plus PATH) and resolves once it is listening. */
const startBff = async (env) => {
  const port = await freePort();
  const child = spawn(process.execPath, [ENTRY], {
    env: { PATH: process.env.PATH, PORT: String(port), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => d.toString().includes('BFF listening') && resolve());
    child.on('exit', (code) => reject(new Error(`BFF exited with ${code}`)));
  });
  return { child, url: `http://localhost:${port}` };
};

module.exports = { ENTRY, freePort, startBff };

