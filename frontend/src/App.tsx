import './App.css'
import { Routes, Route, Navigate } from 'react-router';
import LoginPage from './LoginPage';
import DashboardPage from './DashboardPage';
import {useState} from 'react';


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
    </Routes>
  )
}

export default App;
