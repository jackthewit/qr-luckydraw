import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { EventProvider } from './context/EventContext.jsx';
import AdminPage from './pages/AdminPage.jsx';
import DrawPage from './pages/DrawPage.jsx';
import JoinPage from './pages/JoinPage.jsx';

export default function App() {
  return (
    <EventProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/admin" replace />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/draw" element={<DrawPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/join/:eventId" element={<JoinPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </BrowserRouter>
    </EventProvider>
  );
}
