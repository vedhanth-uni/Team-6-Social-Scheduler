import './LoginPage.css';
import {supabase} from './api files/supabaseClient';
import { useState } from "react";
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './auth/useAuth';
import { Link, useNavigate} from 'react-router';

type AuthMode = "login" | "signup";

type LoginPageProps = {
  conditionalDash: (setTo: boolean) => void
}

// only same-site paths, so ?next= can't send someone to another website
function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

//recall the braces around conditionalDash is DESTRUCTURING bc react sends props as a object containing the actual argument
function LoginForm({conditionalDash}: LoginPageProps) {
  const [isSelected, setIsSelected] = useState<Boolean>(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [message, setMessage] = useState<String>("Welcome!");
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const location = useLocation();
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [email, setEmail] = useState("");

  async function handleForgotPassword() {
    if (!email.trim()) {
      setMessage("Please enter your email address first.");
      return;
    }

    const {error} = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      console.error("Password reset failed:", error.message);
      setMessage("Could not send password reset email. Please try again.");
      return;
    }

    setMessage("Password reset email sent! Please check your inbox.");
  }

  //recall that this type for event might be wrong
  async function handleSubmit(e: React.SubmitEvent) {
    //prevent browser from reloading the page
    e.preventDefault();

    //read form data
    const form = e.target;
    const formData = new FormData(form);
    
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    if (mode === "login") {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      setShowForgotPassword(true);
      if (error) {
        conditionalDash(false);

        if (error.message === "Invalid login credentials") {
          setMessage("Username or password is incorrect. Please try again.");
          return;
        }

        console.error('login failed: ', error.message);
        setMessage("Login Failed: " + error.message);
        return;
      }

      // AuthProvider picks up the new session and the redirect below sends them on
      setShowForgotPassword(false);
      conditionalDash(true);
      setMessage("Login Successful!");
      navigate("/Dash");
      console.log('Logged in user:', data.user);

    } else {
      const {data, error} = await supabase.auth.signUp({
        email,
        password
      });

      if(error) {
        console.error('signup failed:', error.message);
        setMessage("Signup Failed:" + error.message);
        conditionalDash(false);
        return;
      } 

      console.log('Signed up user:', data.user);
      setMessage("Sign-up Successful! Please click the link in your email to create your account, and then login normally.");
      conditionalDash(false);
    }
    
  }

  if (loading) return <p role="status">Loading…</p>;
  if (session) {
    // logged in: go where they were headed before login, else the dashboard.
    // RequireAuth passes the page they tried to open as state.from,
    // the friend request email page passes ?next=/friends/respond?...
    const from = location.state?.from;
    const next = safeNext(new URLSearchParams(location.search).get('next'));
    const to = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : next ?? '/Dash';
    return <Navigate to={to} replace />;
  }

  return (
    <div>
      {isSelected ? (
        <section>
          <p className="login-subtitle">{message}</p>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="Enter your email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            <button type="submit" className="signup-button">
              {mode === "login" ? "Log In" : "Create Account"} 
            </button>

            {mode === "login" && showForgotPassword && (
              <button
                type="button"
                className="forgot-password-button"
                onClick={handleForgotPassword}
              >
                Forgot Password?
              </button>
            )}
          </form>
        </section>
      ) : ( 
      <section>
        <p className="login-subtitle">Please login or create account</p>

        <div className="login-buttons">
          <button type="button" className="login-button" onClick={() => {
            setMode("login"); 
            setShowForgotPassword(true);  
            setIsSelected(true);}}>
            Login
          </button>

          <button type="button" className="signup-button" onClick={() => {
            setMode("signup"); 
            setShowForgotPassword(false); 
            setIsSelected(true);
            }}>
            Sign-Up
          </button>
        </div>
      </section>   
      )}
    </div>
  )
}

//above, for the submit button there is a route that needs to be conditional. so when you login, it should call the token auth code 
//and verify that the token works, then 
function LoginPage({conditionalDash}: LoginPageProps) {
  return (
    <main className="login-page">
      <div className = "logo-container">
        <img
          src="/logo_small.svg"
          className="human-logo"
          />
          <div className = "green-logo-wrapper">
            <img
              src="/green_logo.svg"
              className="green-logo"
            />
            <p className='logo-text'>
              social <br/> calendar
            </p>
          </div>
      </div>

      <section className="login-container">
        <LoginForm conditionalDash={conditionalDash}/>      </section>
    </main>
  );
}


//TODO: validate if form data is string, since FormData is a built-in browser api st .get can return null
//TODO: show text to user that confirms button clicked/signup/login

export default LoginPage;
