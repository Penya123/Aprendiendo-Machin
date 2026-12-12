import { gateway, wrapLanguageModel, type LanguageModel } from "ai";
import { gatewayRequestLimiter, type ModelRequestLimiter } from "./rate-limit";

export const AGENT_MODEL = "openai/gpt-5-mini";

/** Inyectar un modelo solo para pruebas; en producción se usa AI Gateway. */
export interface AgentOptions {
  model?: LanguageModel;
  abortSignal?: AbortSignal;
}

/** Cada doGenerate real (incluidos reintentos) atraviesa la cuota compartida. */
export function rateLimitedModel(
  model: Parameters<typeof wrapLanguageModel>[0]["model"],
  limiter: ModelRequestLimiter = gatewayRequestLimiter,
) {
  return wrapLanguageModel({
    model,
    middleware: {
      wrapGenerate: ({ model, params }) => limiter.run(model.modelId, async () => {
        // La espera en FIFO no consume el timeout de la petición al proveedor.
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(new DOMException(
          "El modelo excedió los 120 segundos por intento.", "TimeoutError",
        )), 120_000);
        try {
          return await model.doGenerate({
            ...params,
            abortSignal: params.abortSignal
              ? AbortSignal.any([params.abortSignal, controller.signal])
              : controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }
      }, params.abortSignal),
    },
  });
}

export function agentSettings(options: AgentOptions) {
  if (!options.model && !process.env.AI_GATEWAY_API_KEY?.trim()) {
    throw new Error("Configura AI_GATEWAY_API_KEY en el servidor para ejecutar los agentes.");
  }
  return {
    // La inyección explícita se reserva para modelos de prueba. La producción siempre se limita.
    model: options.model ?? rateLimitedModel(gateway(AGENT_MODEL)),
    abortSignal: options.abortSignal,
    // AI SDK 7 reintenta fuera de doGenerate y recorta Retry-After largos.
    // El limitador controla todos los reintentos y propaga el último error al workflow.
    maxRetries: 0,
  };
}
