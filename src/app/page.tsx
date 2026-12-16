import Script from "next/script"

export default function Page() {
  return (
    <>
      <header>
        <div>
          <p className="kicker">Job search desk</p>
          <h1>Shortlist</h1>
          <p className="lede">Reads public boards, ranks them against your resume, and drafts a letter. You send it.</p>
        </div>
        <div className="actions">
          <button id="rerank" type="button">
            Re-rank
          </button>
          <button id="refresh" className="solid" type="button">
            Refresh boards
          </button>
        </div>
      </header>
      <p id="status" className="status" />
      <div id="app" />
      <Script src="/app.js" type="module" strategy="afterInteractive" />
    </>
  )
}
