import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppProvider } from '@/features/store';
import SavingBar from '@/features/shared/SavingBar';
import './globals.css';

export const metadata: Metadata = {
  title: '우리집 숙제 체크',
  description: '아이는 쉽게 체크하고, 보호자는 한눈에 확인하는 우리집 숙제 관리',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FFC83D',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="font-parent bg-gray-50 text-gray-800">
        <AppProvider>
          <SavingBar />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
