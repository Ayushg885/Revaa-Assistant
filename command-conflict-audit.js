const fs = require('node:fs');
const { commandRegistry, parseCommand } = require('./command-parser.js');

const parser = fs.readFileSync(require.resolve('./command-parser.js'), 'utf8');
const youtube = fs.readFileSync(require.resolve('./youtube-adapter.js'), 'utf8');
const browser = fs.readFileSync(require.resolve('./browser-actions.js'), 'utf8');
const page = fs.readFileSync(require.resolve('./page-interaction.js'), 'utf8');
const emitted = new Set([...parser.matchAll(/result\("([A-Za-z][A-Za-z0-9]+)"/g)].map((m) => m[1]));
const registered = Object.keys(commandRegistry);
const missing = [...emitted].filter((action) => !registered.includes(action));
const unhandled = [...emitted].filter((action) => !['unknown', 'cancel', 'confirm', 'decline'].includes(action) && ![youtube, browser, page].some((source) => source.includes(`"${action}"`) || source.includes(`"${action}":`) || source.includes(`case "${action}"`)));
const probes = [
  ['go back', 'unknown'], ['browser back', 'browserBack'], ['previous video', 'previousVideo'],
  ['next tab', 'nextTab'], ['next video', 'nextVideo'], ['stop scrolling', 'stopScrolling'],
  ['skip this ad', 'skipAd'], ['10 seconds forward', 'forward'],
];
const failed = probes.filter(([phrase, expected]) => parseCommand(phrase).action !== expected);

console.log('Revaa command conflict audit');
console.log('Method: action registry/handler string checks plus a small behavioral probe set. Regex-language intersection is heuristic and not exhaustively decidable here.');
console.log(`Confirmed parser actions emitted: ${emitted.size}`);
console.log(`Registry actions: ${registered.length}`);
console.log(`Actions omitted from registry and routed to legacy YouTube domain fallback: ${missing.length ? missing.join(', ') : 'none'}`);
console.log(`Potentially unhandled action strings: ${unhandled.length ? unhandled.join(', ') : 'none detected'}`);
console.log(`Behavior probes failed: ${failed.length ? failed.map(([p, e]) => `${p} expected ${e}`).join('; ') : 'none'}`);
console.log('Known overlap fixes: bare "go back" is unknown; explicit browser back and previous video resolve separately; browser navigation no longer maps to YouTube video navigation.');
console.log('Alias duplication and arbitrary regex intersection are not proven by this heuristic audit.');
if (missing.length || unhandled.length || failed.length) process.exitCode = 1;
