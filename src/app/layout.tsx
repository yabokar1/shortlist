import type { ReactNode } from "react"

export const metadata = {
  title: "Shortlist",
  description: "A job desk that ranks public postings against one resume and drafts a letter you send yourself."
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/app.css" />
      </head>
      <body>{children}</body>
    </html>
  )
}
