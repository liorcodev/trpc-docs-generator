import type { AnyRouter, AnyProcedure, ProcedureType } from '@trpc/server';
/**
 * Complete information about a single tRPC route/procedure
 */ export type RouteInfo = {
  path: string;
  type: ProcedureType;
  meta?: any;
  inputSchema?: string;
  outputSchema?: string;
  inputExample?: string;
  outputExample?: string;
  inputTypeScript?: string;
  outputTypeScript?: string;
  inputOptionalFields?: { name: string; example: string }[];
  outputOptionalFields?: { name: string; example: string }[];
};

/**
 * Generate a JSON example from a JSON schema string
 * @param schemaJson - JSON schema as string
 * @returns JSON example string or undefined if parsing fails
 */
function generateExampleFromSchema(schemaJson: string): string | undefined {
  try {
    const schema = JSON.parse(schemaJson);
    return generateJSONExample(schema);
  } catch {
    return undefined;
  }
}

/**
 * Generate TypeScript type definition from a JSON schema string
 * @param schemaJson - JSON schema as string
 * @returns TypeScript type definition or undefined if parsing fails
 */
function generateTypeScriptFromSchema(schemaJson: string): string | undefined {
  try {
    const schema = JSON.parse(schemaJson);
    return generateTypeScriptExample(schema);
  } catch {
    return undefined;
  }
}

function extractOptionalFields(
  schemaJson: string
): { name: string; example: string }[] | undefined {
  try {
    const schema = JSON.parse(schemaJson);
    return getOptionalFields(schema);
  } catch {
    return undefined;
  }
}

function getOptionalFields(schema: any, depth: number = 0): { name: string; example: string }[] {
  const optionalFields: { name: string; example: string }[] = [];

  if (!schema || typeof schema !== 'object') return optionalFields;

  // Handle allOf
  if (schema.allOf && Array.isArray(schema.allOf)) {
    const allProps: Record<string, any> = {};
    const allRequired = new Set<string>();

    for (const subSchema of schema.allOf) {
      if (subSchema.type === 'object' && subSchema.properties) {
        Object.assign(allProps, subSchema.properties);
      }
      if (subSchema.required) {
        subSchema.required.forEach((r: string) => allRequired.add(r));
      }
    }

    for (const [key, propSchema] of Object.entries(allProps)) {
      if (!allRequired.has(key)) {
        const example = generateJSONExample(propSchema as any, 0, true);
        optionalFields.push({ name: key, example });
      }
    }
    return optionalFields;
  }

  if (schema.type === 'object' && schema.properties) {
    const required = new Set(schema.required || []);

    for (const [key, propSchema] of Object.entries(schema.properties)) {
      if (!required.has(key)) {
        const example = generateJSONExample(propSchema as any, 0, true);
        optionalFields.push({ name: key, example });
      }
    }
  }

  return optionalFields;
}

/** A sample value for each string format Zod emits */
const FORMAT_EXAMPLES: Record<string, string> = {
  email: 'user@example.com',
  uri: 'https://example.com',
  'date-time': '2024-01-01T00:00:00.000Z',
  date: '2024-01-01',
  duration: 'P1D',
  hostname: 'example.com',
  ipv4: '192.168.1.1',
  ipv6: '2001:db8::1',
  cidrv4: '192.168.1.0/24',
  cidrv6: '2001:db8::/32',
  base64: 'aGVsbG8=',
  base64url: 'aGVsbG8',
  jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
  e164: '+14155552671',
  cuid: 'cjld2cjxh0000qzrmn831i7rn',
  cuid2: 'tz4a98xxat96iws9zmbrgj3a',
  ulid: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  nanoid: 'V1StGXR8_Z5jdHi6B-myT',
  xid: '9m4e2mr0ui3e8a215n4g',
  ksuid: '0ujtsYcgvSTl8PAuAdqWYSMnLOv',
  emoji: '😀'
};

// Versioned validators such as z.uuidv7() share the "uuid" format and differ only by pattern
const UUID_EXAMPLES = ['4', '7', '1', '6'].map(v => `123e4567-e89b-${v}2d3-a456-426614174000`);

