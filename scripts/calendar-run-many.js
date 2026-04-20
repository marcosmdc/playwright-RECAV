const { spawnSync } = require('child_process');

function parseRuns() {
  const arg = process.argv[2] || process.env.E2E_RUNS || '1';
  const value = Number(arg);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Cantidad invalida: "${arg}". Debe ser un entero mayor a 0.`);
  }
  return value;
}

function runOnce(index, total) {
  console.log(`\n[Run ${index}/${total}] Ejecutando calendar-create-open...`);

  const result = spawnSync('node', ['scripts/calendar-create-open.js'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      E2E_KEEP_OPEN: '0'
    },
    shell: process.platform === 'win32'
  });

  return result.status === 0;
}

(function main() {
  const runs = parseRuns();
  let ok = 0;
  let fail = 0;

  for (let i = 1; i <= runs; i++) {
    if (runOnce(i, runs)) ok++;
    else fail++;
  }

  console.log(`\nFinalizado. Exitos: ${ok} | Fallos: ${fail} | Total: ${runs}`);
  process.exit(fail > 0 ? 1 : 0);
})();
