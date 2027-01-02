import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CartProvider } from './cart';
import { Landing } from './pages/Landing';
import { Birthday } from './pages/Birthday';
import { Create } from './pages/Create';
import { Cart } from './pages/Cart';
import { OrderCreated } from './pages/OrderCreated';
import { OrderStatus } from './pages/OrderStatus';
import { OwnerShell } from './pages/owner/OwnerShell';
import { OwnerHome, OwnerOrderDetail, OwnerOrders } from './pages/owner/OwnerOrders';
import { OwnerMessages, OwnerNotifications } from './pages/owner/OwnerInbox';
import { OwnerSettingsPage, OwnerShop } from './pages/owner/OwnerShop';
import './styles.css';
import { BuyerLayout } from './season/BuyerLayout';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <CartProvider>
        <Routes>
          <Route element={<BuyerLayout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/create/:product" element={<Create />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/order-created/:tracking" element={<OrderCreated />} />
            <Route path="/track/:tracking" element={<OrderStatus />} />
          </Route>
          <Route element={<BuyerLayout always="birthday" />}>
            <Route path="/happy-birthday" element={<Birthday />} />
          </Route>
          <Route path="/owner" element={<OwnerShell />}>
            <Route index element={<OwnerHome />} />
            <Route path="shop" element={<OwnerShop />} />
            <Route path="shop/settings" element={<OwnerSettingsPage />} />
            <Route path="orders" element={<OwnerOrders />} />
            <Route path="orders/:id" element={<OwnerOrderDetail />} />
            <Route path="notifications" element={<OwnerNotifications />} />
            <Route path="messages" element={<OwnerMessages />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CartProvider>
    </BrowserRouter>
  </StrictMode>,
);
