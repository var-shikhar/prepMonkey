// Reads and validates content/interview-prompts/*.json, the real interview questions the AI
// interviewer asks from. Used by the seed script (which writes them to interview_prompt) and tests.

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { INTERVIEW_ROLES } from '@/lib/interview-presets';

const ROLE_IDS = INTERVIEW_ROLES.map((r) => r.id) as [string, ...string[]];
/** Older files (frontend.json) predate per-question roles. */
const DEFAULT_ROLES: Record<string, string[]> = { javascript: ['frontend', 'fullstack'], typescript: ['frontend', 'fullstack'], react: ['frontend', 'fullstack'] };

const source = z.object({ title: z.string().min(3), url: z.url() });
const entry = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  subject: z.string().min(1),
  roles: z.array(z.enum(ROLE_IDS)).min(1).optional(),
  q: z.string().min(10),
  topic: z.string().min(1),
  roleLevel: z.number().int().min(1).max(5),
  frequency: z.enum(['very-common', 'common', 'occasional']),
  format: z.string().min(1),
  keyPoints: z.array(z.string().min(5)).default([]),
  followUps: z.array(z.string().min(5)).default([]),
  sources: z.array(source).default([]),
  evidence: z.array(z.object({ url: z.url(), note: z.string().optional() })).default([]),
});

export type InterviewPromptRow = Omit<z.infer<typeof entry>, 'roles'> & { roles: string[] };

export function loadInterviewPrompts(dir = path.join(process.cwd(), 'content', 'interview-prompts')): InterviewPromptRow[] {
  if (!fs.existsSync(dir)) return [];
  const out: InterviewPromptRow[] = [];
  const seen = new Set<string>();
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const parsed = z.array(entry).safeParse(raw);
    if (!parsed.success) throw new Error(`Interview prompt problems in ${file}: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    for (const p of parsed.data) {
      if (seen.has(p.id)) throw new Error(`Interview prompt problems in ${file}: duplicate id ${p.id}`);
      seen.add(p.id);
      const roles = p.roles ?? DEFAULT_ROLES[p.subject];
      if (!roles) throw new Error(`Interview prompt problems in ${file}: ${p.id} has no roles`);
      out.push({ ...p, roles });
    }
  }
  return out;
}
