/**
 * BullMQ 消息队列封装 —— RawDataQueue
 * 爬虫抓取完成后将清洗数据投递至此，供下游 Tagger Worker 消费
 */
import { Queue } from "bullmq";
import IORedis from "ioredis";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

export interface RawDataJobPayload {
  source: "HackerNews" | "ProductHunt";
  externalId: string;
  title: string;
  url: string;
  sections: { type: string; content: string }[];
  socialContext?: { platform: string; comment: string; upvotes: number }[];
  crawledAt: string;
}

export const RAW_DATA_QUEUE_NAME = "raw-data-queue";

export const rawDataQueue = new Queue<RawDataJobPayload>(RAW_DATA_QUEUE_NAME, {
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

export async function enqueueRawData(payload: RawDataJobPayload) {
  return rawDataQueue.add(`ingest:${payload.source}:${payload.externalId}`, payload, {
    jobId: `${payload.source}:${payload.externalId}`,
  });
}
