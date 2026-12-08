/* eslint-disable no-console */
// Diagnóstico del Paso 5 (SPEC 13): texto crudo que Tesseract extrae
// del fixture de web. No forma parte de la app ni de las suites.
const { createWorker } = require('tesseract.js');

(async () => {
  const worker = await createWorker('spa', 1, { logger: () => {} });
  const result = await worker.recognize('playwright/spec-13/fixtures/recibo-paris.png');
  const lines = result.data.text.split('\n');
  for (const line of lines) {
    console.log(JSON.stringify(line));
  }
  await worker.terminate();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
