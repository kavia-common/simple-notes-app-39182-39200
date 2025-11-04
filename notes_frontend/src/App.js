import React, { useEffect, useMemo, useState } from 'react';
import './App.css';

/**
 * Ocean Professional themed Notes App (localStorage-first).
 * - Create, view, edit, delete notes
 * - Persist to localStorage
 * - Responsive and keyboard accessible
 * - If REACT_APP_API_BASE is defined and non-empty, will attempt to use it for CRUD (non-blocking fallback to localStorage).
 */

// Helpers
const STORAGE_KEY = 'notes_app_items_v1';

// PUBLIC_INTERFACE
function App() {
  /** UI theme (light only by default for this design; hook reserved for future) */
  const [theme] = useState('light');

  /** Notes state */
  const [notes, setNotes] = useState([]);
  /** Composer inputs */
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  /** Editing state */
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  /** Search/filter */
  const [query, setQuery] = useState('');
  /** Inline message/toasts */
  const [message, setMessage] = useState(null);

  const apiBase = (process.env.REACT_APP_API_BASE || '').trim();

  // Load from localStorage on first render
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setNotes(parsed);
        }
      }
    } catch (e) {
      // ignore parse errors
    }
  }, []);

  // Save to localStorage when notes change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch (e) {
      // storage might be disabled; ignore gracefully
    }
  }, [notes]);

  // Optionally load from API if available (does not block localStorage use)
  useEffect(() => {
    let aborted = false;
    async function loadFromApi() {
      if (!apiBase) return;
      try {
        const res = await fetch(`${apiBase}/notes`, { headers: { 'Content-Type': 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        if (!aborted && Array.isArray(data)) {
          // Normalize API notes to local format if needed
          const normalized = data.map(n => ({
            id: String(n.id ?? n._id ?? crypto.randomUUID()),
            title: String(n.title ?? ''),
            content: String(n.content ?? ''),
            createdAt: n.createdAt ?? new Date().toISOString(),
            updatedAt: n.updatedAt ?? n.createdAt ?? new Date().toISOString(),
          }));
          setNotes(normalized);
        }
      } catch {
        // Ignore network/API errors and continue using localStorage
      }
    }
    loadFromApi();
    return () => {
      aborted = true;
    };
  }, [apiBase]);

  function showMessage(kind, text, timeout = 1800) {
    setMessage({ kind, text });
    if (timeout) {
      setTimeout(() => setMessage(null), timeout);
    }
  }

  // PUBLIC_INTERFACE
  function addNote() {
    // validation: require at least title or content
    if (!title.trim() && !content.trim()) {
      showMessage('error', 'Please enter a title or content.');
      return;
    }
    const now = new Date().toISOString();
    const newNote = {
      id: crypto.randomUUID(),
      title: title.trim(),
      content: content.trim(),
      createdAt: now,
      updatedAt: now,
    };
    setNotes(prev => [newNote, ...prev]);
    setTitle('');
    setContent('');
    showMessage('success', 'Note added');

    // Attempt API create if available, but do not block UI
    if (apiBase) {
      fetch(`${apiBase}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newNote),
      }).catch(() => {});
    }
  }

  // PUBLIC_INTERFACE
  function beginEdit(note) {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
  }

  // PUBLIC_INTERFACE
  function cancelEdit() {
    setEditingId(null);
    setEditTitle('');
    setEditContent('');
  }

  // PUBLIC_INTERFACE
  function saveEdit(id) {
    if (!editTitle.trim() && !editContent.trim()) {
      showMessage('error', 'Please enter a title or content.');
      return;
    }
    setNotes(prev =>
      prev.map(n =>
        n.id === id
          ? { ...n, title: editTitle.trim(), content: editContent.trim(), updatedAt: new Date().toISOString() }
          : n
      )
    );
    showMessage('success', 'Note updated');
    const updated = notes.find(n => n.id === id);
    const payload = {
      ...(updated || {}),
      id,
      title: editTitle.trim(),
      content: editContent.trim(),
      updatedAt: new Date().toISOString(),
    };
    if (apiBase) {
      fetch(`${apiBase}/notes/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
    cancelEdit();
  }

  // PUBLIC_INTERFACE
  function deleteNote(id) {
    const target = notes.find(n => n.id === id);
    const title = target?.title || '';
    const ok = window.confirm(`Delete this note${title ? `: "${title}"` : ''}?`);
    if (!ok) return;

    setNotes(prev => prev.filter(n => n.id !== id));
    showMessage('info', 'Note deleted');

    if (apiBase) {
      fetch(`${apiBase}/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      }).catch(() => {});
    }
  }

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(n => (n.title || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q));
  }, [notes, query]);

  // UI
  return (
    <div className="App ocean-app">
      <Header />
      <main className="container">
        <Composer
          title={title}
          setTitle={setTitle}
          content={content}
          setContent={setContent}
          onAdd={addNote}
        />
        <Toolbar query={query} setQuery={setQuery} count={filteredNotes.length} />
        <NotesList
          notes={filteredNotes}
          editingId={editingId}
          editTitle={editTitle}
          setEditTitle={setEditTitle}
          editContent={editContent}
          setEditContent={setEditContent}
          onBeginEdit={beginEdit}
          onCancelEdit={cancelEdit}
          onSaveEdit={saveEdit}
          onDelete={deleteNote}
        />
      </main>
      <Toast message={message} />
      <footer className="footer">
        <span>Local storage powered • Ocean Professional</span>
      </footer>
      {/* keep for future theme toggles */}
      <span className="sr-only">Current theme: {theme}</span>
    </div>
  );
}

function Header() {
  return (
    <header className="header" role="banner">
      <div className="header-inner">
        <div className="brand">
          <div className="logo" aria-hidden="true">🗒️</div>
          <div>
            <h1 className="title">Simple Notes</h1>
            <p className="subtitle">Capture thoughts quickly</p>
          </div>
        </div>
      </div>
      <div className="header-gradient" aria-hidden="true" />
    </header>
  );
}

function Composer({ title, setTitle, content, setContent, onAdd }) {
  function handleSubmit(e) {
    e.preventDefault();
    onAdd();
  }
  return (
    <section className="card composer" aria-labelledby="composer-title">
      <div className="card-header">
        <h2 id="composer-title">New note</h2>
      </div>
      <form onSubmit={handleSubmit} className="composer-form">
        <div className="field">
          <label htmlFor="note-title">Title</label>
          <input
            id="note-title"
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="A short title (optional)"
            maxLength={160}
          />
        </div>
        <div className="field">
          <label htmlFor="note-content">Content</label>
          <textarea
            id="note-content"
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Jot something down..."
            rows={4}
          />
        </div>
        <div className="actions">
          <button
            type="submit"
            className="btn primary"
            aria-label="Add note"
          >
            Add Note
          </button>
        </div>
        <p className="help">Title or content is required.</p>
      </form>
    </section>
  );
}

function Toolbar({ query, setQuery, count }) {
  return (
    <div className="toolbar" role="region" aria-label="Notes toolbar">
      <div className="search">
        <label htmlFor="search" className="sr-only">Search notes</label>
        <input
          id="search"
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search notes..."
          aria-describedby="result-count"
        />
      </div>
      <div id="result-count" className="count" aria-live="polite">
        {count} {count === 1 ? 'note' : 'notes'}
      </div>
    </div>
  );
}

function NotesList({
  notes,
  editingId,
  editTitle,
  setEditTitle,
  editContent,
  setEditContent,
  onBeginEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}) {
  if (notes.length === 0) {
    return (
      <section className="card empty">
        <p>No notes yet. Add your first note above.</p>
      </section>
    );
  }

  return (
    <section className="notes-list" aria-labelledby="notes-heading">
      <h2 id="notes-heading" className="sr-only">Notes list</h2>
      {notes.map(n => {
        const isEditing = editingId === n.id;
        return (
          <article key={n.id} className="card note" aria-label={`Note ${n.title || 'untitled'}`}>
            {!isEditing ? (
              <div className="note-view">
                <div className="note-header">
                  <h3 className="note-title">{n.title || 'Untitled'}</h3>
                  <div className="note-actions">
                    <button
                      className="btn ghost"
                      onClick={() => onBeginEdit(n)}
                      aria-label={`Edit ${n.title || 'untitled'} note`}
                    >
                      Edit
                    </button>
                    <button
                      className="btn danger"
                      onClick={() => onDelete(n.id)}
                      aria-label={`Delete ${n.title || 'untitled'} note`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {n.content && <p className="note-content">{n.content}</p>}
                <div className="note-meta">
                  <time dateTime={n.updatedAt}>Updated {formatTime(n.updatedAt)}</time>
                  {n.createdAt !== n.updatedAt && (
                    <span className="meta-sep" aria-hidden="true">•</span>
                  )}
                  {n.createdAt !== n.updatedAt && (
                    <time dateTime={n.createdAt} className="muted">Created {formatTime(n.createdAt)}</time>
                  )}
                </div>
              </div>
            ) : (
              <div className="note-edit">
                <div className="field">
                  <label htmlFor={`et-${n.id}`} className="sr-only">Edit title</label>
                  <input
                    id={`et-${n.id}`}
                    type="text"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    placeholder="Title"
                    maxLength={160}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`ec-${n.id}`} className="sr-only">Edit content</label>
                  <textarea
                    id={`ec-${n.id}`}
                    value={editContent}
                    onChange={e => setEditContent(e.target.value)}
                    rows={4}
                    placeholder="Content"
                  />
                </div>
                <div className="actions">
                  <button className="btn primary" onClick={() => onSaveEdit(n.id)}>Save</button>
                  <button className="btn ghost" onClick={onCancelEdit}>Cancel</button>
                </div>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function Toast({ message }) {
  if (!message) return null;
  return (
    <div
      className={`toast ${message.kind}`}
      role="status"
      aria-live="polite"
    >
      {message.text}
    </div>
  );
}

function formatTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

export default App;
