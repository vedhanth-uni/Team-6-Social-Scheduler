import { vi } from 'vitest';

// swap the real supabase client for a fake one that logs in whoever the test says (session.ts)
vi.mock('../api files/supabaseClient', async () => {
    const { fakeSupabase } = await import('./session');
    return { supabase: fakeSupabase };
});
