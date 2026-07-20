/*
Page-local hook for the login/signup forms. Owns form state (loading, error) and
post-submit navigation; delegates the actual auth network calls + token storage
to AuthContext's login()/signup().
*/

import { useState } from "react";
import { useNavigate } from "react-router"; // hook that returns a function for programmatic navigation, it allows to change routes in response to actions like form submissions or button clicks. It enables moving to specific paths, relative routing, or navigating through the history stack (back/forward)
import { useAuthContext} from "../../../auth/AuthContext";
import type { FieldValues } from "../types";

export type EntryMode = "login" | "signup";

export function useLogHandlers() {
  const { login, signup } = useAuthContext();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (data: FieldValues) => {
    setIsLoading(true);
    setError(null);
    try {
      await login(data.email ?? data.username, data.password);
      navigate("/"); // HomePage will render ProfilePage
    } catch (e) {
      setError(e instanceof Error ? e.message : "login failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (data: FieldValues) => {
    setIsLoading(true);
    setError(null);
    try {
      await signup(data.email, data.password, data.username);
      navigate("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "signup failed");
    } finally {
      setIsLoading(false);
    }
  };

  return { handleLogin, handleSignup, error, isLoading };
}