/**
 * ProductHunt 数据清洗转换器
 * 将 Crawlee 抓取的原始数据转换为系统标准 RawContent 格式
 */

import { RawDataJobPayload } from "../../queue/rawDataQueue";

export interface PHPost {
  id: string;
  name: string;
  tagline: string;
  description?: string;
  url: string;
  votesCount: number;
  topics?: { name: string }[];
  comments?: PHComment[];
}

export interface PHComment {
  id: string;
  body: string;
  votesCount: number;
  user?: { name: string };
}

export function transformPHPost(post: PHPost): RawDataJobPayload {
  const sections: { type: string; content: string }[] = [
    { type: "title", content: post.name },
    { type: "tagline", content: post.tagline },
  ];

  if (post.description) {
    sections.push({ type: "description", content: post.description });
  }

  if (post.topics?.length) {
    sections.push({
      type: "topics",
      content: post.topics.map((t) => t.name).join(", "),
    });
  }

  const socialContext =
    post.comments?.map((c) => ({
      platform: "ProductHunt",
      comment: c.body,
      upvotes: c.votesCount,
    })) || [];

  return {
    source: "ProductHunt",
    externalId: post.id,
    title: post.name,
    url: post.url,
    sections,
    socialContext,
    crawledAt: new Date().toISOString(),
  };
}
