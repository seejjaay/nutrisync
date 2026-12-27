/** Whether something is waiting that wasn't there at the last look. The first look never counts. */
export const hasNew = (seen: Set<string> | null, keys: string[]) => !!seen && keys.some((k) => !seen.has(k));
