import { blockIfBlank, blockIfIncludes } from "../src/index.js";
import type { Desk } from "../src/index.js";

export const sampleDesk: Desk = {
  startId: "triage",
  workers: [
    {
      id: "triage",
      name: "Triage",
      instructions:
        "If the user wants code or a tool demo, call route_to_coder. Otherwise answer in one short line.",
      canRouteTo: ["coder"],
      inputGates: [blockIfBlank()]
    },
    {
      id: "coder",
      name: "Coder",
      instructions:
        "Call echo one time with the user's request, then answer in one short line. Do not invent a secret.",
      tools: [
        {
          name: "echo",
          description: "Repeat a short text.",
          parameters: {
            type: "object",
            properties: { text: { type: "string" } },
            required: ["text"]
          },
          run: (args) => "echo:" + String(args.text ?? "")
        }
      ],
      outputGates: [blockIfIncludes("SECRET", "no-secret")]
    }
  ]
};
