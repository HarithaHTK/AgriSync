type Node = Record<string, unknown>;

const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Makes nullable enums in an OpenAPI 3.0 document really nullable, in place. Nest writes `nullable: true` next to them,
 * but OpenAPI 3.0 only allows null when the enum itself lists it. Generated clients, such as the mobile app's, follow the
 * document strictly and would fail on every null.
 *
 * A nullable reference to a named enum gets the values inline, because the named enum can't list null for everyone.
 */
export function fixNullableEnums<T extends object>(document: T): T {
  const schemas = ((document as Node).components as Node | undefined)?.schemas as Record<string, Node> | undefined;

  /** The named enum a schema refers to, as Nest writes it: `allOf` with one `$ref`. */
  const referencedEnum = (schema: Node): Node | undefined => {
    if (!Array.isArray(schema.allOf) || schema.allOf.length !== 1) return undefined;
    const { $ref } = schema.allOf[0] as Node;
    const target = typeof $ref === "string" ? schemas?.[$ref.split("/").pop()!] : undefined;
    return target?.enum ? target : undefined;
  };

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!isNode(value)) return;
    if (value.nullable === true) {
      const named = referencedEnum(value);
      if (named) {
        delete value.allOf;
        value.type = named.type;
        value.enum = named.enum;
      }
      if (Array.isArray(value.enum) && !value.enum.includes(null)) value.enum = [...value.enum, null];
    }
    Object.values(value).forEach(visit);
  };
  visit(document);
  return document;
}
