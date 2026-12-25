import type { AgentEvent } from "@agenthire/shared";
import { z } from "zod";

// Lenient on purpose: profiles typed into the form or parsed from a resume can
// have empty fields, and a partial profile is still worth sending to the model.
const text = z.string().catch("");
const PromptProfileSchema = z.object({
  name: text,
  title: text,
  summary: text,
  skills: z.array(z.object({ name: text, level: text })).catch([]),
  experience: z
    .array(z.object({ title: text, company: text, description: text }))
    .catch([]),
  education: z
    .array(z.object({ degree: text, field: text, institution: text }))
    .catch([]),
});

/** Plain-text profile for a prompt. Contact details are deliberately left out. */
export function formatProfile(input: unknown): string {
  const parsed = PromptProfileSchema.safeParse(input);
  if (!parsed.success) return "";
  const { name, title, summary, skills, experience, education } = parsed.data;

  const lines = [
    name && `Name: ${name}`,
    title && `Title: ${title}`,
    summary && `Summary: ${summary}`,
    skills.length > 0 &&
      `Skills: ${skills.map((s) => (s.level ? `${s.name} (${s.level})` : s.name)).join(", ")}`,
    ...experience.map((e) => `Experience: ${e.title} at ${e.company}. ${e.description}`.trim()),
    ...education.map((e) => `Education: ${e.degree} ${e.field}, ${e.institution}`),
  ];
  return lines.filter(Boolean).join("\n");
}

export function buildProfileAnalystMessage(message: string, profile: unknown): string {
  const formatted = formatProfile(profile);
  return formatted ? `Profile:\n${formatted}\n\nRequest: ${message}` : message;
}

function parseObject(candidate: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(candidate);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Pull a JSON object out of model output: a ```json fence first, then the outermost braces. */
export function extractJSON(output: string): Record<string, unknown> | null {
  const fenced = /```json\s*([\s\S]*?)\s*```/.exec(output)?.[1];
  const fromFence = fenced ? parseObject(fenced) : null;
  if (fromFence) return fromFence;

  const first = output.indexOf("{");
  const last = output.lastIndexOf("}");
  return first !== -1 && last > first ? parseObject(output.slice(first, last + 1)) : null;
}

/**
 * The object entries of a model-supplied list. Models sometimes put `null` or a bare string in
 * a list of records; reading a field off those would throw, so they are dropped.
 */
export function objectItems(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null && !Array.isArray(item),
  );
}

export type StreamPayload =
  | { kind: "event"; event: AgentEvent }
  | { kind: "error"; message: string };

/** Classify one SSE `data:` payload: an agent event, or the pipeline-level `{ error }`. */
export function parseStreamPayload(data: string): StreamPayload | null {
  const value = parseObject(data);
  if (!value) return null;
  if (typeof value["agentName"] === "string") {
    return { kind: "event", event: value as unknown as AgentEvent };
  }
  return typeof value["error"] === "string" ? { kind: "error", message: value["error"] } : null;
}
