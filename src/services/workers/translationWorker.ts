import { Worker } from "bullmq";
import IORedis from "ioredis";
import { eq } from "drizzle-orm";
import { db } from "../../db";
import { rawContent, articles, recipes } from "../../db/schema";
import { TRANSLATION_QUEUE_NAME, TranslationJobPayload } from "../queue/translationQueue";
import { translateContent } from "../ai/translation";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

export const translationWorker = new Worker<TranslationJobPayload>(
  TRANSLATION_QUEUE_NAME,
  async (job) => {
    const { rawContentId } = job.data;
    console.log(`[TranslationWorker] Processing job ${job.id} for RawContent ID: ${rawContentId}`);

    try {
      // 1. Fetch raw content
      const [raw] = await db.select().from(rawContent).where(eq(rawContent.id, rawContentId));
      if (!raw) {
        throw new Error(`RawContent ID ${rawContentId} not found.`);
      }

      // Mark as processing
      await db.update(rawContent).set({ status: "processing", retryCount: job.attemptsMade }).where(eq(rawContent.id, rawContentId));

      // 2. Call AI Service
      const aiResult = await translateContent(raw);

      // 3. Save to Articles & Recipes in a transaction
      await db.transaction(async (tx) => {
        const [insertedArticle] = await tx.insert(articles).values({
          rawContentId: raw.id,
          simpleTitle: aiResult.article.simpleTitle,
          eli5Description: aiResult.article.eli5Description,
          jargonDict: aiResult.article.jargonDict,
          pitfalls: aiResult.article.pitfalls,
          ttvMetrics: aiResult.article.ttvMetrics,
          diagramCode: aiResult.article.diagramCode,
        }).onConflictDoUpdate({
          target: articles.rawContentId,
          set: {
            simpleTitle: aiResult.article.simpleTitle,
            eli5Description: aiResult.article.eli5Description,
            jargonDict: aiResult.article.jargonDict,
            pitfalls: aiResult.article.pitfalls,
            ttvMetrics: aiResult.article.ttvMetrics,
            diagramCode: aiResult.article.diagramCode,
          }
        }).returning();

        // Delete existing recipes for this article
        await tx.delete(recipes).where(eq(recipes.articleId, insertedArticle.id));

        if (aiResult.recipes && aiResult.recipes.length > 0) {
          await tx.insert(recipes).values(
            aiResult.recipes.map(recipe => ({
              articleId: insertedArticle.id,
              title: recipe.title,
              targetAudience: recipe.targetAudience,
              estimatedMinutes: recipe.estimatedMinutes,
              steps: recipe.steps,
            }))
          );
        }

        // Mark raw content as completed
        await tx.update(rawContent).set({ status: "completed" }).where(eq(rawContent.id, rawContentId));
      });

      console.log(`[TranslationWorker] Successfully processed and saved Article for RawContent ID: ${rawContentId}`);

    } catch (error) {
      console.error(`[TranslationWorker] Failed to process job ${job.id}`, error);

      // Update retry count and status to failed on rawContent
      try {
        await db.update(rawContent)
          .set({ status: "failed", retryCount: job.attemptsMade })
          .where(eq(rawContent.id, rawContentId));
      } catch (dbError) {
        console.error(`[TranslationWorker] Failed to update rawContent status to failed`, dbError);
      }

      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 2, // Keep concurrency low since AI calls are expensive
  }
);

translationWorker.on("failed", (job, err) => {
  if (job) {
    console.log(`[TranslationWorker] Job ${job.id} failed: ${err.message}`);
  } else {
    console.log(`[TranslationWorker] Job failed: ${err.message}`);
  }
});
