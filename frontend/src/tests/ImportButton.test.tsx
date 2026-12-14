import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ImportButton from '../components/ImportButton';

vi.mock('../api files/importApi', () => ({
    importSchedule: vi.fn(),
}));

import { importSchedule } from '../api files/importApi';

function pickFile(container: HTMLElement) {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['BEGIN:VCALENDAR'], 'schedule.ics', { type: 'text/calendar' });
    fireEvent.change(input, { target: { files: [file] } });
}

const result = (created: number, duplicates = 0) => ({
    created,
    duplicates,
    event_ids: [],
    skipped: [],
    failed: [],
    warnings: [],
});

beforeEach(() => {
    vi.clearAllMocks();
});

describe('ImportButton', () => {
    it('refreshes the calendar after events are imported', async () => {
        vi.mocked(importSchedule).mockResolvedValue(result(2));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('Imported 2 events')).toBeInTheDocument();
        expect(onImported).toHaveBeenCalledTimes(1);
    });

    it('does not refresh when every event was a duplicate', async () => {
        vi.mocked(importSchedule).mockResolvedValue(result(0, 2));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('Imported 0 events, 2 duplicates skipped')).toBeInTheDocument();
        expect(onImported).not.toHaveBeenCalled();
    });

    it('shows the error and does not refresh when the import fails', async () => {
        vi.mocked(importSchedule).mockRejectedValue(new Error('File is not a valid calendar'));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('File is not a valid calendar')).toBeInTheDocument();
        expect(onImported).not.toHaveBeenCalled();
    });
});
