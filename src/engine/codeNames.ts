import { z } from 'zod';

export const codeNames = {
  resource: z.enum(['materials', 'population', 'progress', 'goods']),
  state: z.enum(['barbarian', 'empire']),
};

export type CodeNameKind = keyof typeof codeNames;
export type CodeName<K extends CodeNameKind> = z.infer<(typeof codeNames)[K]>;
