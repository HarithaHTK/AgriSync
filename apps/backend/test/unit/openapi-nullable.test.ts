// Nullable enums in the OpenAPI document must allow null, or generated clients fail on it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fixNullableEnums } from "../../dist/common/openapi-nullable.js";

const documentWith = (field: object) => ({
  components: {
    schemas: {
      Status: { type: "string", enum: ["OPEN", "CLOSED"] },
      Person: { type: "object", properties: {} },
      Order: { type: "object", properties: { field } },
    },
  },
});
const fixed = (field: object) => fixNullableEnums(documentWith(field)).components.schemas.Order.properties.field;
const ref = (name: string) => [{ $ref: `#/components/schemas/${name}` }];

test("a nullable enum lists null", () => {
  assert.deepEqual(fixed({ type: "string", enum: ["A"], nullable: true }), { type: "string", enum: ["A", null], nullable: true });
});

test("a nullable reference to an enum gets its values, plus null", () => {
  assert.deepEqual(fixed({ nullable: true, allOf: ref("Status") }), { type: "string", nullable: true, enum: ["OPEN", "CLOSED", null] });
});

test("the named enum itself doesn't change", () => {
  const document = fixNullableEnums(documentWith({ nullable: true, allOf: ref("Status") }));
  assert.deepEqual(document.components.schemas.Status.enum, ["OPEN", "CLOSED"]);
});

test("running it twice changes nothing more", () => {
  const once = fixNullableEnums(documentWith({ type: "string", enum: ["A"], nullable: true }));
  assert.deepEqual(fixNullableEnums(structuredClone(once)), once);
});

test("everything else stays as it is", () => {
  for (const field of [
    { type: "string", enum: ["A"] },
    { allOf: ref("Status") },
    { type: "string", nullable: true },
    { type: "object", nullable: true, allOf: ref("Person") },
  ]) {
    assert.deepEqual(fixed(structuredClone(field)), field);
  }
});
