import { useContext } from 'react';
import { AuthContext } from '@/context/AuthContext';

// { user, loading, login, register, logout }
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
