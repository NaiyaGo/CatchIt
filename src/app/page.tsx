import Link from "next/link";
import { db } from "../db";
import { articles } from "../db/schema";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { desc } from "drizzle-orm";

export default async function Home() {
  const latestArticles = await db.select().from(articles).orderBy(desc(articles.createdAt)).limit(20);

  return (
    <div className="container mx-auto py-10 max-w-4xl">
      <header className="mb-10 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl mb-4">
          技术科普翻译官
        </h1>
        <p className="text-xl text-muted-foreground">
          将硬核产品解构为小白看得懂的“人话”与实操说明书
        </p>
      </header>

      <main className="grid gap-6 sm:grid-cols-2">
        {latestArticles.length === 0 ? (
          <div className="col-span-2 text-center text-muted-foreground py-10">
            暂无解析数据，请启动爬虫进行抓取。
          </div>
        ) : (
          latestArticles.map((article) => (
            <Link href={`/articles/${article.id}`} key={article.id}>
              <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer flex flex-col">
                <CardHeader>
                  <CardTitle className="text-xl line-clamp-2">{article.simpleTitle}</CardTitle>
                </CardHeader>
                <CardContent className="flex-grow">
                  <p className="text-sm text-muted-foreground line-clamp-3">
                    {article.eli5Description}
                  </p>
                </CardContent>
                <CardFooter className="flex justify-between border-t pt-4">
                  <Badge variant={article.ttvMetrics?.frictionLevel === 'High' ? 'destructive' : article.ttvMetrics?.frictionLevel === 'Medium' ? 'default' : 'secondary'}>
                    上手难度: {article.ttvMetrics?.frictionLevel || '未知'}
                  </Badge>
                  <span className="text-xs text-muted-foreground flex items-center">
                    TTV: {article.ttvMetrics?.estHours || '?'} 小时
                  </span>
                </CardFooter>
              </Card>
            </Link>
          ))
        )}
      </main>
    </div>
  );
}
