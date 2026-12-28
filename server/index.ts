import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { createRequestHandler } from './app.ts';
import { readPublicHost } from './middlewares/access.ts';

const port = Number(process.env.PORT ?? 3000);
const publicHost = readPublicHost(process.env);
const { HTTPS_CERT_FILE: certFile, HTTPS_KEY_FILE: keyFile } = process.env;
if (Boolean(certFile) !== Boolean(keyFile)) {
  throw new Error('Укажите оба файла HTTPS.');
}
const protocol = certFile ? 'https' : 'http';
const networkAddresses = Object.entries(networkInterfaces()).flatMap(
  ([name, addresses]) =>
    (addresses ?? [])
      .filter(
        ({ family, internal, address }) =>
          family === 'IPv4' && !internal && !address.startsWith('169.254.'),
      )
      .map(({ address }) => ({ name, address })),
);
const preferredAddress =
  networkAddresses.find(({ name }) =>
    /wi-?fi|wireless|беспровод/i.test(name),
  ) ?? networkAddresses[0];
const serve = createRequestHandler(
  {
    protocol,
    networkAddresses,
    preferredAddress,
    listeningPort,
  },
  publicHost,
);

const serverOptions = { requestTimeout: 120000, headersTimeout: 10000 };
const server =
  certFile && keyFile
    ? createHttpsServer(
        {
          ...serverOptions,
          cert: await readFile(certFile),
          key: await readFile(keyFile),
        },
        serve,
      )
    : createServer(serverOptions, serve);

function listeningPort() {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Сервер не открыл TCP-порт.');
  }
  return address.port;
}

server.listen(port, '0.0.0.0', () => {
  if (publicHost) {
    console.log(`Экран ведущего: ${publicHost.origin}`);
    console.log(`Вход с телефона: ${publicHost.origin}/join`);
    return;
  }
  const actualPort = listeningPort();
  console.log(`Экран ведущего: ${protocol}://127.0.0.1:${actualPort}`);
  if (preferredAddress) {
    console.log(
      `Вход с телефона: ${protocol}://${preferredAddress.address}:${actualPort}/join`,
    );
  }
});
