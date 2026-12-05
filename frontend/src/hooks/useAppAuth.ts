import { useState, useEffect, useCallback } from 'react';
import { getStoredSession, clearSession, loginModule, type UserSession } from '@/services/authService';

type LoginForm = HTMLFormElement & {
  email: HTMLInputElement;
  password: HTMLInputElement;
};

export function useAppAuth() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginMessage, setLoginMessage] = useState('');
  const [isBootstrapped, setIsBootstrapped] = useState(false);

  useEffect(() => {
    const stored = getStoredSession();
    if (stored) {
      setCurrentUser(stored);
      setIsLoggedIn(true);
    }
    setIsBootstrapped(true);
  }, []);

  const handleLogin = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginMessage('');

    const form = event.currentTarget as LoginForm;
    try {
      const user = await loginModule(form.email.value, form.password.value);
      setCurrentUser(user);
      setIsLoggedIn(true);
      return user;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao conectar ao servidor';
      setLoginMessage(message);
      return undefined;
    }
  }, []);

  const handleLogout = useCallback(() => {
    setCurrentUser(null);
    setIsLoggedIn(false);
    clearSession();
  }, []);

  return {
    currentUser,
    isLoggedIn,
    isBootstrapped,
    loginMessage,
    handleLogin,
    handleLogout,
  };
}
