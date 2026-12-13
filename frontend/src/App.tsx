import './App.css'
import { Routes, Route, Navigate } from 'react-router';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './api files/supabaseClient';
import LoginPage from './LoginPage';
import DashboardPage from './DashboardPage';
import FeedPage from './FeedPage';
import FriendRespondPage from './FriendRespondPage';
import ResetPasswordPage from './ResetPasswordPage';

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean>(false);
  const [session, setSession] = useState<Session | null | undefined>(undefined); //undefined = still checking

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  //will be used as a callback function in LoginPage.tsx
  const toggleDashboard = (bool: boolean) => {
    setLoggedIn(bool);
  }

  return (
    <Routes>
      <Route path='/' element={<LoginPage conditionalDash={toggleDashboard}/>}/>
      <Route path='/Dash' element={
        loggedIn || session ? (
          <DashboardPage/>
        ) : session === undefined ? null : (
          <Navigate replace to={"/"} />
        )
        } />
      <Route path='/Feed' element={<FeedPage/>}/>
      <Route path='/friends/respond' element={<FriendRespondPage/>}/>
      <Route path='/reset-password' element={<ResetPasswordPage />} />
    </Routes>
  )
}

export default App
