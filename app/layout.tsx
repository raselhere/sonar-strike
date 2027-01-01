import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Chakra_Petch, JetBrains_Mono } from 'next/font/google'

import './globals.css'

const chakraPetch = Chakra_Petch({
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-chakra',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Sonar Strike — Retro Naval Battleship',
  description:
    'Sonar Strike is a retro-modern Battleship game. Play solo against a hunt-and-target AI, pass and play on one device, or spin up an instant private 1v1 room with a six-character code.',
  generator: 'v0.app',
  applicationName: 'Sonar Strike',
  keywords: [
    'battleship',
    'sonar strike',
    'naval strategy game',
    'browser game',
    '1v1 online',
    'retro radar',
  ],
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'Sonar Strike — Retro Naval Battleship',
    description:
      'Hunt, target and sink. Play vs AI, pass and play, or open a private 1v1 room with a six-character code.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#07101f' },
    { media: '(prefers-color-scheme: light)', color: '#eef4f9' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

const themeInitScript = `(function(){try{var t=window.localStorage.getItem('sonar-strike:theme');document.documentElement.dataset.theme=t==='arctic'?'arctic':'radar'}catch(e){document.documentElement.dataset.theme='radar'}})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      data-theme="radar"
      suppressHydrationWarning
      className={`${chakraPetch.variable} ${jetbrainsMono.variable} bg-background`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh font-mono antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
