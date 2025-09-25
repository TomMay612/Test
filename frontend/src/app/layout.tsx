import './globals.css'

export const metadata = {
  title: "Encrypted Calendar",
  description: "FHEVM Encrypted On-chain Calendar - Secure & Private Event Management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className="font-inter bg-gradient-to-br from-gray-50 to-blue-50 min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}


