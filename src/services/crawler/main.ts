/**
 * Crawlee 爬虫微服务入口
 * 工业级配置：代理池、指数退避重试、并发控制、死信隔离
 */

import "dotenv/config";
import {
  CheerioCrawler,
  PlaywrightCrawler,
  ProxyConfiguration,
  RequestQueue,
  log,
} from "crawlee";
import { defaultCrawlerConfig, hnConfig, phConfig } from "./config";
import {
  hnTopStoriesRoute,
  hnDetailRoute,
  phPostsRoute,
  phDetailRoute,
} from "./routes";

async function main() {
  log.setLevel(log.LEVELS.INFO);
  log.info("Starting enterprise crawler service...");

  // -----------------------------------------------------------
  // 1. 代理池配置（BrightData 或原生代理）
  // -----------------------------------------------------------
  const proxyConfiguration =
    defaultCrawlerConfig.proxyUrls && defaultCrawlerConfig.proxyUrls.length > 0
      ? new ProxyConfiguration({
          proxyUrls: defaultCrawlerConfig.proxyUrls,
        })
      : undefined;

  // -----------------------------------------------------------
  // 2. HackerNews CheerioCrawler（API 抓取，无需 JS 渲染）
  // -----------------------------------------------------------
  const hnQueue = await RequestQueue.open("hn-queue");
  const hnCrawler = new CheerioCrawler({
    requestQueue: hnQueue,
    proxyConfiguration,
    maxConcurrency: hnConfig.maxConcurrency ?? defaultCrawlerConfig.maxConcurrency,
    maxRequestsPerMinute: hnConfig.maxRequestsPerMinute ?? defaultCrawlerConfig.maxRequestsPerMinute,
    maxRequestRetries: hnConfig.maxRequestRetries ?? defaultCrawlerConfig.maxRequestRetries,
    requestHandlerTimeoutSecs: 30,
    retryOnBlocked: true,
    requestHandler: async (ctx) => {
      const { request } = ctx;
      if (request.label === "hn-detail") {
        await hnDetailRoute(ctx);
      } else {
        await hnTopStoriesRoute(ctx);
      }
    },
    failedRequestHandler: async ({ request }, err) => {
      log.error(`[HN] Request ${request.url} failed after all retries: ${err}`);
      // 可在此扩展：写入死信表或发送到监控告警（Sentry）
    },
  });

  // -----------------------------------------------------------
  // 3. ProductHunt PlaywrightCrawler（需 JS 渲染，应对反爬）
  // -----------------------------------------------------------
  const phQueue = await RequestQueue.open("ph-queue");
  const phCrawler = new PlaywrightCrawler({
    requestQueue: phQueue,
    proxyConfiguration,
    maxConcurrency: phConfig.maxConcurrency ?? defaultCrawlerConfig.maxConcurrency,
    maxRequestsPerMinute: phConfig.maxRequestsPerMinute ?? defaultCrawlerConfig.maxRequestsPerMinute,
    maxRequestRetries: phConfig.maxRequestRetries ?? defaultCrawlerConfig.maxRequestRetries,
    requestHandlerTimeoutSecs: 60,
    retryOnBlocked: true,
    launchContext: {
      launchOptions: {
        headless: true,
      },
    },
    preNavigationHooks: [
      async (_ctx, gotoOptions) => {
        // 模拟真实用户行为：随机等待
        const delay = Math.floor(
          Math.random() *
            ((phConfig.waitBetweenRequestsMax ?? 5000) -
              (phConfig.waitBetweenRequestsMin ?? 2000) +
              1) +
            (phConfig.waitBetweenRequestsMin ?? 2000)
        );
        await new Promise((r) => setTimeout(r, delay));
        gotoOptions.waitUntil = "networkidle";
      },
    ],
    requestHandler: async (ctx) => {
      const { request } = ctx;
      if (request.label === "ph-detail") {
        await phDetailRoute(ctx);
      } else {
        await phPostsRoute(ctx);
      }
    },
    failedRequestHandler: async ({ request }, err) => {
      log.error(`[PH] Request ${request.url} failed after all retries: ${err}`);
    },
  });

  // -----------------------------------------------------------
  // 4. 注入种子 URL 并启动
  // -----------------------------------------------------------
  await hnQueue.addRequest({
    url: "https://hacker-news.firebaseio.com/v0/topstories.json",
    label: "hn-list",
  });

  await phQueue.addRequest({
    url: "https://www.producthunt.com/",
    label: "ph-list",
  });

  // 并行启动两个爬虫（独立队列，互不阻塞）
  await Promise.all([hnCrawler.run(), phCrawler.run()]);
}

main().catch((err) => {
  log.error("Crawler service crashed:", err);
  process.exit(1);
});
