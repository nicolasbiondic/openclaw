import { OPENCLAW_AGENT_SCHEMA_SQL } from "./openclaw-agent-schema.js";

const sqliteIndex = /CREATE INDEX IF NOT EXISTS idx_agent_transcript_events_payload\b[^;]*;/u.exec(
  OPENCLAW_AGENT_SCHEMA_SQL,
)?.[0];
if (!sqliteIndex) {
  throw new Error("Transcript payload index schema is missing");
}
export const AGENT_TRANSCRIPT_PAYLOAD_INDEX_SQL = sqliteIndex;

export function withoutAgentTranscriptPayloadIndex(schema: string): string {
  return schema.replace(`${AGENT_TRANSCRIPT_PAYLOAD_INDEX_SQL}\n\n`, "");
}

const postgresIndex = /CREATE INDEX "idx_agent_transcript_events_payload" [^;]+;/u;

export function withoutAgentPostgresTranscriptPayloadIndex(schema: string): string {
  return schema.replace(new RegExp(`${postgresIndex.source}\\n\\n`, "u"), "");
}

export function agentTranscriptPayloadIndexPostgresMigration(schema: string): string {
  const index = postgresIndex.exec(schema)?.[0];
  if (!index) {
    throw new Error("Transcript payload index schema is missing");
  }
  return index;
}
