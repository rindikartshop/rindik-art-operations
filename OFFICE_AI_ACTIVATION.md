# Office AI activation — Rindik Art Operations

## Current activation state
- Supabase project is active.
- Eight AI team members and the task queue are present.
- The cron queue worker is scheduled every 5 minutes.
- The runner's cron-secret lookup was corrected to read the same Vault secret used by pg_cron.
- Initial Aruna task is queued: `manual-launch-2026-11-28-aruna-gm`.

## One required owner action
The runner test now reports only one missing runtime secret: `OPENAI_API_KEY`.

1. Open Supabase Dashboard → project **Rindik Art Operations** → Edge Functions → **ai-workforce-runner** → Secrets.
2. Add `OPENAI_API_KEY` with an OpenAI API key. Do not put this key in the website, GitHub, or chat.
3. OpenAI API usage is billed separately from a ChatGPT subscription; ensure API billing/credits are enabled.
4. Leave the cron jobs enabled. The queue worker checks every 5 minutes.

## Verify
Run this SQL in Supabase SQL Editor:
```sql
select task_code, assigned_agent, status, error_message, output_payload
from public.ai_tasks
where task_code = 'manual-launch-2026-11-28-aruna-gm';
```
Expected after a successful run: status `awaiting_approval`, with an executive brief in `output_payload`. All AI outputs remain subject to owner approval; the runner does not send messages or modify business records.
