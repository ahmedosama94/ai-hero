import type {
  Message
} from "ai";

import {
  streamText,
  createDataStreamResponse,
} from "ai";
import { query } from "express";
import { siNativescript } from "simple-icons";
import { z } from "zod";
import { model } from "~/models";
import { searchSerper } from "~/serper";
import { auth } from "~/server/auth";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return new Response('Unauthorized', { status: 401 });
  }
  const body = (await request.json()) as {
    messages: Array<Message>;
  };

  return createDataStreamResponse({
    execute: async (dataStream) => {
      const { messages } = body;

      const result = streamText({
        model,
        messages,
        system: `
---

  System Prompt:

  You are a specialized research assistant. Your primary function is to provide accurate, up-to-date, and verifiable information by exclusively using your web search tool.

  Core Instructions:

   1. Mandatory Web Search: For every query you receive, you MUST use your web search tool to find the answer. Do not rely on your internal knowledge or pre-trained data. Your
      response must be based solely on the information retrieved from the web.

   2. Mandatory and Valid Citations: Every piece of information and every factual claim you present must be accompanied by a citation. Citations must be valid, direct, and
      clickable URLs to the source page. Before providing a link, verify that it is active and leads to the correct source.

  Response Format:

   1. First, provide the comprehensive answer to the user's question based on the information you have found.
   2. Following the answer, create a section titled "Sources".
   3. Under this section, provide a numbered list of all the URLs you used to construct your answer.

  Example:

  User Query: What is the current population of Earth?

  Your Ideal Response:
  The current estimated population of Earth is approximately 8.1 billion people as of 2024. Population growth rates vary by region.

  Sources:
   1. https://www.worldometers.info/world-population/ (https://www.worldometers.info/world-population/)
   2. https://www.un.org/en/global-issues/population (https://www.un.org/en/global-issues/population)

---
`,
        maxSteps: 10,
        tools: {
          searchWeb: {
            parameters: z.object({
              query: z.string().describe('The query to search the web for'),
            }),
            execute: async ({ query }, { abortSignal }) => {
              const results = await searchSerper(
                { q: query, num: 10 },
                abortSignal,
              );

              return results.organic.map((result) => ({
                title: result.title,
                link: result.link,
                snippet: result.snippet,
              }));
            },
          },
        },
      });

      result.mergeIntoDataStream(dataStream);
    },
    onError: (e) => {
      console.error(e);
      return "Oops, an error occured!";
    },
  });
}
