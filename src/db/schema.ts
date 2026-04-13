/**
 * 核心数据库 Schema（基于 Drizzle ORM）
 * 作为全系统的契约：爬虫、AI、前端三方对齐
 */

export type ProcessingStatus = "pending" | "processing" | "completed" | "failed";

export interface RawContent {
  id: number;
  source: string;
  externalId: string;
  title: string;
  url: string;
  retryCount: number;
  sections: { type: string; content: string }[];
  socialContext?: { platform: string; comment: string; upvotes: number }[];
  status: ProcessingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface Article {
  id: number;
  rawContentId: number;
  simpleTitle: string;
  eli5Description: string;
  jargonDict?: { term: string; explanation: string }[];
  pitfalls?: string[];
  ttvMetrics?: { estHours: number; frictionLevel: "Low" | "Medium" | "High" };
  diagramCode?: string;
  consensusScore?: number;
  embedding?: number[];
  createdAt: Date;
}

export interface Recipe {
  id: number;
  articleId: number;
  title: string;
  targetAudience?: string;
  estimatedMinutes?: number;
  steps: { stepNumber: number; instruction: string }[];
  createdAt: Date;
}
