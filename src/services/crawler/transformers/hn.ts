/**
 * HackerNews 数据清洗转换器
 * 将 Crawlee 抓取的原始 HTML/JSON 转换为系统标准 RawContent 格式
 */

import { RawDataJobPayload } from "../../queue/rawDataQueue";

export interface HNItem {
  id: number;
  title: string;
  url?: string;
  text?: string;
  by: string;
  time: number;
  score: number;
  descendants?: number;
  kids?: number[];
  deleted?: boolean;
  dead?: boolean;
}

export interface HNComment {
  id: number;
  by?: string;
  text?: string;
  kids?: number[];
  time: number;
}

export function transformHNItem(
  item: HNItem,
  topComments: HNComment[] = []
): RawDataJobPayload {
  const sections: { type: string; content: string }[] = [
    { type: "title", content: item.title },
  ];

  if (item.text) {
    sections.push({ type: "description", content: stripHtml(item.text) });
  }

  const socialContext = topComments
    .filter((c) => c.text)
    .map((c) => ({
      platform: "HackerNews",
      comment: stripHtml(c.text!),
      upvotes: 0, // HN API 不直接返回评论票数，可留空
    }));

  return {
    source: "HackerNews",
    externalId: String(item.id),
    title: item.title,
    url: item.url || `https://news.ycombinator.com/item?id=${item.id}`,
    sections,
    socialContext,
    crawledAt: new Date().toISOString(),
  };
}

function stripHtml(html: string): string {
  return html
    .replace(/<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .trim();
}
