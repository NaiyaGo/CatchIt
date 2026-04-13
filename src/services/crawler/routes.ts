/**
 * Crawlee 路由处理器
 * 分别处理 HackerNews 和 ProductHunt 的抓取与清洗
 */

import { Request, CheerioCrawlingContext, PlaywrightCrawlingContext } from "crawlee";
import { enqueueRawData, RawDataJobPayload } from "../queue/rawDataQueue";
import { transformHNItem, HNItem, HNComment } from "./transformers/hn";
import { transformPHPost, PHPost } from "./transformers/ph";

// ------------------------------------------------------------------
// HackerNews 路由（基于官方 Firebase API，使用 CheerioCrawler 做 HTTP 请求）
// ------------------------------------------------------------------

export async function hnTopStoriesRoute(
  ctx: CheerioCrawlingContext
): Promise<void> {
  const { request, log, sendRequest } = ctx;
  log.info(`[HN] Fetching top stories list: ${request.url}`);

  const res = await sendRequest({ url: request.url, responseType: "json" });
  const storyIds: number[] = (res.body as unknown) as number[];
  const top20 = storyIds.slice(0, 20);

  // 将每个 story 加入队列，由 detail 路由处理
  const detailRequests = top20.map((id) => ({
    url: `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
    label: "hn-detail",
    userData: { storyId: id },
  }));

  await ctx.addRequests(detailRequests);
}

export async function hnDetailRoute(
  ctx: CheerioCrawlingContext
): Promise<void> {
  const { request, log, sendRequest } = ctx;
  log.info(`[HN] Fetching story detail: ${request.url}`);

  const res = await sendRequest({ url: request.url, responseType: "json" });
  const item = (res.body as unknown) as HNItem;

  if (!item || item.deleted || item.dead) {
    log.warning(`[HN] Story ${item?.id} is deleted/dead, skipping.`);
    return;
  }

  // 抓取前 3 条评论作为社交上下文
  let topComments: HNComment[] = [];
  if (item.kids && item.kids.length > 0) {
    const commentIds = item.kids.slice(0, 3);
    topComments = await Promise.all(
      commentIds.map(async (id) => {
        const cres = await sendRequest({
          url: `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
          responseType: "json",
        });
        return (cres.body as unknown) as HNComment;
      })
    );
  }

  const payload = transformHNItem(item, topComments.filter(Boolean));
  await pushToQueue(payload, log);
}

// ------------------------------------------------------------------
// ProductHunt 路由（基于页面抓取，使用 PlaywrightCrawler 应对 JS 渲染）
// ------------------------------------------------------------------

export async function phPostsRoute(
  ctx: PlaywrightCrawlingContext
): Promise<void> {
  const { page, request, log, enqueueLinks } = ctx;
  log.info(`[PH] Crawling posts page: ${request.url}`);

  // 示例：等待帖子列表渲染
  await page.waitForSelector("[data-test='post-item']", { timeout: 10000 });

  const posts = await page.evaluate(() => {
    const nodes = document.querySelectorAll("[data-test='post-item']");
    return Array.from(nodes).map((node) => {
      const name = node.querySelector("h2")?.textContent?.trim() || "";
      const tagline = node.querySelector("p")?.textContent?.trim() || "";
      const link = (node.querySelector("a") as HTMLAnchorElement)?.href || "";
      return { name, tagline, link };
    });
  });

  for (const post of posts) {
    if (!post.link) continue;
    const absoluteUrl = post.link.startsWith("http")
      ? post.link
      : `https://www.producthunt.com${post.link}`;
    await ctx.addRequests([
      {
        url: absoluteUrl,
        label: "ph-detail",
        userData: { name: post.name, tagline: post.tagline },
      },
    ]);
  }

  // 翻页逻辑（如果有）
  await enqueueLinks({
    selector: "a[rel='next']",
    label: "ph-list",
  });
}

export async function phDetailRoute(
  ctx: PlaywrightCrawlingContext
): Promise<void> {
  const { page, request, log } = ctx;
  log.info(`[PH] Crawling post detail: ${request.url}`);

  const description = await page
    .$eval("[data-test='post-description']", (el) => el.textContent?.trim())
    .catch(() => undefined);

  const post: PHPost = {
    id: request.url,
    name: request.userData.name || "",
    tagline: request.userData.tagline || "",
    description,
    url: request.url,
    votesCount: 0,
  };

  const payload = transformPHPost(post);
  await pushToQueue(payload, log);
}

// ------------------------------------------------------------------
// 通用辅助：投递到 BullMQ
// ------------------------------------------------------------------

async function pushToQueue(
  payload: RawDataJobPayload,
  log: { info: (msg: string) => void; error: (msg: string) => void }
): Promise<void> {
  try {
    await enqueueRawData(payload);
    log.info(`[Queue] Enqueued ${payload.source}:${payload.externalId}`);
  } catch (err) {
    log.error(
      `[Queue] Failed to enqueue ${payload.source}:${payload.externalId}: ${err}`
    );
    throw err; // 抛出异常让 Crawlee 重试
  }
}
