const { parseCommand } = require("./command-parser.js");

const phrases = [
  "pause", "resume the video", "skip this ad", "skip 10 seconds", "previous video",
  "open the third video on the right", "search YouTube for jazz and blues",
  "jump to 75 percent", "set playback speed to 1.5x", "set volume to 50 percent",
  "scroll down by 500 pixels", "तीसरी वीडियो खोलो", "दस सेकंड पीछे करो",
  "open a new tab", "switch to tab 3", "go back", "type hello world",
  "click Continue", "close all tabs", "confirm", "move cursor left",
  "scroll continuously down", "close revaa"
];
const warmupIterations = 10000;
const batches = 100;
const iterationsPerBatch = 1000;

for (let index = 0; index < warmupIterations; index++) parseCommand(phrases[index % phrases.length]);

const batchAveragesMicroseconds = [];
for (let batch = 0; batch < batches; batch++) {
  const start = process.hrtime.bigint();
  for (let index = 0; index < iterationsPerBatch; index++) {
    parseCommand(phrases[(index + batch) % phrases.length]);
  }
  const elapsedNanoseconds = Number(process.hrtime.bigint() - start);
  batchAveragesMicroseconds.push(elapsedNanoseconds / iterationsPerBatch / 1000);
}

batchAveragesMicroseconds.sort((left, right) => left - right);
const percentile = (value) => batchAveragesMicroseconds[Math.ceil(value * batches) - 1];
console.log(`Node ${process.version} · ${process.platform}/${process.arch}`);
console.log(`Parser batch-average latency: p50 ${percentile(0.5).toFixed(3)} µs, p95 ${percentile(0.95).toFixed(3)} µs, p99 ${percentile(0.99).toFixed(3)} µs per transcript`);
console.log(`${batches * iterationsPerBatch} timed parses across ${phrases.length} representative commands; ${warmupIterations} warm-up parses excluded.`);