// Turns the trainers' source (src/*.jsx) into the plain JavaScript the pages load.
// Needs Node and TypeScript (npm install -g typescript). Run after editing src/: node tools/build.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const ts = createRequire(execSync('npm root -g').toString().trim() + '/')('typescript');
const root = new URL('..', import.meta.url);
for (const f of readdirSync(new URL('src/', root)).filter(f => f.endsWith('.jsx'))) {
  const r = ts.transpileModule(readFileSync(new URL('src/' + f, root), 'utf8'), {
    fileName: f, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, moduleDetection: ts.ModuleDetectionKind.Legacy },
  });
  if (r.diagnostics.length) { console.error(f, r.diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n'))); process.exit(1); }
  const out = f.replace('.jsx', '.js');
  writeFileSync(new URL(out, root), `// Generated from src/${f} by tools/build.mjs. Do not edit by hand.\n` + r.outputText);
  console.log('built', out);
}
