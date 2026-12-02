import { describe, expect, it } from 'vitest';
import { feedbackSchema, removeDriverDocs, tokenHash } from './account.js';

describe('feedbackSchema', () => {
  it('accepts valid feedback and trims', () => {
    const r = feedbackSchema.parse({ category: 'bug', message: '  Voice too quiet  ' });
    expect(r.message).toBe('Voice too quiet');
  });
  it('rejects empty, too long or unknown category', () => {
    expect(feedbackSchema.safeParse({ category: 'bug', message: 'hi' }).success).toBe(false);
    expect(feedbackSchema.safeParse({ category: 'bug', message: 'x'.repeat(2001) }).success).toBe(false);
    expect(feedbackSchema.safeParse({ category: 'spam', message: 'hello there' }).success).toBe(false);
  });
});

describe('reply code', () => {
  it('takes a device code of the right shape and stores only its SHA-256', () => {
    const code = 'aB3_-xY9aB3_-xY9aB3_-xY9';
    expect(feedbackSchema.parse({ category: 'idea', message: 'Add arrows', replyToken: code }).replyToken).toBe(code);
    expect(feedbackSchema.safeParse({ category: 'idea', message: 'Add arrows', replyToken: 'short' }).success).toBe(false);
    expect(feedbackSchema.safeParse({ category: 'idea', message: 'Add arrows', replyToken: "x' or 1=1 --xxxxxxxxxxxx" }).success).toBe(false);
    expect(tokenHash(code)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash(code)).not.toContain(code);
  });
});

describe('removeDriverDocs (account deletion)', () => {
  const fake = (app: { id: string } | null, names: string[]) => {
    const removed: string[][] = [];
    const client = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: app }) }) }) }),
      storage: {
        from: () => ({
          list: async (folder: string) => ({ data: folder === `driver/${app?.id}` ? names.map((name) => ({ name })) : [] }),
          remove: async (paths: string[]) => {
            removed.push(paths);
            return { error: null };
          },
        }),
      },
    };
    return { client: client as unknown as Parameters<typeof removeDriverDocs>[0], removed };
  };
  it('removes every file in the application folder', async () => {
    const { client, removed } = fake({ id: 'a1' }, ['x.jpg', 'y.pdf']);
    expect(await removeDriverDocs(client, 'u1')).toBe(2);
    expect(removed).toEqual([['driver/a1/x.jpg', 'driver/a1/y.pdf']]);
  });
  it('does nothing without an application', async () => {
    const { client, removed } = fake(null, []);
    expect(await removeDriverDocs(client, 'u1')).toBe(0);
    expect(removed).toEqual([]);
  });
});
