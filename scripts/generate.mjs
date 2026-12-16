/**
 * Renders `src/generated` of both clients from `idl/satrush.json`, a native
 * Codama root. The output is not committed.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderVisitor as renderJavaScriptVisitor } from '@codama/renderers-js';
import { renderVisitor as renderRustVisitor } from '@codama/renderers-rust';
import { createFromRoot } from 'codama';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = JSON.parse(readFileSync(join(repo, 'idl/satrush.json'), 'utf8'));

// The renderers don't generate code for event nodes yet, so surface each event
// as a defined type.
function codamaWithEvents(typeOfEvent) {
  const eventTypes = (root.program.events ?? []).map(event => ({
    kind: 'definedTypeNode',
    name: event.name,
    type: typeOfEvent(event)
  }));
  return createFromRoot({
    ...root,
    program: {
      ...root.program,
      definedTypes: [...root.program.definedTypes, ...eventTypes]
    }
  });
}

// An event node wraps the payload struct in the 8-byte event discriminator
// prefix, so the TypeScript codecs decode the bytes of an event CPI's
// instruction data after the 8-byte `EVENT_IX_TAG`.
console.log('Generating the TypeScript client');
await codamaWithEvents(event => event.data).accept(
  renderJavaScriptVisitor(join(repo, 'packages/typescript/client'))
);

// The Rust renderer cannot express that hidden prefix, so only the payload
// struct is kept: deserialize an event CPI's instruction data from byte 16
// (8-byte `EVENT_IX_TAG` + 8-byte event discriminator).
console.log('Generating the Rust client');
await codamaWithEvents(event => event.data.type).accept(
  renderRustVisitor(join(repo, 'packages/rust/client'))
);
