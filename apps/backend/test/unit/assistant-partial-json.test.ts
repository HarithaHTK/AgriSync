import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePartialJson } from "../../dist/assistant/partial-json.js";

describe("Assistant partial JSON (streamed briefs)", () => {
  it("parses complete JSON as is", () => {
    assert.deepEqual(parsePartialJson('{"a":"b","n":[1,2]}'), { a: "b", n: [1, 2] });
  });

  it("returns null before anything usable arrives", () => {
    assert.equal(parsePartialJson(""), null);
    assert.equal(parsePartialJson("   "), null);
    assert.equal(parsePartialJson("not json"), null);
  });

  it("closes an open string value and the objects around it", () => {
    assert.deepEqual(parsePartialJson('{"headline":"Tomatoes are sh'), { headline: "Tomatoes are sh" });
    assert.deepEqual(parsePartialJson('{"a":{"b":"x'), { a: { b: "x" } });
  });

  it("leaves out a half-written key, colon, number or literal", () => {
    assert.deepEqual(parsePartialJson('{"headline":"Done","mar'), { headline: "Done" });
    assert.deepEqual(parsePartialJson('{"headline":"Done","market":'), { headline: "Done" });
    assert.deepEqual(parsePartialJson('{"headline":"Done",'), { headline: "Done" });
    assert.deepEqual(parsePartialJson('{"a":"x","n":1.'), { a: "x" });
    assert.deepEqual(parsePartialJson('{"a":"x","ok":tr'), { a: "x" });
    assert.deepEqual(parsePartialJson("{"), {});
  });

  it("keeps array items written so far, including a half-written one", () => {
    assert.deepEqual(parsePartialJson('{"actions":["Sell tomatoes","Buy car'), { actions: ["Sell tomatoes", "Buy car"] });
    assert.deepEqual(parsePartialJson('{"actions":["Sell tomatoes",'), { actions: ["Sell tomatoes"] });
    assert.deepEqual(parsePartialJson('{"actions":['), { actions: [] });
  });

  it("handles escapes, including one cut in half", () => {
    assert.deepEqual(parsePartialJson('{"a":"say \\"hi\\" now'), { a: 'say "hi" now' });
    assert.deepEqual(parsePartialJson('{"a":"line\\'), { a: "line" });
    assert.deepEqual(parsePartialJson('{"a":"x\\u00'), { a: "x" });
    assert.deepEqual(parsePartialJson('{"a":"brace } and [ inside'), { a: "brace } and [ inside" });
  });
});
