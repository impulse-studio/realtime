'use server'

import { getRedis, LIKES_KEY } from '../lib/redis'
import { getServerRealtime } from '../lib/realtime/server'

export async function incrementLikesAction(): Promise<void> {
  try {
    const redis = getRedis()

    const newCount = await redis.incr(LIKES_KEY)

    const realtime = getServerRealtime()
    await realtime.push('demo:likes:updated', { count: newCount })
  } catch (error) {
    console.error('Failed to increment likes:', error)
    throw error
  }
}