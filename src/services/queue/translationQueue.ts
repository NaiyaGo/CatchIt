import { Queue } from "bullmq";
import IORedis from "ioredis";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

export interface TranslationJobPayload {
  rawContentId: number;
}

export const TRANSLATION_QUEUE_NAME = "translation-queue";

export const translationQueue = new Queue<TranslationJobPayload>(TRANSLATION_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 60_000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
});

export async function enqueueTranslation(payload: TranslationJobPayload) {
  return translationQueue.add(`translate:${payload.rawContentId}`, payload, {
    jobId: `translate:${payload.rawContentId}`,
  });
}
