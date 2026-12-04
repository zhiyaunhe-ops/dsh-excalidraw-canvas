#!/usr/bin/env node
/**
 * canvas-cli.mjs — On-demand CLI for dsh-excalidraw-canvas (replaces 24 eager MCP tools
 * with progressive-disclosure Skill usage).
 *
 * Commands:
 *   node canvas-cli.mjs list [query]
 *   node canvas-cli.mjs schema <toolName> [toolName2...]
 *   node canvas-cli.mjs call <toolName> [jsonArgs] [--file args.json] [--session id] [--save-image out.png]
 */
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { tools } from 'mcp-excalidraw-server/dist/core/mcp-tools.js';

const workspace = process.env.CANVAS_WORKSPACE_URL || 'http://127.0.0.1:9112';

function usage() {
  console.log(`Usage:
  node canvas-cli.mjs list [query]
  node canvas-cli.mjs schema <toolName> [toolName2...]
  node canvas-cli.mjs call <toolName> [jsonArgs] [--file <path>] [--session <id>] [--save-image <path>]`);
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--file' || a === '--session' || a === '--save-image' || a === '--url') {
      flags[a.slice(2)] = argv[++i];
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

async function readStdinIfPiped() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8').trim();
}

const [, , cmd, ...rest] = process.argv;

if (!cmd || cmd === '-h' || cmd === '--help') {
  usage();
  process.exit(0);
}

if (cmd === 'list') {
  const q = (rest[0] || '').toLowerCase();
  const filtered = q
    ? tools.filter((t) => t.name.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q))
    : tools;
  for (const t of filtered) {
    const firstLine = String(t.description || '').split(/\r?\n/)[0].slice(0, 100);
    console.log(`${t.name.padEnd(26)} ${firstLine}`);
  }
  console.log(`\nTotal: ${filtered.length}/${tools.length} tools. Run "schema <name>" for parameters.`);
  process.exit(0);
}

if (cmd === 'schema') {
  if (!rest.length) {
    console.error('Specify at least one tool name.');
    process.exit(1);
  }
  const out = {};
  for (const name of rest) {
    const tool = tools.find((t) => t.name === name);
    if (!tool) {
      out[name] = { error: 'not_found' };
    } else {
      out[name] = { description: tool.description, inputSchema: tool.inputSchema };
    }
  }
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

if (cmd === 'call') {
  const { positional, flags } = parseFlags(rest);
  const name = positional[0];
  if (!name) {
    console.error('Missing tool name.');
    process.exit(1);
  }
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    console.error(`Unknown Excalidraw tool "${name}". Run "list" to inspect available tools.`);
    process.exit(1);
  }

  let rawJson = '';
  if (flags.file) {
    rawJson = (await readFile(flags.file, 'utf8')).replace(/^\uFEFF/, '').trim();
  } else if (positional[1]) {
    rawJson = positional.slice(1).join(' ').trim();
  } else {
    rawJson = await readStdinIfPiped();
  }

  let args = {};
  if (rawJson) {
    try {
      args = JSON.parse(rawJson);
    } catch (err) {
      console.error(`Invalid JSON arguments: ${err.message}`);
      process.exit(1);
    }
  }

  const baseUrl = flags.url || workspace;
  const sessionId = flags.session || process.env.CANVAS_SESSION_ID || `cli-${randomUUID()}`;
  const response = await fetch(`${baseUrl}/workspace/api/assistant/calls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, name, args }),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(JSON.stringify({ ok: false, status: response.status, error: body.error || 'Canvas call failed' }, null, 2));
    process.exit(1);
  }

  const url = new URL(body.url, process.env.CANVAS_PUBLIC_URL || baseUrl).href;
  const content = Array.isArray(body.result?.content) ? body.result.content : [];
  const textParts = [];
  let savedImage = null;
  for (const item of content) {
    if (item.type === 'text' && item.text) textParts.push(item.text);
    if (item.type === 'image' && item.data && flags['save-image']) {
      await writeFile(flags['save-image'], Buffer.from(item.data, 'base64'));
      savedImage = flags['save-image'];
    }
  }

  console.log(JSON.stringify({
    ok: !body.result?.isError,
    sessionId,
    canvas_id: body.document?.id || null,
    title: body.document?.title || null,
    url,
    ...(savedImage ? { savedImage } : {}),
    text: textParts.join('\n'),
  }, null, 2));
  process.exit(body.result?.isError ? 1 : 0);
}

console.error(`Unknown command: ${cmd}`);
usage();
process.exit(1);
