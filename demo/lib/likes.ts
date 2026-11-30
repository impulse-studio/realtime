import type Redis from "ioredis";
import { getReadRedis, LIKES_KEY, releaseReadRedis } from "./redis";

const READ_TIMEOUT_MS = 2000;

type ReadClient = Pick<Redis, "get" | "disconnect">;

export async function readLikeCount(
  getClient: () => ReadClient = getReadRedis
): Promise<number | null> {
  let client: ReadClient | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    client = getClient();
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Redis read timed out after ${READ_TIMEOUT_MS}ms`)),
        READ_TIMEOUT_MS
      );
    });
    const count = await Promise.race([client.get(LIKES_KEY), deadline]);
    return count ? parseInt(count, 10) : 0;
  } catch (error) {
    console.error("Failed to read likes, hiding the like demo:", error);
    if (client) {
      releaseReadRedis(client);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
