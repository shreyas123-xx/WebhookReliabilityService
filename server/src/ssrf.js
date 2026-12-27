import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(ip, bits, 'ipv6');

export const isBlocked = (ip) => blocked.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
const allowed = () => (process.env.ALLOWED_HOSTS || '').split(',');

export function checkUrl(value) {
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('URL must be http or https');
  if (net.isIP(host) && isBlocked(host)) throw new Error('Private address not allowed');
  return url;
}

// Validates the address actually connected to, which also stops DNS rebinding.
function guardedLookup(host, options, cb) {
  dns.lookup(host, { ...options, all: true }, (err, list) => {
    if (err) return cb(err);
    if (!allowed().includes(host) && list.some((a) => isBlocked(a.address))) return cb(new Error('Private address not allowed'));
    options.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

export function post(value, body, headers) {
  const url = checkUrl(value);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).request(url,
      { method: 'POST', headers, lookup: guardedLookup, signal: AbortSignal.timeout(10000) },
      (res) => { res.resume(); resolve({ status: res.statusCode, headers: res.headers }); });
    req.on('error', reject);
    req.end(body);
  });
}
