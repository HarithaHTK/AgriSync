import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chatLimit, effectiveTokenLimit, estimateTokens, titleFrom, wouldExceed } from "../../dist/assistant/assistant-chats.service.js";

describe("AI chat token limit", () => {
  it("caps the configured limit at the model's input window", () => {
    assert.equal(effectiveTokenLimit(200_000, 1_048_576), 200_000);
    assert.equal(effectiveTokenLimit(2_000_000, 1_048_576), 1_048_576);
    // An unset or nonsense cap falls back to the whole window.
    assert.equal(effectiveTokenLimit(0, 1_048_576), 1_048_576);
    assert.equal(effectiveTokenLimit(Number.NaN, 32_000), 32_000);
  });

  it("reports where a chat stands", () => {
    assert.deepEqual(chatLimit(150_000, 200_000), { used: 150_000, limit: 200_000, remaining: 50_000, reached: false });
    assert.deepEqual(chatLimit(200_000, 200_000), { used: 200_000, limit: 200_000, remaining: 0, reached: true });
    assert.equal(chatLimit(250_000, 200_000).remaining, 0);
  });

  it("estimates about four characters per token", () => {
    assert.equal(estimateTokens(""), 0);
    assert.equal(estimateTokens("abcd"), 1);
    assert.equal(estimateTokens("abcde"), 2);
  });

  it("refuses a message that would take the chat past its limit", () => {
    assert.equal(wouldExceed(1_000, "x".repeat(400), 2_000), false);
    assert.equal(wouldExceed(1_900, "x".repeat(400), 2_000), true);
  });

  it("titles a chat from its first message", () => {
    assert.equal(titleFrom("  How do I\n protect carrots?  "), "How do I protect carrots?");
    const long = titleFrom("word ".repeat(40));
    assert.ok(long.length <= 60 && long.endsWith("…"));
  });
});
