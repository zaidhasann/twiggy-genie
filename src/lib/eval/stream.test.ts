import { describe, expect, it } from "vitest";
import { consumeGenieStream } from "./stream";

describe("Genie evaluation stream reader", () => {
  it("counts unique tool calls and reads final token usage across chunk boundaries", async () => {
    const chunks = [
      'data: {"type":"tool-input-available","toolCallId":"call-1","toolName":"search_restaurants","input":{"cuisine":"Indian"}}\n\n',
      'data: {"type":"tool-output-available","toolCallId":"call-1","output":{"structuredContent":{"ok":true,"data":[]}}}\n\n',
      'data: {"type":"finish","messageMetadata":{"usage":{"inputTokens":12,"outputTokens":5,"totalTokens":17}}}\n\ndata: [DONE]\n\n',
    ];
    const encoded = new TextEncoder();
    const response = new Response(new ReadableStream({
      start(controller) {
        const content = chunks.join("");
        controller.enqueue(encoded.encode(content.slice(0, 94)));
        controller.enqueue(encoded.encode(content.slice(94)));
        controller.close();
      },
    }));

    await expect(consumeGenieStream(response, Date.now())).resolves.toMatchObject({
      toolCalls: [{
        id: "call-1",
        name: "search_restaurants",
        input: { cuisine: "Indian" },
      }],
      usage: { inputTokens: 12, outputTokens: 5, totalTokens: 17 },
    });
  });

  it("fails explicitly when the stream has no token usage metadata", async () => {
    const response = new Response('data: {"type":"finish"}\n\n');
    await expect(consumeGenieStream(response, Date.now())).rejects.toThrow(
      "Genie stream did not include token usage metadata.",
    );
  });
});