function exampleString(schema: any): string {
  if (schema.format === 'uuid') {
    const pattern = schema.pattern ? new RegExp(schema.pattern) : undefined;
    return UUID_EXAMPLES.find(uuid => !pattern || pattern.test(uuid)) ?? UUID_EXAMPLES[0];
  }
  if (FORMAT_EXAMPLES[schema.format]) return FORMAT_EXAMPLES[schema.format];

  const { minLength = 0, maxLength } = schema;
  return 'string'.padEnd(minLength, 'string').slice(0, maxLength);
}

/** The number closest to 0 that satisfies the schema's bounds and `multipleOf` */
function exampleNumber(schema: any): number {
  const { type, minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf } = schema;
  const isInteger = type === 'integer';
  const fits = (n: number) =>
    !(n < minimum || n > maximum || n <= exclusiveMinimum || n >= exclusiveMaximum);

  let value = 0;
  if (value < minimum) value = isInteger ? Math.ceil(minimum) : minimum;
  if (value <= exclusiveMinimum) value = Math.floor(exclusiveMinimum) + 1;
  if (value > maximum) value = isInteger ? Math.floor(maximum) : maximum;
  if (value >= exclusiveMaximum) value = Math.ceil(exclusiveMaximum) - 1;

  // Ranges narrower than 1, e.g. between 0 and 1
  if (!fits(value)) {
    value = ((minimum ?? exclusiveMinimum) + (maximum ?? exclusiveMaximum)) / 2;
  }

  if (multipleOf) {
    const round = (n: number) => Number((n * multipleOf).toPrecision(12));
    const up = round(Math.ceil(value / multipleOf));
    value = fits(up) ? up : round(Math.floor(value / multipleOf));
  }

  return value;
}

function generateJSONExample(
  schema: any,
  depth: number = 0,
  includeOptional: boolean = false
): string {
  if (!schema || typeof schema !== 'object') return '"value"';

  const indent = '  '.repeat(depth);
  const nextIndent = '  '.repeat(depth + 1);

  // Handle const (Zod literals)
  if (schema.const !== undefined) {
    if (typeof schema.const === 'string') {
      return `"${schema.const}"`;
    }
    return JSON.stringify(schema.const);
  }

  if (schema.default !== undefined) {
    return JSON.stringify(schema.default, null, 2).replace(/\n/g, `\n${indent}`);
  }

  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return JSON.stringify(schema.enum[0]);
  }

  // Handle allOf (intersections)
  if (schema.allOf && Array.isArray(schema.allOf)) {
    const objects: any[] = [];

    for (const subSchema of schema.allOf) {
      if (subSchema.type === 'object' && subSchema.properties) {
        objects.push(subSchema);
      }
    }

    if (objects.length > 0) {
      const allProps: Record<string, any> = {};
      const allRequired = new Set<string>();

      for (const obj of objects) {
        if (obj.properties) {
          Object.assign(allProps, obj.properties);
        }
        if (obj.required) {
          obj.required.forEach((r: string) => allRequired.add(r));
        }
      }

      const props: string[] = [];
      for (const [key, propSchema] of Object.entries(allProps)) {
        const isRequired = allRequired.has(key);
        // Only include optional fields if requested
        if (isRequired || includeOptional) {
          const propValue = generateJSONExample(propSchema as any, depth + 1, includeOptional);
          props.push(`${nextIndent}"${key}": ${propValue}`);
        }
      }

      return `{\n${props.join(',\n')}\n${indent}}`;
    }
  }

  // Handle oneOf/anyOf (unions) - use first option
  if (schema.oneOf && Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return generateJSONExample(schema.oneOf[0], depth, includeOptional);
  }

  if (schema.anyOf && Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    return generateJSONExample(schema.anyOf[0], depth, includeOptional);
  }

  // Handle compacted primitive unions - Zod v4.6+ toJSONSchema() optimizes a union of bare
  // types (e.g. `.nullable()`, `z.union([z.string(), z.number()])`) into `type: [...]` instead
  // of `anyOf`. Pick the first non-null type as the representative example, like the anyOf case.
  if (Array.isArray(schema.type) && schema.type.length > 0) {
    const preferredType = schema.type.find((t: string) => t !== 'null') ?? schema.type[0];
    return generateJSONExample({ ...schema, type: preferredType }, depth, includeOptional);
  }

  switch (schema.type) {
    case 'object': {
      // Handle z.record() - uses additionalProperties instead of properties
      if (schema.additionalProperties && !schema.properties) {
        const keyExample = schema.propertyNames?.type === 'string' ? 'key' : 'key';
        const valueExample = generateJSONExample(
          schema.additionalProperties,
          depth + 1,
          includeOptional
        );
        return `{\n${nextIndent}"${keyExample}": ${valueExample}\n${indent}}`;
      }

      if (!schema.properties || Object.keys(schema.properties).length === 0) {
        return '{}';
      }

      const required = new Set(schema.required || []);
      const props: string[] = [];

      for (const [key, propSchema] of Object.entries(schema.properties)) {
        const isRequired = required.has(key);
        // Only include optional fields if requested
        if (isRequired || includeOptional) {
          const propValue = generateJSONExample(propSchema as any, depth + 1, includeOptional);
          props.push(`${nextIndent}"${key}": ${propValue}`);
        }
      }

      return `{\n${props.join(',\n')}\n${indent}}`;
    }

    case 'array': {
      if (schema.items) {
        const itemValue = generateJSONExample(schema.items, depth + 1, includeOptional);
        const length = Math.min(Math.max(schema.minItems ?? 1, 1), schema.maxItems ?? 10, 10);
        return `[${Array(length).fill(itemValue).join(', ')}]`;
      }
      return '[]';
    }

    case 'string':
      return JSON.stringify(exampleString(schema));

    case 'number':
    case 'integer':
      return String(exampleNumber(schema));

    case 'boolean':
      return 'true';

    case 'null':
      return 'null';

    default:
      return '"value"';
  }
}

