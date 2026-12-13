import './App.css'
import { Routes, Route } from 'react-router';
import LoginPage from './LoginPage';
import DashboardPage from './DashboardPage';
import FeedPage from './FeedPage';
import FriendRespondPage from './FriendRespondPage';
import ResetPasswordPage from './ResetPasswordPage';
import RequireAuth from './auth/RequireAuth';

function App() {
  return (
    <Routes>
      <Route path='/' element={<LoginPage/>}/>
      <Route path='/Dash' element={<RequireAuth><DashboardPage/></RequireAuth>}/>
      <Route path='/Feed' element={<RequireAuth><FeedPage/></RequireAuth>}/>
      <Route path='/friends/respond' element={<FriendRespondPage/>}/>
      <Route path='/reset-password' element={<ResetPasswordPage />} />
    </Routes>
  )
}

export default App
