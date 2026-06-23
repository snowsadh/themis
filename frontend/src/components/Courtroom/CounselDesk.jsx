import { useState } from "react";
import CaseBrief from "../CaseBrief";
import CourtIcon from "../CourtIcon";
import PersonalNotes from "./PersonalNotes";
import TranscriptFeed from "./TranscriptFeed";

export default function CounselDesk({ side, solo, item, count }) {
  const [page, setPage] = useState("brief");
  return (
    <section className="counsel-desk" aria-labelledby="desk-title">
      <header className="desk-heading">
        <h2 id="desk-title">Counsel’s desk</h2>
        <a href="#hearing-floor">Back to hearing ↑</a>
      </header>
      <div className="desk-spread">
        <PersonalNotes id="hearing-notes" key={side} side={side} open={solo} />
        <div className="desk-file">
          <div
            className="file-switch"
            role="group"
            aria-label="Reference material"
          >
            <button
              aria-pressed={page === "brief"}
              onClick={() => setPage("brief")}
            >
              <CourtIcon name="brief" /> Case file
            </button>
            <button
              aria-pressed={page === "record"}
              onClick={() => setPage("record")}
            >
              <CourtIcon name="record" /> The court record{" "}
              <small>{count}</small>
            </button>
          </div>
          <div
            className="desk-reading"
            role="region"
            aria-label={page === "brief" ? "Case file" : "Court record"}
            tabIndex="0"
            key={page}
          >
            {page === "brief" ? (
              <CaseBrief item={item} />
            ) : (
              <TranscriptFeed latestFirst />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
