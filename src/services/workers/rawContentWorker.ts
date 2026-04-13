import { Worker } from "bullmq";
import IORedis from "ioredis";
import { db } from "../../db";
import { rawContent } from "../../db/schema";
import { enqueueTranslation } from "../queue/translationQueue";
import { RAW_DATA_QUEUE_NAME, RawDataJobPayload } from "../queue/rawDataQueue";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

export const rawContentWorker = new Worker<RawDataJobPayload>(
  RAW_DATA_QUEUE_NAME,
  async (job) => {
    const payload = job.data;
    console.log(`[RawContentWorker] Processing job ${job.id} for ${payload.source}:${payload.externalId}`);

    try {
      // 1. Insert into Raw Content DB
      const [inserted] = await db.insert(rawContent).values({
        source: payload.source,
        externalId: payload.externalId,
        title: payload.title,
        url: payload.url,
        sections: payload.sections,
        socialContext: payload.socialContext,
        status: "pending",
        retryCount: job.attemptsMade,
      }).onConflictDoUpdate({
        target: rawContent.externalId,
        set: {
          title: payload.title,
          sections: payload.sections,
          socialContext: payload.socialContext,
          status: "pending",
          updatedAt: new Date(),
        }
      }).returning();

      console.log(`[RawContentWorker] Saved RawContent ID: ${inserted.id}`);

      // 2. Enqueue for Translation
      await enqueueTranslation({ rawContentId: inserted.id });
      console.log(`[RawContentWorker] Enqueued Translation for RawContent ID: ${inserted.id}`);

    } catch (error) {
      console.error(`[RawContentWorker] Failed to process job ${job.id}`, error);
      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

rawContentWorker.on("failed", (job, err) => {
  if (job) {
    console.log(`[RawContentWorker] Job ${job.id} failed: ${err.message}`);
  } else {
    console.log(`[RawContentWorker] Job failed: ${err.message}`);
  }
});
