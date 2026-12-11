import { gateway, type LanguageModel } from "ai";

export const AGENT_MODEL = "openai/gpt-5.4-mini";

/** Inyectar un modelo solo para pruebas; en producción se usa AI Gateway. */
export interface AgentOptions {
  model?: LanguageModel;
  abortSignal?: AbortSignal;
}

export function agentSettings(options: AgentOptions) {
  if (!options.model && !process.env.AI_GATEWAY_API_KEY?.trim()) {
    throw new Error("Configura AI_GATEWAY_API_KEY en el servidor para ejecutar los agentes.");
  }
  const timeout = AbortSignal.timeout(120_000);
  return {
    model: options.model ?? gateway(AGENT_MODEL),
    abortSignal: options.abortSignal
      ? AbortSignal.any([options.abortSignal, timeout])
      : timeout,
    maxRetries: 1,
  };
}
