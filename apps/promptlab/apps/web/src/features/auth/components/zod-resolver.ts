/**
 * Minimal Zod resolver for React Hook Form.
 *
 * Replicates `@hookform/resolvers/zod` without taking the dep. Maps Zod
 * issues to RHF's `FieldErrors` shape (`{ field: { type, message } }`).
 *
 * Scoped to feature/auth + feature/workspace forms.
 */

import type { Resolver, FieldValues, ResolverResult } from 'react-hook-form';
import type { ZodTypeAny, z } from 'zod';

export function zodResolver<TSchema extends ZodTypeAny>(
  schema: TSchema,
): Resolver<z.infer<TSchema>> {
  return async (values: FieldValues): Promise<ResolverResult<z.infer<TSchema>>> => {
    const result = schema.safeParse(values);
    if (result.success) {
      return { values: result.data, errors: {} };
    }
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      if (!errors[path]) {
        errors[path] = { type: issue.code, message: issue.message };
      }
    }
    return { values: {}, errors: errors as ResolverResult<z.infer<TSchema>>['errors'] };
  };
}
