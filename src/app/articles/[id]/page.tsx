import { db } from "../../../db";
import { articles, recipes, rawContent } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { MermaidDiagram } from "@/components/MermaidDiagram";

export default async function ArticleDetail({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const articleId = parseInt(resolvedParams.id, 10);
  if (isNaN(articleId)) return notFound();

  const [article] = await db.select().from(articles).where(eq(articles.id, articleId));
  if (!article) return notFound();

  const articleRecipes = await db.select().from(recipes).where(eq(recipes.articleId, articleId));
  const [raw] = await db.select().from(rawContent).where(eq(rawContent.id, article.rawContentId!));

  return (
    <div className="container mx-auto py-10 max-w-5xl">
      <header className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl mb-2">
          {article.simpleTitle}
        </h1>
        <div className="flex justify-center items-center gap-4 text-sm text-muted-foreground">
          <Badge variant={article.ttvMetrics?.frictionLevel === 'High' ? 'destructive' : article.ttvMetrics?.frictionLevel === 'Medium' ? 'default' : 'secondary'}>
            难度: {article.ttvMetrics?.frictionLevel || '未知'}
          </Badge>
          <span>TTV: {article.ttvMetrics?.estHours || '?'} 小时</span>
          <a href={raw?.url} target="_blank" rel="noreferrer" className="underline hover:text-primary">
            查看原文
          </a>
        </div>
      </header>

      <Tabs defaultValue="newbie" className="w-full mb-10">
        <TabsList className="grid w-full grid-cols-2 max-w-[400px] mx-auto mb-6">
          <TabsTrigger value="newbie">小白向解析</TabsTrigger>
          <TabsTrigger value="geek">极客原视角</TabsTrigger>
        </TabsList>
        <TabsContent value="newbie" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>用人话来说：这是什么？</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg leading-relaxed">{article.eli5Description}</p>
            </CardContent>
          </Card>

          {article.jargonDict && article.jargonDict.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>黑话词典</CardTitle>
                <CardDescription>不再被专业名词忽悠</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2">
                  {article.jargonDict.map((jargon, idx) => (
                    <div key={idx} className="bg-muted p-4 rounded-lg">
                      <dt className="font-bold text-primary mb-1">{jargon.term}</dt>
                      <dd className="text-sm">{jargon.explanation}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}

          {article.diagramCode && (
            <Card>
              <CardHeader>
                <CardTitle>一图看懂工作流</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center">
                <MermaidDiagram chart={article.diagramCode} />
              </CardContent>
            </Card>
          )}

        </TabsContent>
        <TabsContent value="geek" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>原始摘要</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {raw?.sections.map((sec, idx) => (
                  <div key={idx}>
                    <h3 className="font-semibold capitalize text-muted-foreground mb-1">{sec.type}</h3>
                    <p className="text-sm">{sec.content}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-6">
          <h2 className="text-2xl font-bold tracking-tight">实操配方</h2>
          <p className="text-muted-foreground">挑选适合你的场景，立即开始转化价值。</p>
          <Accordion className="w-full">
            {articleRecipes.map((recipe, idx) => (
              <AccordionItem value={`item-${idx}`} key={idx}>
                <AccordionTrigger className="text-left">
                  <div>
                    <div className="font-semibold">{recipe.title}</div>
                    <div className="text-xs text-muted-foreground font-normal mt-1 flex items-center gap-2">
                      <Badge variant="outline">{recipe.targetAudience}</Badge>
                      <span>⏱️ 约 {recipe.estimatedMinutes} 分钟</span>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <ol className="list-decimal ml-6 space-y-2 mt-4">
                    {recipe.steps.map((step, sIdx) => (
                      <li key={sIdx} className="text-sm leading-relaxed">
                        {step.instruction}
                      </li>
                    ))}
                  </ol>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        <div>
           {article.pitfalls && article.pitfalls.length > 0 && (
            <Card className="border-destructive/50 bg-destructive/5">
              <CardHeader>
                <CardTitle className="text-destructive flex items-center gap-2">
                  避坑指南
                </CardTitle>
                <CardDescription>来自社区的真实吐槽与警告</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="list-disc ml-4 space-y-2 text-sm">
                  {article.pitfalls.map((pitfall, idx) => (
                    <li key={idx}>{pitfall}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
