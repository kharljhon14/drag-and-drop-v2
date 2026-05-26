import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import { Readable } from 'stream';

const readEnvBool = (value) => value === 'true';
const readEnv = (key, fallback) => process.env[key] ?? fallback ?? '';

const host = readEnv('PVL_PROXY_HOST', readEnv('HOST', 'dev.zesty.io'));
const port = Number(readEnv('PVL_PROXY_PORT', readEnv('PORT', '5174')));
const proxyPath = readEnv('PVL_PROXY_PATH', 'pvl-proxy').replace(/^\/+|\/+$/g, '');
const allowedSuffix = readEnv('PVL_PROXY_ALLOWED_SUFFIX', '-dev.webengine.zesty.io');
const httpsEnabled = readEnvBool(readEnv('PVL_PROXY_HTTPS', readEnv('HTTPS', 'true')));
const debug = readEnvBool(readEnv('PVL_PROXY_DEBUG', 'false'));

const keyFile = readEnv('SSL_KEY_FILE', './certs/dev.zesty.io-key.pem');
const certFile = readEnv('SSL_CRT_FILE', './certs/dev.zesty.io.pem');

const loadTls = () => {
  if (!httpsEnabled) return undefined;
  return {
    key: fs.readFileSync(path.resolve(keyFile)),
    cert: fs.readFileSync(path.resolve(certFile))
  };
};

const log = (...args) => {
  if (debug) {
    console.log('[pvl-proxy]', ...args);
  }
};

const getHeader = (headers, name) => {
  const value = headers[name.toLowerCase()];
  if (Array.isArray(value)) return value.join(', ');
  return value ?? null;
};

const corsHeaders = (origin, requestHeaders) => {
  const headers = {};
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['access-control-allow-credentials'] = 'true';
    headers['vary'] = 'Origin';
  } else {
    headers['access-control-allow-origin'] = '*';
  }
  headers['access-control-allow-methods'] = 'GET,POST,PUT,PATCH,DELETE,OPTIONS';
  headers['access-control-allow-headers'] =
    getHeader(requestHeaders, 'access-control-request-headers') ?? 'content-type, authorization';
  return headers;
};

const isAllowedHost = (targetHost) => {
  if (allowedSuffix === '*') return true;
  return targetHost.endsWith(allowedSuffix);
};

const proxyPrefix = proxyPath ? `/${proxyPath}` : '';

const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

const toFetchHeaders = (headers) => {
  const mapped = new Headers();
  Object.entries(headers).forEach(([key, value]) => {
    if (value === undefined) return;
    if (Array.isArray(value)) {
      mapped.set(key, value.join(', '));
    } else {
      mapped.set(key, value);
    }
  });
  return mapped;
};

const handler = async (req, res) => {
  try {
    const method = req.method ?? 'GET';
    const origin = getHeader(req.headers, 'origin');
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? host}`);

    if (method === 'OPTIONS') {
      const headers = corsHeaders(origin, req.headers);
      res.writeHead(204, headers);
      res.end();
      return;
    }

    if (proxyPrefix && !url.pathname.startsWith(proxyPrefix)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const targetHost = url.searchParams.get('pvlHost');
    if (!targetHost) {
      res.writeHead(400, { 'content-type': 'text/plain' });
      res.end('Missing pvlHost query param.');
      return;
    }

    if (!isAllowedHost(targetHost)) {
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end('Target host not allowed.');
      return;
    }

    url.searchParams.delete('pvlHost');
    if (proxyPrefix) {
      url.pathname = url.pathname.slice(proxyPrefix.length) || '/';
    }

    const targetUrl = new URL(url.toString());
    targetUrl.protocol = 'https:';
    targetUrl.host = targetHost;

    const headers = toFetchHeaders(req.headers);
    headers.set('host', targetHost);
    headers.delete('origin');
    headers.delete('referer');

    log(`${method} ${url.pathname} -> ${targetUrl.toString()}`);

    const body =
      method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);

    const response = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.length ? body : undefined,
      redirect: 'manual'
    });

    const responseHeaders = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });
    const cors = corsHeaders(origin, req.headers);
    Object.entries(cors).forEach(([key, value]) => {
      responseHeaders[key] = value;
    });

    res.writeHead(response.status, response.statusText, responseHeaders);

    if (response.body) {
      Readable.fromWeb(response.body).pipe(res);
      return;
    }

    res.end();
  } catch (error) {
    log('Proxy error', error);
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Proxy error');
  }
};

const server = httpsEnabled
  ? https.createServer(loadTls(), handler)
  : http.createServer(handler);

server.listen(port, host, () => {
  log(`Listening on ${httpsEnabled ? 'https' : 'http'}://${host}:${port}${proxyPrefix}`);
});
