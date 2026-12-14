import { apiFetch } from './api';

export interface ImportIssue {
    uid: string | null;
    title: string | null;
    reason: string;
}

export interface ImportResult {
    created: number;
    duplicates: number;
    event_ids: number[];
    skipped: ImportIssue[];
    failed: ImportIssue[];
    warnings: ImportIssue[];
}

export async function importSchedule(
    file: File,
    visibility: 'public' | 'professional' | 'private' = 'private',
): Promise<ImportResult> {
    const form = new FormData();
    form.append('file', file); // field name must be "file"

    const qs = new URLSearchParams({
        default_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        visibility,
    });
    return apiFetch(`/events/import?${qs}`, { method: 'POST', body: form });
}