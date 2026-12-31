import fs from 'node:fs'; const [f, re, n='0', w='400'] = process.argv.slice(2); const L = JSON.parse(fs.readFileSync(f)).text.split('\n'), R = new RegExp(re, 'i');
L.forEach((l, i) => { if (L.slice(Math.max(0, i - n), i + 1 + +n).some((x) => R.test(x))) console.log(i + ': ' + l.slice(0, +w)); });
