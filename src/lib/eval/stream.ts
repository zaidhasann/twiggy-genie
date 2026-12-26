export type EvalToolCall = {
  id: string;
  name: string;
  input?: unknown;
  output?: unknown;
};

export type EvalUsage = { inputTokens: number; outputTokens: number; totalTokens: number };

export type ChatObservation = {
  toolCalls: EvalToolCall[];
  usage: EvalUsage;
  latencyMs: number;
};

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : null;
}

function parseUsage(value: unknown): EvalUsage | null {
  const usage = recordOf(value);
  if (
    !usage ||
    typeof usage.inputTokens !== "number" ||
    typeof usage.outputTokens !== "number" ||
    typeof usage.totalTokens !== "number"
  ) {
    return null;
  }
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  };
}

function readDataFrame(frame: string, calls: Map<string, EvalToolCall>, usage: { value: EvalUsage | null }): void {
  const data = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data || data === "[DONE]") {
    return;
  }

  const event = recordOf(JSON.parse(data) as unknown);
  if (!event || typeof event.type !== "string") {
    return;
  }
  if (event.type === "error") {
    throw new Error(typeof event.errorText === "string" ? event.errorText : "Genie stream returned an error.");
  }
  if (event.type === "finish") {
    const metadata = recordOf(event.messageMetadata);
    usage.value = parseUsage(metadata?.usage);
    return;
  }

  const callId = typeof event.toolCallId === "string" ? event.toolCallId : null;
  if (!callId) {
    return;
  }
  const current = calls.get(callId) ?? { id: callId, name: "" };
  if (typeof event.toolName === "string") {
    current.name = event.toolName;
  }
  if (event.type === "tool-input-available") {
    current.input = event.input;
  } else if (event.type === "tool-output-available") {
    current.output = event.output;
  } else if (event.type === "tool-output-error") {
    current.output = { error: event.errorText };
  }
  calls.set(callId, current);
}

export async function consumeGenieStream(
  response: Response,
  startedAt: number,
): Promise<ChatObservation> {
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Genie API returned ${response.status}: ${detail}`);
  }
  if (!response.body) {
    throw new Error("Genie API returned no response stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const calls = new Map<string, EvalToolCall>();
  const usage = { value: null as EvalUsage | null };
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    let boundary = buffer.search(/\r?\n\r?\n/);
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      const separator = /^\r?\n\r?\n/.exec(buffer.slice(boundary))?.[0] ?? "\n\n";
      buffer = buffer.slice(boundary + separator.length);
      readDataFrame(frame, calls, usage);
      boundary = buffer.search(/\r?\n\r?\n/);
    }

    if (done) {
      if (buffer.trim()) {
        readDataFrame(buffer, calls, usage);
      }
      break;
    }
  }

  if (!usage.value) {
    throw new Error("Genie stream did not include token usage metadata.");
  }
  return {
    toolCalls: [...calls.values()],
    usage: usage.value,
    latencyMs: Date.now() - startedAt,
  };
}
