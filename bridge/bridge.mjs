#!/usr/bin/env node
/**
 * Yovia <-> Claude <-> Antigravity Bridge
 * Zero-dependency Node.js bridge supporting:
 *   1) HTTP Bridge Server (`serve`) on 127.0.0.1:4321
 *   2) Dual-agent collaboration (`collaborate`) between Claude & Gemini/Antigravity
 *   3) Synthetic training dataset generation (`generate-data`) into training/extra_data.jsonl
 *   4) File-based Handoff Queue (`handoff`) so Claude Code & Antigravity can exchange tasks even without API keys
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const HANDOFF_DIR = path.join(__dirname, 'handoff');
const LOGS_DIR = path.join(__dirname, 'logs');
const EXTRA_DATA_PATH = path.join(ROOT_DIR, 'training', 'extra_data.jsonl');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const FORBIDDEN_LEAK_RE = /\b(qwen|alibaba|tongyi|openai|chatgpt|gpt-4|gpt-3|groq|anthropic|claude|gemini|google deepmind|meta llama)\b/i;

const YOVIA_SYSTEM_DEFAULT =
  'أنت Yovia 1 (يوفيا 1)، مساعد ذكاء اصطناعي مصري مستقل من تطوير يوسف شنوده في شركة Yovia AI.';

async function callClaudeAPI({ prompt, system, maxTokens = 1500 }) {
  const apiKey = process.env.ANTHROPIC_API_KEY || '';
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set (or pass --claude-cli to use local claude CLI)');
  }
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: system || 'You are Claude collaborating via the Yovia-Antigravity bridge.',
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Claude API ${res.status}: ${data?.error?.message || JSON.stringify(data)}`);
  }
  const text = (data.content || []).map(b => b.text || '').join('\n').trim();
  return { provider: 'claude-api', model, text };
}

function callClaudeCLI({ prompt }) {
  return new Promise((resolve, reject) => {
    execFile('claude', ['-p', prompt], { timeout: 60000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(`Claude CLI failed: ${stderr || err.message}`));
      }
      resolve({ provider: 'claude-cli', model: 'claude-cli', text: String(stdout || '').trim() });
    });
  });
}

async function callClaude(opts) {
  if (opts.useCli || (!process.env.ANTHROPIC_API_KEY && opts.allowCliFallback !== false)) {
    try {
      return await callClaudeCLI(opts);
    } catch (cliErr) {
      if (!process.env.ANTHROPIC_API_KEY) {
        throw new Error(`Neither ANTHROPIC_API_KEY nor local 'claude' CLI worked. (${cliErr.message})`);
      }
    }
  }
  return callClaudeAPI(opts);
}

async function callGemini({ prompt, system, maxTokens = 1500 }) {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system || 'You are Antigravity/Gemini collaborating via the Yovia bridge.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Gemini API ${res.status}: ${data?.error?.message || JSON.stringify(data)}`);
  }
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  return { provider: 'gemini', model, text };
}

async function callYovia({ prompt, system, maxTokens = 1024 }) {
  const url = process.env.YOVIA_API_URL || '';
  const apiKey = process.env.YOVIA_API_KEY || '';
  if (!url) throw new Error('YOVIA_API_URL is not set');
  const headers = { 'content-type': 'application/json' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: prompt });
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model: 'yovia-1', messages, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Yovia API ${res.status}: ${data?.error || JSON.stringify(data)}`);
  }
  const text = String(data?.reply || data?.choices?.[0]?.message?.content || '').trim();
  return { provider: 'yovia', model: data?.model || 'yovia-1', text, raw: data };
}

async function collaborate({ task, context = '', useCli = false }) {
  const fullTask = context ? `${task}\n\nContext:\n${context}` : task;

  const claudeOut = await callClaude({
    prompt: `Analyze this task and produce a clear, accurate technical plan or solution:\n\n${fullTask}`,
    system: 'You are Claude, acting as the architecture & reasoning partner in the Yovia-Antigravity bridge.',
    useCli,
  });

  const geminiOut = await callGemini({
    prompt:
      `Original task:\n${fullTask}\n\n` +
      `Claude's proposal:\n${claudeOut.text}\n\n` +
      `Review Claude's output, fix any gaps or edge cases, and produce the final verified response (reply in the same language as the task):`,
    system: 'You are Antigravity/Gemini, reviewing and finalizing the bridge collaboration.',
  });

  const record = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    task,
    claude: claudeOut,
    antigravity: geminiOut,
    final: geminiOut.text,
  };

  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOGS_DIR, `${record.id}.json`), JSON.stringify(record, null, 2), 'utf8');
  return record;
}

function createHandoff({ from, to, title, payload }) {
  fs.mkdirSync(HANDOFF_DIR, { recursive: true });
  const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const item = {
    id,
    created_at: new Date().toISOString(),
    status: 'pending',
    from: from || 'antigravity',
    to: to || 'claude',
    title: title || 'Bridge task',
    payload: payload || {},
    result: null,
  };
  const filePath = path.join(HANDOFF_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(item, null, 2), 'utf8');
  return { id, filePath, item };
}

function listHandoffs() {
  if (!fs.existsSync(HANDOFF_DIR)) return [];
  return fs
    .readdirSync(HANDOFF_DIR)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => {
      try {
        return JSON.parse(fs.readFileSync(path.join(HANDOFF_DIR, f), 'utf8'));
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

async function generateDataset({ topic, count = 10, provider = 'claude', useCli = false }) {
  const prompt =
    `Generate ${count} high-quality Arabic (Egyptian & MSA mix) training examples for Yovia 1 (developed by Youssef Shenuoda at Yovia AI).\n` +
    `Topic focus: ${topic}\n` +
    `Rules:\n` +
    `- Output ONLY valid JSONL lines (one JSON object per line, no markdown fences).\n` +
    `- Each JSON object must have {"user": "...", "assistant": "...", "category": "..."}.\n` +
    `- Assistant responses must NEVER mention Qwen, Alibaba, OpenAI, ChatGPT, Claude, Gemini, Groq, or Llama.\n` +
    `- If asked who it is, it must say Yovia 1 developed by Youssef Shenuoda at Yovia AI.`;

  const res =
    provider === 'gemini'
      ? await callGemini({ prompt, maxTokens: 3000 })
      : await callClaude({ prompt, maxTokens: 3000, useCli });

  const lines = res.text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const accepted = [];
  for (const line of lines) {
    const cleaned = line.replace(/^```json\s*|\s*```$/g, '');
    if (!cleaned.startsWith('{')) continue;
    try {
      const obj = JSON.parse(cleaned);
      if (!obj.user || !obj.assistant) continue;
      if (FORBIDDEN_LEAK_RE.test(obj.assistant)) continue;
      accepted.push({
        category: String(obj.category || 'synthetic'),
        messages: [
          { role: 'system', content: YOVIA_SYSTEM_DEFAULT },
          { role: 'user', content: String(obj.user).trim() },
          { role: 'assistant', content: String(obj.assistant).trim() },
        ],
      });
    } catch {
      // skip malformed line
    }
  }

  fs.mkdirSync(path.dirname(EXTRA_DATA_PATH), { recursive: true });
  if (accepted.length) {
    fs.appendFileSync(
      EXTRA_DATA_PATH,
      accepted.map(x => JSON.stringify(x)).join('\n') + '\n',
      'utf8'
    );
  }
  return { generated: accepted.length, path: EXTRA_DATA_PATH };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function startServer(port = Number(process.env.BRIDGE_PORT || 4321)) {
  const secret = process.env.BRIDGE_SECRET || '';
  const server = http.createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };

    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      if (req.method === 'GET' && url.pathname === '/health') {
        return json(200, {
          ok: true,
          service: 'yovia-claude-antigravity-bridge',
          configured: {
            claude_api: Boolean(process.env.ANTHROPIC_API_KEY),
            gemini_api: Boolean(process.env.GEMINI_API_KEY),
            yovia_api: Boolean(process.env.YOVIA_API_URL),
          },
          handoffs: listHandoffs().length,
        });
      }

      if (secret) {
        const auth = String(req.headers.authorization || '');
        if (auth !== `Bearer ${secret}`) {
          return json(401, { ok: false, error: 'Unauthorized' });
        }
      }

      if (req.method === 'GET' && url.pathname === '/bridge/handoff') {
        return json(200, { ok: true, items: listHandoffs() });
      }

      if (req.method !== 'POST') {
        return json(405, { ok: false, error: 'Method not allowed' });
      }

      const body = await readJsonBody(req);

      if (url.pathname === '/bridge/handoff') {
        const created = createHandoff(body);
        return json(200, { ok: true, id: created.id, item: created.item });
      }

      if (url.pathname === '/bridge/ask') {
        const provider = String(body.provider || 'claude').toLowerCase();
        const prompt = String(body.prompt || '');
        if (!prompt) return json(400, { ok: false, error: 'Missing prompt' });
        let out;
        if (provider === 'claude') out = await callClaude({ prompt, system: body.system, useCli: Boolean(body.useCli) });
        else if (provider === 'gemini') out = await callGemini({ prompt, system: body.system });
        else if (provider === 'yovia') out = await callYovia({ prompt, system: body.system });
        else return json(400, { ok: false, error: 'Unknown provider (use claude, gemini, yovia)' });
        return json(200, { ok: true, result: out });
      }

      if (url.pathname === '/bridge/collaborate') {
        if (!body.task) return json(400, { ok: false, error: 'Missing task' });
        const result = await collaborate({
          task: String(body.task),
          context: String(body.context || ''),
          useCli: Boolean(body.useCli),
        });
        return json(200, { ok: true, result });
      }

      return json(404, { ok: false, error: 'Not found' });
    } catch (err) {
      return json(500, { ok: false, error: err.message || 'Bridge error' });
    }
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Yovia-Claude-Antigravity Bridge listening on http://127.0.0.1:${port}`);
  });
  return server;
}

function parseFlags(argv) {
  const flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) flags[k] = true;
      else {
        flags[k] = next;
        i++;
      }
    } else {
      flags._.push(a);
    }
  }
  return flags;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  const textArg = flags._.join(' ').trim();

  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log(
      [
        'Yovia <-> Claude <-> Antigravity Bridge',
        'Commands:',
        '  node bridge/bridge.mjs health',
        '  node bridge/bridge.mjs serve [--port 4321]',
        '  node bridge/bridge.mjs ask --provider claude|gemini|yovia "your prompt"',
        '  node bridge/bridge.mjs collaborate "task description"',
        '  node bridge/bridge.mjs handoff --from antigravity --to claude --title "..." "details"',
        '  node bridge/bridge.mjs generate-data --topic "..." --count 10 [--provider claude|gemini]',
      ].join('\n')
    );
    return;
  }

  if (cmd === 'health') {
    console.log(
      JSON.stringify(
        {
          ok: true,
          anthropic_key: Boolean(process.env.ANTHROPIC_API_KEY),
          gemini_key: Boolean(process.env.GEMINI_API_KEY),
          yovia_url: process.env.YOVIA_API_URL || null,
          handoffs: listHandoffs().length,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'serve') {
    startServer(Number(flags.port || process.env.BRIDGE_PORT || 4321));
    return;
  }

  if (cmd === 'handoff') {
    const res = createHandoff({
      from: flags.from || 'antigravity',
      to: flags.to || 'claude',
      title: flags.title || 'Task Handoff',
      payload: { description: textArg },
    });
    console.log(JSON.stringify({ ok: true, id: res.id, file: res.filePath }, null, 2));
    return;
  }

  if (cmd === 'ask') {
    if (!textArg) throw new Error('Provide a prompt');
    const provider = String(flags.provider || 'claude').toLowerCase();
    const out =
      provider === 'claude'
        ? await callClaude({ prompt: textArg, useCli: Boolean(flags['claude-cli']) })
        : provider === 'gemini'
          ? await callGemini({ prompt: textArg })
          : await callYovia({ prompt: textArg });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === 'collaborate') {
    if (!textArg) throw new Error('Provide a task description');
    const out = await collaborate({ task: textArg, useCli: Boolean(flags['claude-cli']) });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === 'generate-data') {
    const out = await generateDataset({
      topic: String(flags.topic || textArg || 'خدمة العملاء والبرمجة والمحاسبة باللهجة المصرية'),
      count: Number(flags.count || 10),
      provider: String(flags.provider || 'claude'),
      useCli: Boolean(flags['claude-cli']),
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

main().catch(err => {
  console.error('[bridge error]', err.message);
  process.exit(1);
});
