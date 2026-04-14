import {
  pgTable,
  serial,
  text,
  timestamp,
  vector,
  jsonb,
  integer,
  pgEnum
} from 'drizzle-orm/pg-core';

// --- 枚举类型定义 ---
// 定义文章的处理状态，完美适配 BullMQ 的流水线机制
export const processingStatusEnum = pgEnum('processing_status', [
  'pending',    // 刚抓取完，等待 AI 处理
  'processing', // AI 正在处理（防并发重复处理）
  'completed',  // 处理完毕，可发布
  'failed'      // 处理失败（大模型报错或超时），等待重试
]);

// --- 核心表 1：生肉数据池 (Raw Content) ---
export const rawContent = pgTable('raw_content', {
  id: serial('id').primaryKey(),
  source: text('source').notNull(),         // 如 'HackerNews', 'ProductHunt'
  externalId: text('external_id').unique(), // 源站唯一 ID，防止重复抓取
  title: text('title').notNull(),
  url: text('url').notNull(),
  retryCount: integer('retry_count').default(0).notNull(),//当 retryCount >= 3 时，我们将它的状态从 pending 改为 failed（进入死信队列，等待人工排查），而不是让它无限重试。
  // 基础内容区块（如正文、长描述）
  sections: jsonb('sections').notNull().$type<{ type: string; content: string }[]>(),

  // 【方案一落地】存储爬虫额外抓取的 Reddit/HN 评论等社交上下文
  socialContext: jsonb('social_context').$type<{ platform: string; comment: string; upvotes: number }[]>(),

  // 流水线状态
  status: processingStatusEnum('status').default('pending').notNull(),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// --- 核心表 2：降维科普文章 (Simplified Articles) ---
export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  rawContentId: integer('raw_content_id').references(() => rawContent.id, { onDelete: 'cascade' }).unique(),

  // AI 降维后的数据
  simpleTitle: text('simple_title').notNull(),
  eli5Description: text('eli5_description').notNull(),
  jargonDict: jsonb('jargon_dict').$type<{ term: string; explanation: string }[]>(),

  // 【方案一落地】红方 Agent 提取的避坑指南
  pitfalls: jsonb('pitfalls').$type<string[]>(),

  // 【方案二落地】TTV 仪表盘数据与 Mermaid 架构图
  ttvMetrics: jsonb('ttv_metrics').$type<{ estHours: number; frictionLevel: 'Low' | 'Medium' | 'High' }>(),
  diagramCode: text('diagram_code'), // 存储 Mermaid 语法代码

  // 【方案四预留】多模型共识评分
  consensusScore: integer('consensus_score'),

  // 用于向量检索查重的字段 (HNSW 索引支持)
  embedding: vector('embedding', { dimensions: 1536 }),

  createdAt: timestamp('created_at').defaultNow(),
});

// --- 核心表 3：实操配方 (Recipes) [方案三落地] ---
// 将复杂的工具原子化为特定的操作步骤，一对多关联
export const recipes = pgTable('recipes', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id').references(() => articles.id, { onDelete: 'cascade' }),

  title: text('title').notNull(),           // 例如："一键搭建不泄密的财务规章助手"
  targetAudience: text('target_audience'),  // 例如："财务助理"
  estimatedMinutes: integer('estimated_minutes'), // 例如：15

  // 具体的执行步骤
  steps: jsonb('steps').notNull().$type<{ stepNumber: number; instruction: string }[]>(),

  createdAt: timestamp('created_at').defaultNow(),
});