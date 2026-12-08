import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANGUAGE_NAMES, languageInstruction } from "../../dist/assistant/assistant.service.js";

describe("Assistant answer language", () => {
  it("names English, Sinhala and Tamil", () => {
    assert.deepEqual(Object.keys(LANGUAGE_NAMES).sort(), ["EN", "SI", "TA"]);
  });

  it("tells the model to answer in the chosen language, whatever the user writes in", () => {
    for (const [lang, name] of Object.entries(LANGUAGE_NAMES) as [keyof typeof LANGUAGE_NAMES, string][]) {
      const line = languageInstruction(lang);
      assert.ok(line.startsWith(`Always write your answer in ${name}`), line);
      assert.match(line, /whatever language the user writes in/);
    }
  });

  it("asks for Sinhala and Tamil in their own script", () => {
    assert.match(languageInstruction("SI"), /Sinhala \(සිංහල\), in its own script/);
    assert.match(languageInstruction("TA"), /Tamil \(தமிழ்\), in its own script/);
    assert.doesNotMatch(languageInstruction("EN"), /own script/);
  });

  it("falls back to English for an unknown value", () => {
    assert.ok(languageInstruction("XX" as never).startsWith("Always write your answer in English"));
  });
});
