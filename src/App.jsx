
import { useEffect, useState } from "react";
import "./App.css";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// Words ignored during keyword searching
const STOP_WORDS = new Set([
  "what", "which", "where", "when", "who", "whom", "whose", "how", "why",
  "is", "are", "am", "was", "were", "be", "been", "being", "the", "a", "an",
  "my", "me", "i", "we", "our", "you", "your", "he", "she", "it", "they",
  "them", "their", "do", "does", "did", "can", "could", "would", "should",
  "will", "shall", "may", "might", "must", "have", "has", "had", "of", "to",
  "in", "on", "at", "by", "for", "from", "with", "about", "and", "or", "but",
  "as", "if", "then", "than", "this", "that", "these", "those", "please",
  "tell", "explain", "describe", "give", "show", "write", "make",
  "notes", "note", "detail", "detailed", "short", "brief"
]);

// Extract important keywords from question
function getQuestionKeywords(question) {
  const words = question.toLowerCase().match(/[a-z0-9]+/g) || [];

  return [...new Set(
    words.filter(
      (word) => word.length > 1 && !STOP_WORDS.has(word)
    )
  )];
}

// Split PDF text into smaller passages
function splitIntoPassages(text) {
  return text
    .replace(/\r/g, "\n")
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.length > 25);
}

// Calculate relevance score
function scorePassage(passage, title, keywords) {
  const lowerPassage = passage.toLowerCase();
  const lowerTitle = title.toLowerCase();
  let score = 0;

  keywords.forEach((word) => {
    const escapedWord = word.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    const matches = lowerPassage.match(
      new RegExp(`\\b${escapedWord}\\b`, "g")
    );

    if (matches) {
      score += matches.length * 2;
    }

    if (
      new RegExp(`\\b${escapedWord}\\b`, "g").test(lowerTitle)
    ) {
      score += 3;
    }
  });

  return score;
}

// Remove duplicate passages
function removeDuplicatePassages(passages) {
  const seen = new Set();

  return passages.filter((passage) => {
    const normalized = passage
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();

    if (seen.has(normalized)) return false;

    seen.add(normalized);
    return true;
  });
}

// Identify personal questions
function isPersonalQuestion(question) {
  return /\b(my name|who am i|my university|which university|what university|where do i study|where am i studying|which college|what college|my college|my course|what am i studying|which course|my branch|my department|my location|where am i from)\b/i.test(
    question
  );
}

// Generate study notes from relevant passages
function formatAnswerAsNotes(question, passages, sourceNames) {
  const points = removeDuplicatePassages(passages).slice(0, 6);

  return (
    "📘 STUDY NOTES: " + question.trim() + "\n\n" +

    "1. EXPLANATION\n" +
    points.join("\n\n") + "\n\n" +

    "2. IMPORTANT POINTS\n" +
    points.map((point) => "• " + point).join("\n") + "\n\n" +

    "3. QUICK REVISION\n" +
    points.slice(0, 4).map((point, index) =>
      (index + 1) + ". " + point
    ).join("\n") + "\n\n" +

    "4. SOURCE\n" + sourceNames
  );
}

