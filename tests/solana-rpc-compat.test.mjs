import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { Connection } from '@solana/web3.js';

test('legacy Solana web3.js RPC calls work with the patched Jayson browser client', async () => {
  const receivedMethods = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    receivedMethods.push(payload.method);

    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({
      jsonrpc: '2.0',
      id: payload.id,
      result: {
        'solana-core': '1.18.26',
        'feature-set': 123,
      },
    }));
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    const connection = new Connection(`http://127.0.0.1:${address.port}`, 'confirmed');
    const version = await connection.getVersion();

    assert.deepEqual(version, {
      'solana-core': '1.18.26',
      'feature-set': 123,
    });
    assert.deepEqual(receivedMethods, ['getVersion']);
  } finally {
    const closed = once(server, 'close');
    server.close();
    await closed;
  }
});


import { isRetryableRpcErrorCode } from '../lib/server/rpc-retry.ts';

test('only transient block-unavailable JSON-RPC errors are marked retryable', () => {
  assert.equal(isRetryableRpcErrorCode(-32004), true);
  assert.equal(isRetryableRpcErrorCode(-32602), false);
  assert.equal(isRetryableRpcErrorCode(-32000), false);
  assert.equal(isRetryableRpcErrorCode(undefined), false);
});
