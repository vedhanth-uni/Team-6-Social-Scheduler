import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { AuthApiError } from '@supabase/supabase-js';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthProvider from '../auth/AuthProvider';
import RequireAuth from '../auth/RequireAuth';
import LoginPage from '../LoginPage';

type AuthListener = (event: string, session: Session | null) => void;

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    getUser: vi.fn(),
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
    listener: null as AuthListener | null,
}));

//the real client throws without the VITE_SUPABASE_* env vars, and these tests control the session
vi.mock('../api files/supabaseClient', () => ({
    supabase: {
        auth: {
            getSession: mocks.getSession,
            getUser: mocks.getUser,
            signOut: mocks.signOut,
            signInWithPassword: mocks.signInWithPassword,
            signUp: vi.fn(),
            onAuthStateChange: (cb: AuthListener) => {
                mocks.listener = cb;
                return { data: { subscription: { unsubscribe: vi.fn() } } };
            },
        },
    },
}));

const SESSION = { access_token: 'token', user: { id: 'user-1' } } as unknown as Session;

let savedSession: Session | null;

function ShowPath() {
    const location = useLocation();
    return <p data-testid="path">{location.pathname + location.search}</p>;
}

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <AuthProvider>
                <Routes>
                    <Route path="/" element={<LoginPage />} />
                    <Route path="/Dash" element={<RequireAuth><p>dashboard</p></RequireAuth>} />
                    <Route path="/Feed" element={<RequireAuth><p>feed</p></RequireAuth>} />
                    <Route path="/friends/respond" element={<p>respond page</p>} />
                </Routes>
                <ShowPath />
            </AuthProvider>
        </MemoryRouter>
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.listener = null;
    savedSession = null;
    mocks.getSession.mockImplementation(async () => ({ data: { session: savedSession }, error: null }));
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mocks.signOut.mockImplementation(async () => {
        savedSession = null;
        return { error: null };
    });
});

describe('page guard', () => {
    it('sends a logged out visitor from /Dash to the login page', async () => {
        renderAt('/Dash');

        expect(await screen.findByText('Please login or create account')).toBeInTheDocument();
        expect(screen.queryByText('dashboard')).not.toBeInTheDocument();
    });

    it('sends a logged out visitor from /Feed to the login page', async () => {
        renderAt('/Feed');

        expect(await screen.findByText('Please login or create account')).toBeInTheDocument();
    });

    it('keeps a saved session after a reload, even in a new tab', async () => {
        savedSession = SESSION;

        renderAt('/Dash');

        expect(await screen.findByText('dashboard')).toBeInTheDocument();
    });

    it('logs out when supabase says the saved session was revoked', async () => {
        savedSession = SESSION;
        mocks.getUser.mockResolvedValue({ data: { user: null }, error: new AuthApiError('Session not found', 403, 'session_not_found') });

        renderAt('/Dash');

        expect(await screen.findByText('Please login or create account')).toBeInTheDocument();
        expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });

    it('stays logged in when supabase cannot be reached', async () => {
        savedSession = SESSION;
        mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error('Failed to fetch') });

        renderAt('/Dash');

        expect(await screen.findByText('dashboard')).toBeInTheDocument();
        expect(mocks.signOut).not.toHaveBeenCalled();
    });

    it('goes back to login when the session ends, e.g. logout in another tab', async () => {
        savedSession = SESSION;
        renderAt('/Dash');
        expect(await screen.findByText('dashboard')).toBeInTheDocument();

        act(() => mocks.listener?.('SIGNED_OUT', null));

        expect(await screen.findByText('Please login or create account')).toBeInTheDocument();
    });
});

describe('login redirect', () => {
    it('sends a logged in user from the login page to the dashboard', async () => {
        savedSession = SESSION;

        renderAt('/');

        expect(await screen.findByText('dashboard')).toBeInTheDocument();
    });

    it('returns to the page the user tried to open before logging in', async () => {
        renderAt('/Feed');
        expect(await screen.findByText('Please login or create account')).toBeInTheDocument();

        act(() => mocks.listener?.('SIGNED_IN', SESSION));

        expect(await screen.findByText('feed')).toBeInTheDocument();
    });

    it('follows ?next= back to the friend request email page', async () => {
        savedSession = SESSION;
        const next = encodeURIComponent('/friends/respond?token=7&action=accept');

        renderAt(`/?next=${next}`);

        expect(await screen.findByText('respond page')).toBeInTheDocument();
        expect(screen.getByTestId('path')).toHaveTextContent('/friends/respond?token=7&action=accept');
    });

    it('ignores a ?next= that points at another website', async () => {
        savedSession = SESSION;

        renderAt(`/?next=${encodeURIComponent('//evil.example.com')}`);

        expect(await screen.findByText('dashboard')).toBeInTheDocument();
    });
});

describe('login form', () => {
    function logIn(password: string) {
        fireEvent.change(screen.getByPlaceholderText('Enter your email'), { target: { value: 'misha@example.com' } });
        fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: password } });
        fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    }

    it('shows the error and the forgot password button after a wrong password', async () => {
        mocks.signInWithPassword.mockResolvedValue({
            data: { user: null, session: null },
            error: { message: 'Invalid login credentials' },
        });
        renderAt('/');

        fireEvent.click(await screen.findByRole('button', { name: 'Login' }));
        logIn('wrong');

        expect(await screen.findByText('Username or password is incorrect. Please try again.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeInTheDocument();
    });

    it('logging in through the form returns to the friend request email page', async () => {
        mocks.signInWithPassword.mockImplementation(async () => {
            // supabase reports the new session to listeners before signIn resolves
            act(() => mocks.listener?.('SIGNED_IN', SESSION));
            return { data: { user: { id: 'user-1' }, session: SESSION }, error: null };
        });
        renderAt(`/?next=${encodeURIComponent('/friends/respond?token=7&action=accept')}`);

        fireEvent.click(await screen.findByRole('button', { name: 'Login' }));
        logIn('right');

        expect(await screen.findByText('respond page')).toBeInTheDocument();
        await new Promise((r) => setTimeout(r, 50));
        expect(screen.getByTestId('path')).toHaveTextContent('/friends/respond?token=7&action=accept');
    });
});
