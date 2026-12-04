import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'canvas-cli.mjs');

test('canvas-cli list returns all Excalidraw tools and supports filtering', async () => {
  const { stdout } = await execFileAsync(process.execPath, [CLI, 'list']);
  assert.match(stdout, /create_from_mermaid/);
  assert.match(stdout, /Total: (\d+)\/\1 tools/);

  const filtered = await execFileAsync(process.execPath, [CLI, 'list', 'mermaid']);
  assert.match(filtered.stdout, /create_from_mermaid/);
  assert.match(filtered.stdout, /Total: 1\/\d+ tools/);
});

test('canvas-cli schema returns JSON schema for requested tool', async () => {
  const { stdout } = await execFileAsync(process.execPath, [CLI, 'schema', 'create_from_mermaid']);
  const parsed = JSON.parse(stdout);
  assert.ok(parsed.create_from_mermaid.inputSchema);
  assert.equal(parsed.create_from_mermaid.inputSchema.type, 'object');
});

test('canvas-cli call posts to workspace assistant API and returns canvas URL', async () => {
  let received = null;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        url: '/c/demo-123',
        document: { id: 'demo-123', title: 'Demo Architecture' },
        result: { isError: false, content: [{ type: 'text', text: 'Created 3 elements' }] },
      }));
    });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const { stdout } = await execFileAsync(process.execPath, [
      CLI, 'call', 'describe_scene', '{}',
      '--session', 'test-sess-1',
      '--url', `http://127.0.0.1:${port}`,
    ]);
    const out = JSON.parse(stdout);
    assert.equal(out.ok, true);
    assert.equal(out.sessionId, 'test-sess-1');
    assert.equal(out.canvas_id, 'demo-123');
    assert.equal(out.url, `http://127.0.0.1:${port}/c/demo-123`);
    assert.equal(received.name, 'describe_scene');
    assert.equal(received.sessionId, 'test-sess-1');
  } finally {
    server.close();
  }
});