/**
 * Format a Zod `.describe()` string as an inline `//` comment for TypeScript
 * output, e.g. for use after an object property's type. Returns '' when there
 * is no usable description.
 */
function describeComment(description: unknown): string {
  if (typeof description !== 'string') return '';
  const trimmed = description.trim().replace(/\s+/g, ' ');
  return trimmed ? `  // ${trimmed}` : '';
}

/**
 * Generate TypeScript type definition from a parsed schema object
 * @param schema - Parsed JSON schema object
 * @param depth - Current indentation depth (default: 0)
 * @returns TypeScript type definition string
 */
function generateTypeScriptExample(schema: any, depth: number = 0): string {
  if (!schema || typeof schema !== 'object') return 'any';

  const indent = '  '.repeat(depth);
  const nextIndent = '  '.repeat(depth + 1);
  // Handle const (Zod literals)
  if (schema.const !== undefined) {
    if (typeof schema.const === 'string') {
      return `"${schema.const}"`;
    }
    return JSON.stringify(schema.const);
  }

  // Handle allOf (intersections)
  if (schema.allOf && Array.isArray(schema.allOf)) {
    const objects: any[] = [];
    const nonObjects: any[] = [];

    // Separate object schemas from other schemas (like unions)
    for (const subSchema of schema.allOf) {
      if (subSchema.type === 'object' && subSchema.properties) {
        objects.push(subSchema);
      } else {
        // Could be anyOf, oneOf, or other non-object schemas
        nonObjects.push(subSchema);
      }
    }

    // If we have both objects and non-objects, we need to intersect them
    if (objects.length > 0) {
      // Merge all object properties
      const allProps: Record<string, any> = {};
      const allRequired = new Set<string>();

      for (const obj of objects) {
        if (obj.properties) {
          Object.assign(allProps, obj.properties);
        }
        if (obj.required) {
          obj.required.forEach((r: string) => allRequired.add(r));
        }
      }

      const props: string[] = [];
      for (const [key, propSchema] of Object.entries(allProps)) {
        const isRequired = allRequired.has(key);
        const propType = generateTypeScriptExample(propSchema as any, depth + 1);
        const optionalMark = isRequired ? '' : '?';
        const comment = describeComment((propSchema as any)?.description);
        props.push(`${nextIndent}${key}${optionalMark}: ${propType}${comment}`);
      }

      const objectType = `{\n${props.join('\n')}\n${indent}}`;

      // If there are non-object schemas (like unions), intersect with them
      if (nonObjects.length > 0) {
        const nonObjectTypes = nonObjects.map(s => generateTypeScriptExample(s, depth));
        return `${objectType} & (${nonObjectTypes.join(' & ')})`;
      }

      return objectType;
    } else if (nonObjects.length > 0) {
      // Only non-object schemas in the intersection
      const types = nonObjects.map(s => generateTypeScriptExample(s, depth));
      return types.join(' & ');
    }
  }

  // Handle oneOf (unions)
  if (schema.oneOf && Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    const types = schema.oneOf.map((s: any) => generateTypeScriptExample(s, depth));
    return types.join(' | ');
  }

  // Handle anyOf (unions - used by z.union in Zod)
  if (schema.anyOf && Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    const types = schema.anyOf.map((s: any) => generateTypeScriptExample(s, depth));
    return types.join(' | ');
  }

  // Handle compacted primitive unions - Zod v4.6+ toJSONSchema() optimizes a union of bare
  // types (e.g. `.nullable()`, `z.union([z.string(), z.number()])`) into `type: [...]`.
  if (Array.isArray(schema.type) && schema.type.length > 0) {
    const types = schema.type.map((t: string) =>
      generateTypeScriptExample({ ...schema, type: t }, depth)
    );
    return [...new Set(types)].join(' | ');
  }

  switch (schema.type) {
    case 'object': {
      // Handle z.record() - uses additionalProperties instead of properties
      if (schema.additionalProperties && !schema.properties) {
        const keyType = schema.propertyNames?.type === 'string' ? 'string' : 'string';
        const valueType = generateTypeScriptExample(schema.additionalProperties, depth);
        return `Record<${keyType}, ${valueType}>`;
      }

      if (!schema.properties || Object.keys(schema.properties).length === 0) {
        return '{}';
      }

      const required = new Set(schema.required || []);
      const props: string[] = [];

      for (const [key, propSchema] of Object.entries(schema.properties)) {
        const isRequired = required.has(key);
        const propType = generateTypeScriptExample(propSchema as any, depth + 1);
        const optionalMark = isRequired ? '' : '?';
        const comment = describeComment((propSchema as any)?.description);
        props.push(`${nextIndent}${key}${optionalMark}: ${propType}${comment}`);
      }

      return `{\n${props.join('\n')}\n${indent}}`;
    }

    case 'array': {
      if (schema.items) {
        const itemType = generateTypeScriptExample(schema.items, depth);
        // If item is an object, keep it compact
        if (itemType.includes('\n')) {
          // Multi-line object in array
          return `Array<${itemType}>`;
        }
        return `${itemType}[]`;
      }
      return 'any[]';
    }

    case 'string': {
      if (schema.enum && schema.enum.length > 0) {
        return schema.enum.map((v: string) => `"${v}"`).join(' | ');
      }
      return 'string';
    }

    case 'number':
    case 'integer':
      return 'number';

    case 'boolean':
      return 'boolean';

    case 'null':
      return 'null';

    default:
      return 'any';
  }
}

