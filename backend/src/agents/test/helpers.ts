import { MockLanguageModelV4 } from "ai/test";

type MockResult = Awaited<ReturnType<MockLanguageModelV4["doGenerate"]>>;

export function mockModel(content: MockResult["content"]) {
  return new MockLanguageModelV4({
    doGenerate: {
      content,
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 20, text: 20, reasoning: undefined },
      },
      warnings: [],
    },
  });
}

export function jsonModel(value: unknown) {
  return mockModel([{ type: "text", text: JSON.stringify(value) }]);
}

export function modelSequence(...models: MockLanguageModelV4[]) {
  let index = 0;
  return new MockLanguageModelV4({
    doGenerate: async (options) => {
      const model = models[index++];
      if (!model) throw new Error("Se excedieron las llamadas esperadas en la prueba.");
      return model.doGenerate(options);
    },
  });
}

export const lessonInput = {
  topic: "Punteros en C",
  title: "Direcciones y desreferencia",
  objective: "Usar & para obtener una dirección y * para leer o modificar un entero válido.",
};
