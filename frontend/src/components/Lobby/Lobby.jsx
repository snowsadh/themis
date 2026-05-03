import Brand from "../Brand";
import { useEffect, useRef, useState } from "react";
import { CASES } from "../../data/cases";
import {
  caseFile,
  caseOverview,
  filterCases,
  readCustomCases,
  readSetupDraft,
  saveSetupDraft,
  writeCustomCase,
} from "../../data/library";
import { api } from "../../utils/api";
import CaseSetup from "../CaseSetup";
import BringCase from "../BringCase";
import GameDialog from "../GameDialog";
import ConnectionSettings from "../ConnectionSettings";
import DocketPick from "./DocketPick";
import "./Lobby.css";

const pageSize = 12;
const drills = CASES.map((item) => ({
  ...item,
  source_label: "Fictional quick drill",
  brief_note: "A fictional warm-up proposition from the original practice set.",
}));
const folderColors = {
  "Constitutional rights": "violet",
  "Criminal procedure": "violet",
  "Courts & judicial review": "violet",
  Education: "green",
  "Work & equality": "green",
  "Speech & media": "amber",
  "Commercial & property": "amber",
  "Your moot": "green",
};

export default function Lobby() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [visible, setVisible] = useState(pageSize);
  const [archive, setArchive] = useState(null);
  const [offline, setOffline] = useState(false);
  const [customCases, setCustomCases] = useState(readCustomCases);
  const [saveError, setSaveError] = useState("");
  const [preview, setPreview] = useState(null);
  const [draft, setDraft] = useState(readSetupDraft);
  const [chosen, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [modal, setModal] = useState(null);
  const [reload, setReload] = useState(0);
  const returnFocus = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    api("/cases?limit=100", undefined, controller.signal)
      .then((result) => {
        setArchive(result.items);
        setOffline(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setArchive(drills);
        setOffline(true);
      });
    return () => controller.abort();
  }, [reload]);

  const cases = [...customCases, ...(archive || [])];
  const selected = chosen || (draft && cases.find((item) => item.id === draft.caseId));
  const categories = [...new Set(cases.map((item) => item.category))].sort();
  const matching = filterCases(cases, query, category);
  const loading = archive === null;

  function openPreview(item, trigger) {
    returnFocus.current = trigger;
    setPreview(item);
  }

  function clearFilters() {
    setQuery("");
    setCategory("");
    setVisible(pageSize);
  }

  function backToLibrary() {
    saveSetupDraft(null);
    setDraft(null);
    setSelected(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  }

  return (
    <>
      <div hidden={!!selected} className="game-home">
        <header className="site-header">
          <div className="site-nav">
            <a className="game-logo" href="/" aria-label="Themis home">
              <Brand subtitle />
            </a>
            <div className="site-actions">
              <button className="help-link" onClick={() => setModal("help")}>How to play</button>
              <button
                className="icon-button"
                aria-label="Open settings"
                onClick={() => setModal("settings")}
              >
                ⚙
              </button>

            </div>
          </div>
        </header>

        <main className="home-main">
          <nav className="folder-tabs" aria-label="Case library">
            <a href="#case-library" aria-current="page">Case library</a>
              <button
                className="filing-tab"
                aria-label="Bring your own case"
                onClick={(event) => {
                  returnFocus.current = event.currentTarget;
                  setModal("import");
                }}
              >
                <span aria-hidden="true">＋</span> Add a case
              </button>
          </nav>
          <section
            className="case-library"
            id="case-library"
            aria-labelledby="case-list-heading"
          >
            <div className="library-heading">
              <div>
                <h1 id="case-list-heading">Choose your next case</h1>
                <p>
                  Open a file to read the story and choose which side to argue.
                </p>
              </div>
              {!loading && (
                <span className="library-count">
                  {matching.length} {matching.length === 1 ? "case" : "cases"}
                </span>
              )}
            </div>
            {!query && !category && cases.length > 0 && (
              <DocketPick cases={cases} onPreview={openPreview} />
            )}
            <div className="library-tools">
              <div className="library-search">
                <span aria-hidden="true" className="search-glyph" />
                <input
                  type="search"
                  aria-label="Search cases"
                  placeholder="Search by case, issue, or law"
                  value={query}
                  maxLength={200}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setVisible(pageSize);
                  }}
                />
                {query && (
                  <button
                    className="icon-button clear-search"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setVisible(pageSize);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <label className="category-filter">
                <span className="sr-only">Filter by category</span>
                <select
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value);
                    setVisible(pageSize);
                  }}
                >
                  <option value="">All subjects</option>
                  {categories.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            {saveError && (
              <p className="library-notice" role="status">
                {saveError}
              </p>
            )}
            {offline && (
              <div className="library-notice" role="status">
                The record room is offline. You can still browse fictional quick
                drills.{" "}
                <button
                  className="text-button"
                  onClick={() => {
                    setArchive(null);
                    setOffline(false);
                    setCategory("");
                    setReload((value) => value + 1);
                  }}
                >
                  Retry library
                </button>
              </div>
            )}
            <div className="case-shelf" aria-busy={loading}>
              {loading && customCases.length === 0
                ? Array.from({ length: 6 }, (_, index) => (
                    <div
                      className="case-skeleton"
                      key={index}
                      aria-hidden="true"
                    />
                  ))
                : matching.slice(0, visible).map((item) => (
                    <button
                      className={
                        "game-case-card folder-" +
                        (folderColors[item.category] || "violet")
                      }
                      key={item.id}
                      onClick={(event) =>
                        openPreview(item, event.currentTarget)
                      }
                    >
                      <div className="case-card-meta">
                        <span className="case-year">{item.year}</span>
                        <span className="case-category">{item.category}</span>
                      </div>
                      <h3>{caseFile(item).headline}</h3>
                      {caseFile(item).headline !== item.title && <p>{item.title}</p>}
                      <div className="case-card-bottom">
                        <span>{item.source_label}</span>
                        <span className="open-file">
                          Preview <span aria-hidden="true">↗</span>
                        </span>
                      </div>
                    </button>
                  ))}
            </div>
            {!loading && matching.length === 0 && (
              <div className="empty-library">
                <h3>No matching files.</h3>
                <p>Try another case name, issue or law.</p>
                <div className="button-row">
                  <button className="quiet-button" onClick={clearFilters}>
                    Clear filters
                  </button>
                  {query && (
                    <a
                      className="quiet-button"
                      href={`https://indiankanoon.org/search/?formInput=${encodeURIComponent(query)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Search Indian Kanoon ↗
                    </a>
                  )}
                </div>
              </div>
            )}
            {matching.length > visible && (
              <div className="library-pagination">
                <span>
                  Showing {visible} of {matching.length} cases
                </span>
                <button
                  className="quiet-button"
                  onClick={() => setVisible((count) => count + pageSize)}
                >
                  Show more cases ↓
                </button>
              </div>
            )}
          </section>
        </main>
      </div>
      {preview && (
        <GameDialog
          title="Case file"
          className="preview-file"
          onClose={() => setPreview(null)}
        >
          <div className="case-detail-top">
            <span className="case-category">{preview.category}</span>
            <h2>{preview.title}</h2>
            <p className="field-help">
              {[preview.source_label, preview.year].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="brief-content preview-brief">
            <section>
              <h3>Story overview</h3>
              <p>{caseOverview(caseFile(preview).brief)}</p>
            </section>
            <section>
              <h3>Question for the bench</h3>
              <p>{preview.issues[0]}</p>
            </section>
            {saveError && <p className="form-note" role="status">{saveError}</p>}
            {customCases.some((item) => item.id === preview.id) && (
              <button className="quiet-button" onClick={() => {
                setEditing(preview);
                setPreview(null);
                setModal("import");
              }}>Edit case file</button>
            )}
            <button
              className="primary-button"
              onClick={() => {
                setSelected(preview);
                setPreview(null);
              }}
            >
              Take this case <span aria-hidden="true">→</span>
            </button>
          </div>
        </GameDialog>
      )}
      {selected && (
        <CaseSetup draft={draft?.caseId === selected.id ? draft : undefined} selectedCase={selected} onClose={backToLibrary} saveError={saveError} />
      )}
      {modal === "import" && (
        <BringCase
          initialCase={editing}
          onClose={() => {
            setPreview(editing);
            setEditing(null);
            setModal(null);
          }}
          onReady={(item) => {
            const next = [item, ...customCases.filter((saved) => saved.id !== item.id)];
            setCustomCases(next);
            setSaveError(
              writeCustomCase(item)
                ? ""
                : "Browser storage is unavailable. This case is available until the page reloads.",
            );
            clearFilters();
            setModal(null);
            if (editing) setPreview(item);
            else setSelected(item);
            setEditing(null);
          }}
        />
      )}
      {modal === "settings" && (
        <GameDialog title="Settings" onClose={() => setModal(null)}>
          <ConnectionSettings expanded />
        </GameDialog>
      )}
      {modal === "help" && (
        <GameDialog title="How to play" onClose={() => setModal(null)}>
          <div className="how-to">
            <h2>How a hearing works</h2>
            <ol>
              <li>
                Preview a case and read its facts, issues, and authorities.
              </li>
              <li>
                Choose a side against AI or share this device with a second
                player. The petitioner opens.
              </li>
              <li>
                Speak or type your submission. Read or listen to the ruling,
                then continue.
              </li>
              <li>
                After three rounds, review your scores and download the court
                record.
              </li>
            </ol>
          </div>
        </GameDialog>
      )}
    </>
  );
}
