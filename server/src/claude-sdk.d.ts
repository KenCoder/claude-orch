declare module "@anthropic-ai/claude-code" {
  export interface QueryOptions {
    cwd?: string;
    allowedTools?: string[];
    disallowedTools?: string[];
    permissionMode?: "default" | "acceptEdits" | "bypassPermissions" | "plan";
    resume?: string;
    forkSession?: boolean;
    model?: string;
    maxTurns?: number;
    maxBudgetUsd?: number;
    systemPrompt?: string | { type: "preset"; preset: "claude_code"; append?: string };
    additionalDirectories?: string[];
  }

  export interface QueryParams {
    prompt: string;
    options?: QueryOptions;
    abortController?: AbortController;
  }

  export interface SDKSystemMessage {
    type: "system";
    subtype: "init";
    session_id: string;
    cwd: string;
    tools: string[];
    model: string;
  }

  export interface SDKAssistantMessage {
    type: "assistant";
    session_id: string;
    message: {
      content: Array<
        | { type: "text"; text: string }
        | { type: "tool_use"; name: string; input: unknown; id: string }
      >;
    };
  }

  export interface SDKResultMessage {
    type: "result";
    subtype: string;
    session_id: string;
    result: string;
    duration_ms: number;
    num_turns: number;
    total_cost_usd: number;
  }

  export type SDKMessage = SDKSystemMessage | SDKAssistantMessage | SDKResultMessage | { type: string; [key: string]: unknown };

  export function query(params: QueryParams): AsyncIterable<SDKMessage>;
}
