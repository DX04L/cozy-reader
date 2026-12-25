'use client';
import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useCozyAccount } from '@/hooks/useCozyAccount';
import { isCozyAccountEnabled } from '@/services/cozyAccount';
import { cozyAdminCategories } from '@/services/cozyAdmin';
import { useThemeStore } from '@/store/themeStore';

type AdminUI = { setAccess(allowed: boolean, message?: string): void };
type SharedAdmin = { mount(root: HTMLElement, options: Record<string, unknown>): AdminUI };
declare global {
  interface Window {
    LFAdmin?: SharedAdmin;
  }
}

export default function AdminPage() {
  const root = useRef<HTMLDivElement>(null);
  const account = useCozyAccount();
  const isDarkMode = useThemeStore((state) => state.isDarkMode);
  const [ready, setReady] = useState(false);
  const enabled = isCozyAccountEnabled();
  const allowed = account?.role === 'admin' || account?.role === 'superuser';
  const viewer = allowed ? `${account.uid}:${account.role}` : '';

  // The shared UI reads its dark palette from html.dark.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    return () => document.documentElement.classList.remove('dark');
  }, [isDarkMode]);

  useEffect(() => {
    const element = root.current;
    if (!ready || !element || !window.LFAdmin || (enabled && account === undefined)) return;
    const ui = window.LFAdmin.mount(element, {
      brand: 'DX',
      title: 'Cozy Reader 後台',
      backHref: '/library',
      themeToggle: false,
      categories: account && viewer ? cozyAdminCategories(account) : [],
    });
    if (viewer) ui.setAccess(true);
    else if (!enabled) ui.setAccess(false, '登入服務尚未設定。');
    else ui.setAccess(false, account ? '沒有權限' : '請先用 Google 登入。');
    // A role change remounts the UI; other account updates must not reset an open panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, enabled, account === undefined, account === null, viewer]);

  return (
    <div className='cozy-admin h-full overflow-y-auto'>
      <link rel='stylesheet' href='/lf-admin/admin.v1.css' precedence='default' />
      {/* Accounts are created by signing in, so the shared "add member" button does not apply. */}
      <style>{'.cozy-admin:has([data-cat="users"].lfa-on) [data-add] { display: none; }'}</style>
      <Script src='/lf-admin/admin.v1.js' onReady={() => setReady(true)} />
      <div ref={root} />
      {enabled && account === null && (
        <p className='p-4 text-center'>
          <a className='link' href='/auth?redirect=%2Fadmin'>
            使用 Google 登入
          </a>
        </p>
      )}
    </div>
  );
}