/**
 * Determine whether a Zod schema node represents a date type.
 * Works with both Zod v3 (_def.typeName) and Zod v4 (def.type).
 */
function isZodDateSchema(zodSchema: unknown): boolean {
  if (!zodSchema || typeof zodSchema !== 'object') return false;
  const s = zodSchema as Record<string, any>;
  // Zod v3
  if (s._def?.typeName === 'ZodDate') return true;
  // Zod v4 – exposes a top-level .def object and also ._zod.def
  if (s.def?.type === 'date') return true;
  if (s._zod?.def?.type === 'date') return true;
  return false;
}

/**
 * Convert a Zod schema to JSON schema string using Zod v4+ toJSONSchema method.
 * - Dates (z.date() / z.coerce.date()) are mapped to { type: "string", format: "date-time" }
 *   because tRPC transports them as ISO 8601 strings.
 * - Other unrepresentable types (transforms, functions) are silently mapped to {} instead of
 *   crashing, by passing unrepresentable: 'any'.
 * @param schema - Zod schema object
 * @param io - Which side of the schema to describe: what the client sends or what it receives
 * @returns JSON schema as string or undefined if conversion fails
 */
function zodSchemaToString(schema: unknown, io: 'input' | 'output' = 'output'): string | undefined {
  if (!schema) return undefined;
  try {
    // Check if it has the toJSONSchema method (Zod v4+)
    if (schema && typeof schema === 'object' && 'toJSONSchema' in schema) {
      const toJSONSchema = (schema as { toJSONSchema: (options?: unknown) => unknown })
        .toJSONSchema;
      if (typeof toJSONSchema === 'function') {
        const jsonSchema = toJSONSchema.call(schema, {
          io,
          // Don't throw on transforms/functions – fall back to an unconstrained schema instead.
          unrepresentable: 'any',
          override: (ctx: any) => {
            // Map Zod date schemas → { type: "string", format: "date-time" }.
            // This covers z.date() and z.coerce.date(), both of which transport as ISO strings.
            // NOTE: ctx.jsonSchema must be mutated in-place; reassigning the reference has no effect.
            if (isZodDateSchema(ctx.zodSchema)) {
              Object.assign(ctx.jsonSchema, { type: 'string', format: 'date-time' });
            }
          }
        });
        return JSON.stringify(jsonSchema, null, 2);
      }
    }
  } catch (error) {
    console.error('Error converting schema:', error);
    return undefined;
  }
  return undefined;
}

