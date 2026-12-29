'use strict';
// Zero-dependency SMTP client used by the company-site endpoints.
// Host/port come from env so the same code works for Gmail (465/587) or any relay.
const tls = require('tls');
const net = require('net');
const crypto = require('crypto');

function b64(s) {
  return Buffer.from(s, 'utf8').toString('base64');
}
function oneLine(s) {
  return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim();
}
function encodeWord(s) {
  const v = oneLine(s);
  if (/^[\x20-\x7e]*$/.test(v)) return v;
  return '=?UTF-8?B?' + b64(v) + '?=';
}

function makeReader(sock) {
  let buf = '';
  let waiter = null;
  let failure = null;
  function scan() {
    const lines = buf.split('\r\n');
    for (let i = 0; i < lines.length - 1; i++) {
      const m = /^(\d{3})([ -])/.exec(lines[i]);
      if (m && m[2] === ' ') {
        const reply = lines.slice(0, i + 1).join('\n');
        buf = lines.slice(i + 1).join('\r\n');
        return reply;
      }
    }
    return null;
  }
  function settle() {
    if (!waiter) return;
    const r = scan();
    if (r !== null) {
      const w = waiter;
      waiter = null;
      w.resolve(r);
    }
  }
  sock.on('data', (d) => {
    buf += d.toString('utf8');
    settle();
  });
  sock.on('error', (e) => {
    failure = e;
    if (waiter) {
      const w = waiter;
      waiter = null;
      w.reject(e);
    }
  });
  sock.on('close', () => {
    if (waiter) {
      const w = waiter;
      waiter = null;
      w.reject(new Error('smtp: connection closed'));
    }
  });
  return function read(timeoutMs) {
    return new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      const r = scan();
      if (r !== null) return resolve(r);
      const entry = { resolve, reject };
      waiter = entry;
      setTimeout(() => {
        if (waiter === entry) {
          waiter = null;
          reject(new Error('smtp: timeout'));
        }
      }, timeoutMs || 20000);
    });
  };
}

function buildMessage({ from, fromName, to, replyTo, subject, text }) {
  const domain = (from.split('@')[1] || 'localhost').trim();
  const msgId = `<${crypto.randomUUID()}@${domain}>`;
  const body = b64(text).replace(/(.{76})/g, '$1\r\n');
  const headers = [
    `From: ${encodeWord(fromName)} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${oneLine(replyTo)}>` : null,
    `Subject: ${encodeWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64'
  ].filter(Boolean);
  return headers.join('\r\n') + '\r\n\r\n' + body;
}

function connectRaw(host, port) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('smtp: connect timeout'));
    }, 20000);
    sock.once('connect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

function connectTls(host, port, socket) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect(socket ? { socket, servername: host } : { host, port, servername: host });
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('smtp: tls timeout'));
    }, 20000);
    sock.once('secureConnect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

async function deliver(host, port, useStartTls, opts) {
  const user = opts.user;
  const pass = opts.pass;
  let sock = useStartTls ? await connectRaw(host, port) : await connectTls(host, port);
  let read = makeReader(sock);

  function cmd(line, expect) {
    sock.write(line + '\r\n');
    return read().then((reply) => {
      if (!expect.test(reply)) {
        throw new Error('unexpected reply to ' + line.split(' ')[0] + ': ' + reply.slice(0, 160));
      }
      return reply;
    });
  }

  try {
    const greeting = await read();
    if (!/^220/.test(greeting)) throw new Error('bad greeting ' + greeting.slice(0, 120));
    await cmd('EHLO company-yovia.vercel.app', /^250/);
    if (useStartTls) {
      await cmd('STARTTLS', /^220/);
      sock.removeAllListeners('data');
      sock.removeAllListeners('error');
      sock.removeAllListeners('close');
      sock = await connectTls(host, port, sock);
      read = makeReader(sock);
      await cmd('EHLO company-yovia.vercel.app', /^250/);
    }
    await cmd('AUTH LOGIN', /^334/);
    await cmd(b64(user), /^334/);
    await cmd(b64(pass), /^235/);
    await cmd(`MAIL FROM:<${user}>`, /^250/);
    await cmd(`RCPT TO:<${oneLine(opts.to)}>`, /^25[01]/);
    await cmd('DATA', /^354/);
    const msg = buildMessage({
      from: user,
      fromName: opts.fromName || 'Yovia',
      to: oneLine(opts.to),
      replyTo: opts.replyTo,
      subject: opts.subject,
      text: opts.text
    });
    sock.write(msg + '\r\n.\r\n');
    const done = await read();
    if (!/^250/.test(done)) throw new Error('message rejected: ' + done.slice(0, 160));
    sock.write('QUIT\r\n');
    return { ok: true, port };
  } finally {
    try {
      sock.end();
    } catch (e) {
      /* closed */
    }
  }
}

async function sendMail(opts) {
  const host = opts.host || process.env.COMPANY_SMTP_HOST || 'smtp.gmail.com';
  const user = opts.user || process.env.COMPANY_SMTP_USER;
  const pass = opts.pass || process.env.COMPANY_SMTP_PASS;
  if (!user || !pass) throw new Error('smtp: credentials missing');

  const wanted = Number(opts.port || process.env.COMPANY_SMTP_PORT || 465);
  const modes = wanted === 587
    ? [{ port: 587, starttls: true }, { port: 465, starttls: false }]
    : [{ port: 465, starttls: false }, { port: 587, starttls: true }];

  const errors = [];
  for (const mode of modes) {
    try {
      return await deliver(host, mode.port, mode.starttls, { user, pass, to: opts.to, fromName: opts.fromName, replyTo: opts.replyTo, subject: opts.subject, text: opts.text });
    } catch (e) {
      errors.push(mode.port + ': ' + e.message);
    }
  }
  throw new Error('smtp: ' + errors.join(' | '));
}

module.exports = { sendMail };
