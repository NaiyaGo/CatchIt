/**
 * Crawlee 爬虫微服务配置
 * 企业级：支持代理池、自动重试、指纹隐藏、并发控制
 */

export interface CrawlerConfig {
  /** 最大并发请求数 */
  maxConcurrency: number;
  /** 单域名每秒最大请求数 */
  maxRequestsPerMinute: number;
  /** Crawlee 网络请求级最大重试次数 */
  maxRequestRetries: number;
  /** 是否使用无头浏览器（针对强反爬站点） */
  usePlaywright: boolean;
  /** 代理池列表（支持 BrightData 等第三方代理） */
  proxyUrls?: string[];
  /** 请求间隔最小/最大值（毫秒） */
  waitBetweenRequestsMin: number;
  waitBetweenRequestsMax: number;
}

export const defaultCrawlerConfig: CrawlerConfig = {
  maxConcurrency: 5,
  maxRequestsPerMinute: 30,
  maxRequestRetries: 3,
  usePlaywright: false,
  proxyUrls: process.env.PROXY_URLS?.split(",")?.map((s) => s.trim()).filter(Boolean),
  waitBetweenRequestsMin: 1000,
  waitBetweenRequestsMax: 3000,
};

export const hnConfig: Partial<CrawlerConfig> = {
  maxConcurrency: 3,
  maxRequestsPerMinute: 20,
  maxRequestRetries: 3,
  usePlaywright: false,
  waitBetweenRequestsMin: 1500,
  waitBetweenRequestsMax: 4000,
};

export const phConfig: Partial<CrawlerConfig> = {
  maxConcurrency: 2,
  maxRequestsPerMinute: 15,
  maxRequestRetries: 4,
  usePlaywright: true, // ProductHunt 可能需要 JS 渲染
  waitBetweenRequestsMin: 2000,
  waitBetweenRequestsMax: 5000,
};