/**
 * Convert a procedure's input validators into one JSON schema string. tRPC merges chained
 * `.input()` calls, so several validators are combined with `allOf`.
 */
function inputSchemasToString(inputs: unknown[]): string | undefined {
  const schemas = inputs
    .map(input => zodSchemaToString(input, 'input'))
    .filter((schema): schema is string => schema !== undefined);
  if (schemas.length <= 1) return schemas[0];

  const parsed = schemas.map(schema => JSON.parse(schema));
  const allOf = parsed.flatMap(({ $schema, ...rest }) => rest.allOf ?? [rest]);
  return JSON.stringify({ $schema: parsed[0].$schema, allOf }, null, 2);
}

/**
 * Traverse a tRPC router and extract all procedure information
 * @param router - tRPC router instance
 * @returns Array of RouteInfo objects for all procedures
 */
function traverseRouter(router: AnyRouter): RouteInfo[] {
  const routes: RouteInfo[] = [];

  // Access the procedures object directly (tRPC flattens all procedures)
  const procedures = router._def.procedures as Record<string, AnyProcedure>;

  if (procedures && typeof procedures === 'object') {
    for (const [path, procedure] of Object.entries(procedures)) {
      const procDef = procedure._def as {
        type?: ProcedureType;
        meta?: any;
        inputs?: unknown[];
        output?: unknown;
        $types?: { input?: unknown; output?: unknown };
      };

      const type: ProcedureType = procDef.type || 'query';

      const inputSchema = procDef.inputs ? inputSchemasToString(procDef.inputs) : undefined;

      const outputSchema = procDef.output ? zodSchemaToString(procDef.output) : undefined;

      // Auto-generate examples from schemas (required fields only for input)
      const inputExample = inputSchema ? generateExampleFromSchema(inputSchema) : undefined;
      const outputExample = outputSchema ? generateExampleFromSchema(outputSchema) : undefined;

      // Auto-generate TypeScript type representations
      const inputTypeScript = inputSchema ? generateTypeScriptFromSchema(inputSchema) : undefined;
      const outputTypeScript = outputSchema
        ? generateTypeScriptFromSchema(outputSchema)
        : undefined;

      // Extract optional fields
      const inputOptionalFields = inputSchema ? extractOptionalFields(inputSchema) : undefined;
      const outputOptionalFields = outputSchema ? extractOptionalFields(outputSchema) : undefined;

      routes.push({
        path,
        type,
        meta: procDef.meta,
        inputSchema,
        outputSchema,
        inputExample,
        outputExample,
        inputTypeScript,
        outputTypeScript,
        inputOptionalFields,
        outputOptionalFields
      });
    }
  }

  return routes;
}

/**
 * Collect route information from a tRPC router
 * @param router - The tRPC router to collect routes from
 * @returns Array of route information
 */
export function collectRoutes(router: AnyRouter): RouteInfo[] {
  return traverseRouter(router);
}

// Internal helpers exported for white-box tests of branch behavior.
export const __internal = {
  extractOptionalFields,
  generateExampleFromSchema,
  generateJSONExample,
  generateTypeScriptExample,
  generateTypeScriptFromSchema,
  getOptionalFields,
  isZodDateSchema,
  zodSchemaToString
};
