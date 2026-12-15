import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ImportButton from '../components/ImportButton';
import { importSchedule } from '../api files/importApi';


//replace the real API function with a mock
vi.mock('../api files/importApi', () => ({
    importSchedule: vi.fn(),
}));

const mockImportSchedule = vi.mocked(importSchedule);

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
        mockImportSchedule.mockResolvedValue(result(2));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('Imported 2 events')).toBeInTheDocument();
        expect(onImported).toHaveBeenCalledTimes(1);
    });

    it('does not refresh when every event was a duplicate', async () => {
        mockImportSchedule.mockResolvedValue(result(0, 2));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('Imported 0 events, 2 duplicates skipped')).toBeInTheDocument();
        expect(onImported).not.toHaveBeenCalled();
    });

    it('shows the error and does not refresh when the import fails', async () => {
        mockImportSchedule.mockRejectedValue(new Error('File is not a valid calendar'));
        const onImported = vi.fn();

        const { container } = render(<ImportButton onImported={onImported} />);
        pickFile(container);

        expect(await screen.findByText('File is not a valid calendar')).toBeInTheDocument();
        expect(onImported).not.toHaveBeenCalled();
    });

    it('allows a user to select an ics file', async() => {
        const user = userEvent.setup();

        mockImportSchedule.mockResolvedValue(result(2));
        const onImported = vi.fn();

        render(<ImportButton onImported={onImported}/>);

        const file = new File(
            ['BEGIN:VCALENDAR\nEND:VCALENDAR'],
            'schedule.ics',
            { type: 'text/calendar' }
        );

        //find the file input 
        const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

        await user.upload(input, file);

        expect(mockImportSchedule).toHaveBeenCalledWith(file);

        await waitFor(() => {
            expect(screen.getByText('Imported 2 events')).toBeInTheDocument();
        });
    });

    it('displays an error if the import fails', async () => {
        const user = userEvent.setup();

        mockImportSchedule.mockRejectedValue(
            new Error('Invalid calendar file')
        );

        const onImported = vi.fn();

        render(<ImportButton onImported={onImported}/>);

        const file = new File(
            ['invalid contents'],
            'bad.ics',
            { type: 'text/calendar' }
        );

        const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

        await user.upload(input, file);

        await waitFor(() => {
            expect(screen.getByText('Invalid calendar file')).toBeInTheDocument();
        });
    });

    it('displays the number of duplicates skipped', async () => {
        const user = userEvent.setup();

        mockImportSchedule.mockResolvedValue({
            created: 1,
            duplicates: 3,
            event_ids: [1],
            skipped: [],
            failed: [],
            warnings: [],
        });

        const onImported = vi.fn();

        render(<ImportButton onImported={onImported}/>);

        const file = new File(['test'], 'schedule.ics', {
            type: 'text/calendar',
        });

        const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

        await user.upload(input, file);

        await waitFor(() => {
            expect(
                screen.getByText('Imported 1 event, 3 duplicates skipped')
            ).toBeInTheDocument();
        });
    });

    it('calls importSchedule if valid ics file chosen', async () => {
        const user = userEvent.setup();

        mockImportSchedule.mockResolvedValue(result(2));

        const onImported = vi.fn();

        render(<ImportButton onImported={onImported}/>);

        const file = new File(
            ['calendar contents'],
            'schedule.ics',
            {type: 'text/calendar'}
        );

        const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

        await user.upload(input, file);

        expect(mockImportSchedule).toHaveBeenCalled();
        expect(mockImportSchedule).toHaveBeenCalledTimes(1);
        expect(mockImportSchedule).toHaveBeenCalledWith(file);
    });    
});


    //browser doesnt allow user to chose non .ics file. 
    //when you cancel the macOS file select window, the button never calls importSchedule at all

