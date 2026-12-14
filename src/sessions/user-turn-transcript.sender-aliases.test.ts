import { expect, it, onTestFinished } from "vitest";
import type { RequesterOrigin } from "../agents/requester-origin.js";
import { resolveRequesterToolPolicies } from "../agents/requester-tool-policy.js";
import {
  clearRuntimeConfigSnapshot,
  setRuntimeConfigSnapshot,
} from "../config/runtime-snapshot.js";
import {
  listSessionPendingInputs,
  replaceSessionEntry,
} from "../config/sessions/session-accessor.js";
import { rotateAgentEventLifecycleGeneration } from "../infra/agent-events.js";
import { withOpenClawTestState } from "../test-utils/openclaw-test-state.js";
import { readUserTurnRequesterOrigin } from "./user-turn-transcript-admission.js";
import { createUserTurnTranscriptRecorder } from "./user-turn-transcript.js";

const uuid = "123e4567-e89b-12d3-a456-426614174000";
const sessionKey = "agent:main:signal:direct:+15550001111";
const cfg = {
  agents: { ownership: "explicit" as const, entries: { main: {} } },
  plugins: { enabled: false },
  tools: { toolsBySender: { [`id:uuid:${uuid}`]: { deny: ["exec"] } } },
};

// Stages a queued input, cancels it, rotates the process lifecycle (a Gateway restart), then
// retries it from the saved row with a recorder that only knows the input text.
async function replayAfterRestart(requesterOrigin: RequesterOrigin, fingerprint?: string) {
  setRuntimeConfigSnapshot(cfg);
  onTestFinished(() => clearRuntimeConfigSnapshot());
  const target = { agentId: "main", sessionKey, sessionId: "signal-session", config: cfg };
  const sessionEntry = { sessionId: target.sessionId, updatedAt: Date.now() };
  await replaceSessionEntry(target, sessionEntry);
  const runId = "queued-signal-input";
  const create = (origin?: RequesterOrigin) =>
    createUserTurnTranscriptRecorder({
      target: { ...target, sessionEntry },
      ...(fingerprint ? { pendingInputRequestFingerprint: fingerprint } : {}),
      input: {
        text: "run the deploy",
        timestamp: 100,
        idempotencyKey: `${runId}:user`,
        ...(origin ? { requesterOrigin: origin } : {}),
      },
    });
  const queued = create(requesterOrigin);
  expect(await queued.stageApproved?.({ runId, assertCurrent: () => {} })).toBe(true);
  const [saved] = (await listSessionPendingInputs(target)).items;
  queued.finishPendingInput?.("cancelled", "failed");
  await queued.waitForPendingInputSettlement?.();
  rotateAgentEventLifecycleGeneration();

  const resumed = create(fingerprint ? undefined : requesterOrigin);
  onTestFinished(async () => {
    resumed.finishPendingInput?.("cancelled", "failed");
    await resumed.waitForPendingInputSettlement?.();
  });
  expect(
    await resumed.stageApproved?.({ runId, retryCancelled: true, assertCurrent: () => {} }),
  ).toBe(true);
  expect((await listSessionPendingInputs(target)).items).toEqual([{ ...saved, state: "queued" }]);
  return { saved, origin: readUserTurnRequesterOrigin(resumed) };
}

it("keeps a saved sender alias so a queued input replayed after restart keeps a UUID deny", async () => {
  await withOpenClawTestState({ label: "sender-alias-restart" }, async () => {
    const { origin } = await replayAfterRestart(
      {
        sessionKey,
        messageProvider: "signal",
        chatType: "direct",
        senderId: "+15550001111",
        senderAliases: [`uuid:${uuid}`],
      },
      "queued-signal-input-request",
    );

    expect(origin?.senderAliases).toEqual([`uuid:${uuid}`]);
    expect(
      resolveRequesterToolPolicies({ config: cfg, agentId: "main", requesterOrigin: origin })
        .senderPolicy?.deny,
    ).toContain("exec");
  });
});

it("replays a queued input saved before sender aliases existed with the same request hash", async () => {
  await withOpenClawTestState({ label: "sender-alias-legacy-row" }, async () => {
    const legacyOrigin = {
      sessionKey,
      messageProvider: "signal",
      chatType: "direct",
      senderId: "+15550001111",
    } as const;
    const { saved, origin } = await replayAfterRestart(legacyOrigin);

    expect(JSON.stringify(saved?.message)).not.toContain("senderAliases");
    expect(origin).toEqual(legacyOrigin);
  });
});
