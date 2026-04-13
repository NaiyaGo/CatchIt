import { generateObject } from "ai";
import { z } from "zod";
import { openai } from "@ai-sdk/openai";
import { rawContent } from "../../db/schema";
import { InferSelectModel } from "drizzle-orm";
type RawContent = InferSelectModel<typeof rawContent>;

// Zod schemas matching the expected output for the articles and recipes tables

export const TranslationResultSchema = z.object({
  article: z.object({
    simpleTitle: z.string().describe("A catchy, simple title for the product"),
    eli5Description: z.string().describe("Explain Like I'm 5 description of the product using relatable metaphors"),
    jargonDict: z.array(z.object({
      term: z.string(),
      explanation: z.string(),
    })).describe("A dictionary of technical terms and their simple explanations"),
    pitfalls: z.array(z.string()).describe("Potential pitfalls, drawbacks, or things to watch out for based on community feedback"),
    ttvMetrics: z.object({
      estHours: z.number().describe("Estimated hours to reach value (Time to Value)"),
      frictionLevel: z.enum(["Low", "Medium", "High"]).describe("Friction level for a newbie"),
    }).describe("Metrics representing the learning curve"),
    diagramCode: z.string().describe("Mermaid JS syntax code to render an architecture or workflow diagram for the product"),
  }),
  recipes: z.array(z.object({
    title: z.string().describe("Title of the recipe, e.g., 'One-click setup for non-technical users'"),
    targetAudience: z.string().describe("Target audience for this recipe, e.g., 'Marketers', 'Junior Developers'"),
    estimatedMinutes: z.number().describe("Estimated minutes to complete this recipe"),
    steps: z.array(z.object({
      stepNumber: z.number(),
      instruction: z.string(),
    })).describe("Actionable steps to implement the recipe"),
  })).describe("Actionable recipes or use-cases for the product"),
});

export type TranslationResult = z.infer<typeof TranslationResultSchema>;

export async function translateContent(rawContent: RawContent): Promise<TranslationResult> {
  const systemPrompt = `You are an expert technical translator and a productivity guide.
Your goal is to take raw data about a new technical product or tool and translate it into simple, relatable concepts for non-technical users or junior developers.
You must also provide a dictionary of technical jargon, a list of potential pitfalls based on community feedback, learning curve metrics, a Mermaid diagram illustrating how it works, and a few actionable recipes/use-cases.

Guidelines:
- ELI5: Use relatable, everyday metaphors.
- Jargon Dict: Keep definitions brief and simple.
- Pitfalls: Be honest and critical, considering potential negative community sentiment.
- Diagram: Output valid Mermaid JS syntax ONLY.
- Recipes: Provide practical, step-by-step guides.`;

  const rawDataJson = JSON.stringify({
    title: rawContent.title,
    sections: rawContent.sections,
    socialContext: rawContent.socialContext,
  }, null, 2);

  const { object } = await generateObject({
    model: openai('gpt-4o'), // Or the appropriate model according to LiteLLM configuration if set up
    schema: TranslationResultSchema,
    system: systemPrompt,
    prompt: `Translate the following product information into a structured format:\n\n${rawDataJson}`,
  });

  return object;
}
