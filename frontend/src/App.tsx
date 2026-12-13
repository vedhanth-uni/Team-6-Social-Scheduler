import './App.css'
import { Routes, Route, Navigate } from 'react-router';
import { useState } from 'react';
import LoginPage from './LoginPage';
import DashboardPage from './DashboardPage';
import FeedPage from './FeedPage';
import FriendRespondPage from './FriendRespondPage';
import ResetPasswordPage from './ResetPasswordPage';

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean>(false);

  //will be used as a callback function in LoginPage.tsx
  const toggleDashboard = (bool: boolean) => {
    setLoggedIn(bool);
  }

  return (
    <Routes>
      <Route path='/' element={<LoginPage conditionalDash={toggleDashboard}/>}/>
      <Route path='/Dash' element={
        loggedIn ? (
          <DashboardPage/>
        ):(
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