function App() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);

  // Load saved notes from LocalStorage
  const [notes, setNotes] = useState(() => {
    try {
      const savedNotes = JSON.parse(
        localStorage.getItem("my-notes") || "[]"
      );

      return Array.isArray(savedNotes) ? savedNotes : [];
    } catch {
      return [];
    }
  });

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  // Save notes in LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem("my-notes", JSON.stringify(notes));
    } catch (error) {
      console.error("Unable to save notes:", error);
      alert("Your notes could not be saved. Browser storage may be full.");
    }
  }, [notes]);

  // Upload PDF and extract text
  async function uploadPDF(e) {
    const file = e.target.files?.[0];

    if (!file) return;

    try {
      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        alert("Please select a PDF file.");
        return;
      }

      const buffer = await file.arrayBuffer();

      const pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
      }).promise;

      let extractedText = "";

      for (
        let pageNumber = 1;
        pageNumber <= pdf.numPages;
        pageNumber += 1
      ) {
        const page = await pdf.getPage(pageNumber);
        const textContent = await page.getTextContent();

        const pageText = textContent.items
          .map((item) => {
            if (typeof item.str !== "string") return "";
            return item.str + (item.hasEOL ? "\n" : " ");
          })
          .join("");

        extractedText += pageText + "\n\n";
      }

      if (!extractedText.trim()) {
        alert(
          "No selectable text was found. This PDF may contain scanned images. OCR is not included."
        );
        return;
      }

      const newNote = {
        id: Date.now(),
        title: file.name,
        content: extractedText,
        type: "PDF",
      };

      setNotes((previousNotes) => [
        newNote,
        ...previousNotes,
      ]);

      alert("PDF uploaded successfully!");

    } catch (error) {
      console.error("PDF upload error:", error);
      alert("Unable to read this PDF. Please try another PDF.");
    } finally {
      e.target.value = "";
    }
  }

  // Save new personal note
  function saveNote(e) {
    e.preventDefault();

    if (!title.trim() || !content.trim()) {
      alert("Please enter both title and information.");
      return;
    }

    const newNote = {
      id: Date.now(),
      title: title.trim(),
      content: content.trim(),
      type: "Note",
    };

    setNotes((previousNotes) => [
      newNote,
      ...previousNotes,
    ]);

    setTitle("");
    setContent("");
    setShowModal(false);
  }

  // Delete saved note
  function deleteNote(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this information?"
    );

    if (confirmed) {
      setNotes((previousNotes) =>
        previousNotes.filter((note) => note.id !== id)
      );
    }
  }

  // Generate relevant answer
  function generateAnswer(question) {
    const cleanQuestion = question.trim();
    const lowerQuestion = cleanQuestion.toLowerCase();

    if (!notes.length) {
      return (
        "NO SAVED INFORMATION\n\n" +
        "You have not saved any notes or uploaded PDFs yet.\n\n" +
        "Please use Add New Note or Upload PDF first."
      );
    }

    // Show saved documents
    if (
      /(what|which|show|list|tell).*(saved|uploaded|documents|notes|information)/i.test(
        lowerQuestion
      )
    ) {
      return (
        "📚 YOUR SAVED INFORMATION\n\n" +
        notes.map((note, index) =>
          `${index + 1}. ${note.title} (${note.type || "Note"})`
        ).join("\n") +
        `\n\nTotal saved items: ${notes.length}`
      );
    }

    // Handle personal questions separately
    if (isPersonalQuestion(lowerQuestion)) {
      const personalPatterns =
        /(personal|profile|about me|my information|student information|bio)/i;

      const preferredNotes = notes.filter((note) =>
        personalPatterns.test(note.title || "")
      );

      const searchNotes = preferredNotes.length
        ? preferredNotes
        : notes;

      const sentenceList = searchNotes.flatMap((note) => {
        const text =
          typeof note.content === "string" ? note.content : "";

        return text
          .replace(/\r/g, "\n")
          .split(/[\n.!?]+/)
          .map((sentence) => ({
            title: note.title || "Untitled note",
            sentence: sentence.replace(/\s+/g, " ").trim(),
          }))
          .filter((item) => item.sentence.length > 3);
      });

      let relevant = [];

      if (
        /(university|college|study|studying|course|branch|department)/i.test(
          lowerQuestion
        )
      ) {
        relevant = sentenceList.filter((item) =>
          /(university|college|studying|study|b\.?tech|course|branch|department)/i.test(
            item.sentence
          )
        );
      } else if (/(name|who am i)/i.test(lowerQuestion)) {
        relevant = sentenceList.filter((item) =>
          /(my name is|name\s*[:\-]|i am|i'm)/i.test(item.sentence)
        );
      } else if (/(from|location)/i.test(lowerQuestion)) {
        relevant = sentenceList.filter((item) =>
          /(from|live|location|belong)/i.test(item.sentence)
        );
      }

      if (relevant.length) {
        const uniqueSentences = [
          ...new Set(relevant.map((item) => item.sentence)),
        ].slice(0, 3);

        let answer = uniqueSentences.join(". ");

        if (!/[.!?]$/.test(answer)) {
          answer += ".";
        }

        return (
          answer +
          "\n\nSource: " +
          [...new Set(relevant.map((item) => item.title))].join(", ")
        );
      }

      return (
        "I couldn't find a reliable answer in your saved personal information.\n\n" +
        "Please add the missing information using Add New Note. I won't guess personal facts from an unrelated PDF."
      );
    }

    // Search relevant passages in all saved notes and PDFs
    const keywords = getQuestionKeywords(cleanQuestion);

    if (!keywords.length) {
      return (
        "Please enter a topic or a more specific question.\n\n" +
        "Example: Explain DFA or What is supervised learning?"
      );
    }

    const matchedPassages = [];

    notes.forEach((note) => {
      const noteText =
        typeof note.content === "string" ? note.content : "";

      if (!noteText.trim()) return;

      const passages = splitIntoPassages(noteText);

      passages.forEach((passage) => {
        const score = scorePassage(
          passage,
          note.title || "",
          keywords
        );

        if (score > 0) {
          matchedPassages.push({
            title: note.title || "Untitled note",
            content: passage,
            score,
          });
        }
      });
    });

    matchedPassages.sort((a, b) => b.score - a.score);

    if (
      !matchedPassages.length ||
      matchedPassages[0].score < 2
    ) {
      return (
        "📘 TOPIC NOT FOUND IN YOUR SAVED INFORMATION\n\n" +
        `I could not find sufficiently relevant information for: ${cleanQuestion}\n\n` +
        "Try another keyword or upload a document containing this topic.\n\n" +
        "This version searches saved information. It does not generate verified facts that are missing from your documents."
      );
    }

    // Select only strongly relevant passages
    const bestScore = matchedPassages[0].score;
    const selected = [];
    const seenPassages = new Set();

    for (const result of matchedPassages) {
      if (result.score < Math.max(2, bestScore * 0.45)) {
        continue;
      }

      const normalized = result.content
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

      if (seenPassages.has(normalized)) continue;

      seenPassages.add(normalized);
      selected.push(result);

      if (selected.length >= 6) break;
    }

    const sourceNames = [
      ...new Set(selected.map((item) => item.title)),
    ].join(", ");

    const passages = selected.map((item) => item.content);

    // Short questions get direct answers
    const asksForShortFact =
      /^(who|what|which|where)\b/i.test(cleanQuestion) &&
      !/(explain|describe|detail|notes|compare|difference|how does|working)/i.test(
        lowerQuestion
      );

    if (asksForShortFact) {
      return (
        passages.slice(0, 3).join("\n\n") +
        "\n\nSource: " + sourceNames
      );
    }

    // Detailed academic questions get study-note format
    return formatAnswerAsNotes(
      cleanQuestion,
      passages,
      sourceNames
    );
  }

  // Send chat message
  function sendMessage(e) {
    e.preventDefault();

    const question = input.trim();

    if (!question) return;

    const answer = generateAnswer(question);

    setMessages((previousMessages) => [
      ...previousMessages,
      { role: "user", text: question },
      { role: "assistant", text: answer },
    ]);

    setInput("");
  }

  // Start new chat
  function newChat() {
    setMessages([]);
    setInput("");
  }

  return (
    <div className="app">

      {/* SIDEBAR */}
      <aside className="sidebar">

        <div className="logo">
          <span className="logo-icon">✦</span>
          <span>Knowledge AI</span>
        </div>

        <button
          className="new-chat"
          onClick={newChat}
          type="button"
        >
          + New Chat
        </button>

        <h4>WORKSPACE</h4>

        {/* PDF UPLOAD */}
        <label className="side-link upload-label">
          📄 Upload PDF

          <input
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={uploadPDF}
          />
        </label>

        {/* ADD NOTE */}
        <button
          className="side-link"
          onClick={() => setShowModal(true)}
          type="button"
        >
          📝 Add New Note
        </button>

        <button
          className="side-link"
          type="button"
        >
          ⭐ Favourites
        </button>

        {/* SAVED NOTES */}
        <h4 className="saved-heading">
          SAVED NOTES ({notes.length})
        </h4>

        <div className="saved-notes">

          {notes.map((note) => (
            <div className="saved-note" key={note.id}>

              <div>
                <strong>{note.title}</strong>

                <small>
                  {note.type || "Note"} ·{" "}
                  {(note.content || "").slice(0, 45)}
                </small>
              </div>

              <button
                className="delete-note"
                onClick={() => deleteNote(note.id)}
                title="Delete note"
                type="button"
              >
                ×
              </button>

            </div>
          ))}

          {notes.length === 0 && (
            <small className="empty-notes">
              No saved information yet.
            </small>
          )}

        </div>

        {/* PROFILE */}
        <div className="profile">

          <div className="profile-avatar">U</div>

          <div>
            <strong>My Account</strong>
            <small>Personal Workspace</small>
          </div>

        </div>

      </aside>

      {/* MAIN AREA */}
      <main className="main">

        {/* HEADER */}
        <header className="header">

          <div>
            <strong>Personal Assistant</strong>
            <small>Your personal knowledge space</small>
          </div>

          <div className="online">
            <span></span> Online
          </div>

        </header>

        {/* CHAT AREA */}
        <section className="chat">

          {messages.length === 0 ? (

            <div className="welcome">

              <div className="welcome-logo">✦</div>

              <h1>
                Your knowledge,<br />
                one question away.
              </h1>

              <p>
                Save your notes, upload documents and
                ask questions about your information.
              </p>

              <div className="suggestions">

                <button
                  type="button"
                  onClick={() =>
                    setInput("What information have I saved?")
                  }
                >
                  <strong>💡 Ask anything</strong>
                  <small>Explore your personal knowledge</small>
                </button>

                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                >
                  <strong>📝 Organize notes</strong>
                  <small>Save your personal information</small>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInput("Show my saved documents")
                  }
                >
                  <strong>📁 Find documents</strong>
                  <small>Search your saved documents</small>
                </button>

                <button
                  type="button"
                  onClick={() => setInput("Help me get started")}
                >
                  <strong>🚀 Get started</strong>
                  <small>Learn how to use this assistant</small>
                </button>

              </div>

            </div>

          ) : (

            <div className="messages">

              {messages.map((message, index) => (

                <div
                  className={`message ${message.role}`}
                  key={`${message.role}-${index}`}
                >

                  <div className="message-icon">
                    {message.role === "user" ? "U" : "✦"}
                  </div>

                  <div>
                    <strong>
                      {message.role === "user"
                        ? "You"
                        : "Knowledge AI"}
                    </strong>

                    <p style={{ whiteSpace: "pre-wrap" }}>
                      {message.text}
                    </p>
                  </div>

                </div>

              ))}

            </div>

          )}

        </section>

        {/* CHAT INPUT */}
        <div className="input-area">

          <form
            className="input-box"
            onSubmit={sendMessage}
          >

            <textarea
              placeholder="Ask anything about your saved knowledge..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows="1"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />

            <div className="input-bottom">

              <span>✦ {notes.length} saved items</span>

              <button
                type="submit"
                disabled={!input.trim()}
              >
                ↑
              </button>

            </div>

          </form>

          <p className="footer-text">
            Demo AI · Answers are based on saved information.
          </p>

        </div>

      </main>

      {/* ADD NOTE MODAL */}
      {showModal && (

        <div className="modal-overlay">

          <form
            className="note-modal"
            onSubmit={saveNote}
          >

            <div className="modal-header">

              <h2>Add New Note</h2>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close add note window"
              >
                ×
              </button>

            </div>

            <label>Note Title</label>

            <input
              type="text"
              placeholder="Example: My College Information"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <label>Information</label>

            <textarea
              placeholder="Write your information here..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows="6"
              required
            />

            <button className="save-btn" type="submit">
              Save Information
            </button>

          </form>

        </div>

      )}

    </div>
  );
}

export default App;
