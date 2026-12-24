import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AppLayout } from './components/AppLayout'
import { ToastProvider } from './components/ToastProvider'
import { LoginPage } from './features/auth/LoginPage'
import { RegisterPage } from './features/auth/RegisterPage'
import { StompProvider } from './hooks/StompProvider'
import { AccountPage } from './pages/AccountPage'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AdminLayout } from './pages/AdminLayout'
import { AdminSettlementPage } from './pages/AdminSettlementPage'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { AuctionDetailPage } from './pages/AuctionDetailPage'
import { HomePage } from './pages/HomePage'
import { MyAuctionsPage } from './pages/MyAuctionsPage'
import { NewAuctionPage } from './pages/NewAuctionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { WalletPage } from './pages/WalletPage'

export default function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
        },
      }),
  )

  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <StompProvider>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<HomePage />} />
                  <Route
                    path="auctions/new"
                    element={
                      <ProtectedRoute>
                        <NewAuctionPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="auctions/:id" element={<AuctionDetailPage />} />
                  <Route
                    path="my-auctions"
                    element={
                      <ProtectedRoute>
                        <MyAuctionsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="admin"
                    element={
                      <ProtectedRoute roles={['ADMIN']}>
                        <AdminLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<AdminDashboardPage />} />
                    <Route path="settle" element={<AdminSettlementPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                  </Route>
                  <Route path="login" element={<LoginPage />} />
                  <Route path="register" element={<RegisterPage />} />
                  <Route
                    path="account"
                    element={
                      <ProtectedRoute>
                        <AccountPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="wallet"
                    element={
                      <ProtectedRoute>
                        <WalletPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </StompProvider>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  )
}
