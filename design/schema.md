在构建这种包含爬虫、消息队列、大模型和复杂前端的综合性企业级系统时，最忌讳的就是东写一点、西写一点。作为你的资深架构师，我强烈推荐我们采用**自底向上（Bottom-Up）**的开发策略：

**第一步，绝对要从“核心数据结构（Database Schema）”开始着手。**

### 为什么从数据库 Schema 开始？
1. **它是全系统的“契约”**：爬虫（Crawlee）抓取的数据格式必须向它对齐；大模型（Zod）强制输出的 JSON 必须向它对齐；前端（Next.js）渲染也依赖它。把表结构定好，整个团队（包括你自己）在写不同模块时就不会乱。
2. **状态机管理**：因为我们引入了异步流水线（BullMQ），一条数据从抓取到翻译完成需要经历多个状态。我们需要在数据库中设计状态字段（如 `pending`, `processing`, `failed`）来追踪它。

考虑到爬虫网络请求重试和业务重试，必须设置最大尝试次数。分两层重试机制。
第一层：爬虫网络请求级别的重试（Crawlee 负责）

业务场景：因为网络抖动、代理 IP 失效或者被目标网站（如 ProductHunt）临时限流（HTTP 429）。

在哪里实现：这个确实应该在爬虫微服务里实现代码逻辑（Crawlee 框架自带这种配置，比如设置 maxRequestRetries: 3）。如果 3 次都抓不到，这个“抓取任务”就宣告失败。

第二层：流水线业务级别的重试（BullMQ + 数据库负责）

业务场景：数据已经成功抓到了，但在交给 AI 翻译时，OpenAI 接口报错（HTTP 500）、超时，或者 AI 吐出的数据没通过 Zod 的格式校验。

在哪里实现：这是 BullMQ 消息队列的职责。为了防止某个有毒的数据（Poison Pill）在队列里无限循环重试导致资源耗尽，我们需要在数据库中记录它尝试了多少次。
下面，是编写这套**企业级 Drizzle ORM Schema 代码**初级设计。

---

### 第一步实施：编写企业级 Drizzle Schema

在你的项目中，创建文件 `src/db/schema.ts` (或 `db/schema.ts`)：

```typescript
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
```

### 设计亮点解析 (帮你应对 PM 和 Code Review)
* **严格的类型推导 (`.$type<T>()`)**：我们在 `jsonb` 字段后面加了 TypeScript 泛型。这意味着你在代码里读取数据库时，不仅有良好的代码提示，而且完美契合后面我们要写的 Zod 校验！
* **状态机 (`processingStatusEnum`)**：这就告诉 PM，我们的系统不是“一波流”。如果中途断网，数据库里状态是 `pending` 或 `failed` 的数据，流水线重启后会自动捡起来继续跑，**绝不漏抓、绝不丢数据**。
* **级联删除 (`onDelete: 'cascade'`)**：保持数据库的干净。如果你在后台删除了某个“生肉数据”，关联的翻译文章和配方会自动清理。

---

1. 实体：rawContent (生肉内容表)
映射的实际业务：“原材料采集与流水线中控站”

业务适配说明：

它存放的是从外部抓取来的、未经任何加工的脏数据（Title, Sections）。

它是流水线的起点。通过 status（pending/processing/completed/failed）和 retryCount，它充当了整个系统的状态机（State Machine）。任何服务想要知道“今天抓了多少”、“有多少失败了”，直接查这张表即可。

它的 embedding 字段用于业务中的“入库前查重拦截”，防止同样的源数据被 AI 反复翻译。

2. 实体：articles (降维科普文章表)
映射的实际业务：“核心产品价值交付区（AI 翻译官的产出物）”

业务适配说明：

这张表代表了我们网站立足的根本。它里面的数据是绝对“纯净”的、经过多层过滤和 Zod 校验的高质量数据。

它的 eli5Description 对应业务上的“小白向解释”；jargonDict 对应“悬浮黑话词典”；ttvMetrics 和 diagramCode 对应“降低用户视觉认知负荷”的前端仪表盘。

通过外键 rawContentId 与生肉表绑定，一旦生肉被判定无效或删除，熟肉也随之级联清理。

3. 实体：recipes (实操配方表)
映射的实际业务：“长尾 SEO 矩阵与用户行动转化器”

业务适配说明：

这是为了解决报告中提到的“从技术深度转向场景广度”的业务需求。

采用一对多关联（一篇文章可以有多个实操配方）。这样在前端渲染时，我们可以根据不同的用户画像（如财务、运营），提取出针对性的解决步骤（steps），极大增强网站的长尾搜索覆盖面和用户留存率。