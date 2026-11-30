import { after, afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type Socket } from "node:net";
import Redis from "ioredis";
import { readLikeCount } from "./likes";
import { getRedis } from "./redis";

const originalRedisUrl = process.env.REDIS_URL;

function resetClients() {
  globalThis.__redis?.disconnect();
  globalThis.__redis = undefined;
  globalThis.__redisReader?.disconnect();
  globalThis.__redisReader = undefined;
}

function useSilentPeer(peer: Server) {
  const address = peer.address();
  assert.ok(address && typeof address === "object");
  process.env.REDIS_URL = `redis://127.0.0.1:${address.port}`;
}

const noop = () => {};

function restoreRedisUrl() {
  if (originalRedisUrl === undefined) {
    delete process.env.REDIS_URL;
  } else {
    process.env.REDIS_URL = originalRedisUrl;
  }
}

describe("readLikeCount", () => {
  let silentPeer: Server;
  const sockets = new Set<Socket>();

  before(async () => {
    silentPeer = createServer((socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) =>
      silentPeer.listen(0, "127.0.0.1", resolve)
    );
  });

  afterEach(() => {
    resetClients();
    restoreRedisUrl();
  });

  after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => silentPeer.close(() => resolve()));
  });

  it("returns the stored count", async () => {
    assert.equal(await readLikeCount(() => ({ get: async () => "42", disconnect: noop })), 42);
  });

  it("starts at zero when the key does not exist", async () => {
    assert.equal(await readLikeCount(() => ({ get: async () => null, disconnect: noop })), 0);
  });

  it("returns null when REDIS_URL is missing", async () => {
    delete process.env.REDIS_URL;
    assert.equal(await readLikeCount(), null);
  });

  it(
    "returns null within the deadline when Redis accepts the connection but never answers",
    { timeout: 5000 },
    async () => {
      useSilentPeer(silentPeer);

      const startedAt = Date.now();
      assert.equal(await readLikeCount(), null);
      assert.ok(Date.now() - startedAt < 3000);
    }
  );

  it(
    "drops the silent connection after each timed-out read so pending reads cannot pile up",
    { timeout: 10000 },
    async () => {
      useSilentPeer(silentPeer);

      for (let attempt = 0; attempt < 3; attempt++) {
        assert.equal(await readLikeCount(), null);
        assert.equal(globalThis.__redisReader, undefined);
      }
    }
  );

  it("never disconnects the client used by like writes", { timeout: 5000 }, async () => {
    useSilentPeer(silentPeer);
    const writer = getRedis();

    assert.equal(await readLikeCount(), null);
    assert.equal(globalThis.__redis, writer);
    assert.notEqual(writer.status, "end");
  });

  it("releases only its own client when a replacement reader already exists", async () => {
    let staleDisconnected = false;
    const replacement = new Redis({ lazyConnect: true });
    const stale = {
      get: async () => {
        globalThis.__redisReader = replacement;
        throw new Error("Connection is closed.");
      },
      disconnect: () => {
        staleDisconnected = true;
      },
    };

    assert.equal(await readLikeCount(() => stale), null);
    assert.ok(staleDisconnected);
    assert.equal(globalThis.__redisReader, replacement);
    assert.notEqual(replacement.status, "end");
  });

  it("drops the shared reader once when overlapping reads time out together", { timeout: 5000 }, async () => {
    useSilentPeer(silentPeer);

    const results = await Promise.all([readLikeCount(), readLikeCount()]);
    assert.deepEqual(results, [null, null]);
    assert.equal(globalThis.__redisReader, undefined);
  });
});
