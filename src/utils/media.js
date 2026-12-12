import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { AppError } from './AppError.js';

const MAX_BYTES = 16 * 1024 * 1024; // 16 MB per media file

// True for addresses inside your own machine or network.
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||           // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7)); // IPv4 in IPv6
  return v6 === '::1' || v6 === '::' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80');
}

// Downloads a file from a URL the client gave us.
// Without the private-address check, a client could make YOUR server fetch
// internal addresses (127.0.0.1, your database host, cloud metadata).
// This is called SSRF.
export async function downloadMedia(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new AppError('Invalid media url', 422);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new AppError('Media url must be http or https', 422);
  }

  const addresses = await dns.lookup(url.hostname, { all: true }).catch(() => []);
  if (!addresses.length || addresses.some((a) => isPrivateIp(a.address))) {
    throw new AppError('Media url is not reachable', 422);
  }

  const pinnedLookup = (_hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    const candidates = options?.family
      ? addresses.filter(({ family }) => family === options.family)
      : addresses;
    if (!candidates.length) {
      callback(new Error('No resolved address matches the requested family'));
      return;
    }
    if (options?.all) {
      callback(null, candidates);
    } else {
      callback(null, candidates[0].address, candidates[0].family);
    }
  };
  const transport = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    let settled = false;
    let timeout;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(result);
    };

    let request;
    try {
      request = transport.get(url, { agent: false, lookup: pinnedLookup }, (response) => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          finish(new AppError('Could not download media from url', 422));
          response.destroy();
          return;
        }

        if (Number(response.headers['content-length']) > MAX_BYTES) {
          finish(new AppError('Media file is too large (max 16 MB)', 413));
          response.destroy();
          return;
        }

        const chunks = [];
        let totalBytes = 0;
        response.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BYTES) {
            finish(new AppError('Media file is too large (max 16 MB)', 413));
            response.destroy();
            request.destroy();
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          finish(null, {
            buffer: Buffer.concat(chunks),
            contentType: response.headers['content-type'] || null,
          });
        });
        response.on('aborted', () => finish(new AppError('Could not download media from url', 422)));
        response.on('error', () => finish(new AppError('Could not download media from url', 422)));
      });
    } catch {
      finish(new AppError('Could not download media from url', 422));
      return;
    }

    timeout = setTimeout(() => request.destroy(new Error('Media download timed out')), 20_000);
    request.on('error', () => finish(new AppError('Could not download media from url', 422)));
  });
}

// Accepts plain base64 or a data URL ("data:image/png;base64,....")
export function decodeBase64(value) {
  const buffer = Buffer.from(value.replace(/^data:[^;]+;base64,/, ''), 'base64');
  if (!buffer.length) throw new AppError('base64 is empty or invalid', 422);
  return buffer;
}