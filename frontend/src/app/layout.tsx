import type { Metadata } from 'next';
import './globals.css';
import { OpsProvider } from '@/context/OpsContext';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'RappiOps Helpdesk | AI Ticket & SLA Automation',
  description:
    'Plataforma de soporte operativo con clasificación IA, webhooks asíncronos y monitoreo SLA.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface font-body-md text-body-md text-on-surface antialiased">
        <OpsProvider>
          <AppShell>{children}</AppShell>
        </OpsProvider>
      </body>
    </html>
  );
}
