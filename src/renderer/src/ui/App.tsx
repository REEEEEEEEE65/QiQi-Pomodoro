import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type PointerEvent as ReactPointerEvent, type SetStateAction } from "react";
import "./styles.css";
import type { FloatingTimerState } from "../../../systems/floating-timer/types";

// Die App unterscheidet zwischen Lernzeit und zwei Pausenarten.
type Phase = "focus" | "shortBreak" | "longBreak";

// Die Ansichten werden unabhängig vom Timerzustand verwaltet.
type Screen = "home" | "focus" | "settings";

// Alle Zeitangaben werden intern in Minuten gespeichert.
type Durations = Record<Phase, number>;

// Themengebiete werden lokal gespeichert. Kapitel gehören immer zu genau
// einem Fach; Unterthemen gehören immer zu genau einem Kapitel.
type TopicItem = {
  id: string;
  title: string;
  completed: boolean;
};

type TopicChapter = {
  id: string;
  title: string;
  expanded: boolean;
  isLearningGoal?: boolean;
  topics: TopicItem[];
};

type TopicSubject = {
  id: string;
  title: string;
  expanded: boolean;
  chapters: TopicChapter[];
};

const TOPICS_STORAGE_KEY = "qiqi-pomodoro.topics.v1";
const UI_POSITIONS_STORAGE_KEY = "qiqi-pomodoro.ui-positions.v1";
const UI_AUTO_HIDE_DELAY_MS = 5000;
const FLOATING_TIMER_ENABLED_STORAGE_KEY = "qiqi-pomodoro.floating-timer-enabled.v1";

type UiPosition = { x: number; y: number };
type UiPositions = Record<string, UiPosition>;

// Liest gespeicherte Verschiebungen defensiv ein. Ungültige Werte werden ignoriert.
function readSavedUiPositions(): UiPositions {
  try {
    const raw = window.localStorage.getItem(UI_POSITIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const result: UiPositions = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (
        value &&
        typeof value === "object" &&
        Number.isFinite((value as UiPosition).x) &&
        Number.isFinite((value as UiPosition).y)
      ) {
        result[id] = {
          x: (value as UiPosition).x,
          y: (value as UiPosition).y,
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readSavedTopics(): TopicSubject[] {
  try {
    const raw = window.localStorage.getItem(TOPICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TopicSubject[]) : [];
  } catch {
    // Beschädigte oder nicht lesbare lokale Daten sollen den App-Start
    // nicht verhindern. In diesem Fall beginnt die Themenliste leer.
    return [];
  }
}

const DEFAULT_DURATIONS: Durations = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
};

const PHASE_LABELS: Record<Phase, string> = {
  focus: "Fokuszeit",
  shortBreak: "Kurze Pause",
  longBreak: "Lange Pause",
};

// Nach dem Schließen der Erinnerung wird diese Zeit abgewartet,
// bevor eine Mausbewegung die Erinnerung erneut anzeigen darf.
const REMINDER_COOLDOWN_MS = 3000;

// Wandelt Sekunden in das Format MM:SS um.
function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`;
}

// Begrenzt eine Dauer auf den unterstützten Bereich von 1 bis 240 Minuten.
function normalizeMinutes(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }

  return Math.min(240, Math.max(1, Math.round(value)));
}

// Teilt eine Dauer in Stunden und Minuten auf.
function splitDuration(totalMinutes: number) {
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

// Numerische Eingabe für Stunden und Minuten.
// Leere Felder bleiben während des Tippens erlaubt; erst beim Verlassen
// des Feldes wird ein gültiger Wert übernommen und auf 1–240 Minuten begrenzt.
type TimeInputPickerProps = {
  value: number;
  onChange: (minutes: number) => void;
};

function TimeInputPicker({ value, onChange }: TimeInputPickerProps) {
  const initial = splitDuration(value);
  const [hoursInput, setHoursInput] = useState(String(initial.hours));
  const [minutesInput, setMinutesInput] = useState(String(initial.minutes));

  // Änderungen von außen (z. B. durch die Einstellungen) werden angezeigt.
  useEffect(() => {
    const next = splitDuration(value);
    setHoursInput(String(next.hours));
    setMinutesInput(String(next.minutes));
  }, [value]);

  function commitDuration(nextHoursText = hoursInput, nextMinutesText = minutesInput) {
    const parsedHours = Number.parseInt(nextHoursText || "0", 10);
    const parsedMinutes = Number.parseInt(nextMinutesText || "0", 10);
    const safeHours = Number.isFinite(parsedHours) ? Math.max(0, parsedHours) : 0;
    const safeMinutes = Number.isFinite(parsedMinutes)
      ? Math.max(0, parsedMinutes)
      : 0;

    const total = normalizeMinutes(safeHours * 60 + safeMinutes);
    const normalized = splitDuration(total);

    setHoursInput(String(normalized.hours));
    setMinutesInput(String(normalized.minutes));
    onChange(total);
  }

  return (
    <div className="time-picker">
      <div className="time-picker-heading">
        <span className="field-label">Dauer einstellen</span>
        <span className="time-picker-current">
          {splitDuration(value).hours} Std.{" "}
          {String(splitDuration(value).minutes).padStart(2, "0")} Min.
        </span>
      </div>

      <div className="time-input-group">
        <label className="time-input-column">
          <span>Stunden</span>
          <span className="time-input-control">
            <input
              type="number"
              min="0"
              max="4"
              step="1"
              inputMode="numeric"
              value={hoursInput}
              onChange={(event) => setHoursInput(event.target.value)}
              onBlur={() => commitDuration()}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
              aria-label="Stunden"
            />
            <span>Std.</span>
          </span>
        </label>

        <label className="time-input-column">
          <span>Minuten</span>
          <span className="time-input-control">
            <input
              type="number"
              min="0"
              max="59"
              step="1"
              inputMode="numeric"
              value={minutesInput}
              onChange={(event) => setMinutesInput(event.target.value)}
              onBlur={() => commitDuration()}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
              aria-label="Minuten"
            />
            <span>Min.</span>
          </span>
        </label>
      </div>
    </div>
  );
}


// Eigenständiges Themenmodul: Fächer und Kapitel sind sortierbar,
// Unterthemen können abgehakt, aber bewusst nicht per Drag-and-Drop bewegt werden.
function TopicsPanel({
  subjects,
  setSubjects,
}: {
  subjects: TopicSubject[];
  setSubjects: Dispatch<SetStateAction<TopicSubject[]>>;
}) {
  const [newSubjectName, setNewSubjectName] = useState("");
  const [chapterDrafts, setChapterDrafts] = useState<Record<string, string>>({});
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [draggedSubjectId, setDraggedSubjectId] = useState<string | null>(null);
  const [draggedChapter, setDraggedChapter] = useState<{
    subjectId: string;
    chapterId: string;
  } | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    kind: "subject" | "chapter";
    subjectId?: string;
    targetId: string;
    position: "before" | "after";
  } | null>(null);

  function addSubject() {
    const title = newSubjectName.trim();
    if (!title) return;
    setSubjects((current) => [
      ...current,
      { id: createId(), title, expanded: true, chapters: [] },
    ]);
    setNewSubjectName("");
  }

  // Löscht ein ganzes Fach inklusive aller darin gespeicherten Kapitel und Unterthemen.
  function deleteSubject(subjectId: string) {
    setSubjects((current) => current.filter((subject) => subject.id !== subjectId));
  }

  // Löscht ein Kapitel inklusive seiner Unterthemen und Lernziel-Markierung.
  function deleteChapter(subjectId: string, chapterId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.filter((chapter) => chapter.id !== chapterId),
            }
      )
    );
  }

  // Entfernt nur das ausgewählte Unterthema.
  function deleteTopic(subjectId: string, chapterId: string, topicId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id !== chapterId
                  ? chapter
                  : {
                      ...chapter,
                      topics: chapter.topics.filter((topic) => topic.id !== topicId),
                    }
              ),
            }
      )
    );
  }

  function renameSubject(subjectId: string, title: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id === subjectId ? { ...subject, title } : subject
      )
    );
  }

  function toggleSubject(subjectId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id === subjectId
          ? { ...subject, expanded: !subject.expanded }
          : subject
      )
    );
  }

  function addChapter(subjectId: string) {
    const title = (chapterDrafts[subjectId] || "").trim();
    if (!title) return;
    setSubjects((current) =>
      current.map((subject) =>
        subject.id === subjectId
          ? {
              ...subject,
              expanded: true,
              chapters: [
                ...subject.chapters,
                { id: createId(), title, expanded: true, topics: [] },
              ],
            }
          : subject
      )
    );
    setChapterDrafts((current) => ({ ...current, [subjectId]: "" }));
  }

  function renameChapter(subjectId: string, chapterId: string, title: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id === chapterId ? { ...chapter, title } : chapter
              ),
            }
      )
    );
  }

  function toggleChapter(subjectId: string, chapterId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id === chapterId
                  ? { ...chapter, expanded: !chapter.expanded }
                  : chapter
              ),
            }
      )
    );
  }

  function addTopic(subjectId: string, chapterId: string) {
    const key = `${subjectId}:${chapterId}`;
    const title = (topicDrafts[key] || "").trim();
    if (!title) return;
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id !== chapterId
                  ? chapter
                  : {
                      ...chapter,
                      expanded: true,
                      topics: [
                        ...chapter.topics,
                        { id: createId(), title, completed: false },
                      ],
                    }
              ),
            }
      )
    );
    setTopicDrafts((current) => ({ ...current, [key]: "" }));
  }

  function toggleTopic(subjectId: string, chapterId: string, topicId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id !== chapterId
                  ? chapter
                  : {
                      ...chapter,
                      topics: chapter.topics.map((topic) =>
                        topic.id === topicId
                          ? { ...topic, completed: !topic.completed }
                          : topic
                      ),
                    }
              ),
            }
      )
    );
  }

  function reorderSubjects(targetId: string, position: "before" | "after") {
    if (!draggedSubjectId || draggedSubjectId === targetId) return;
    setSubjects((current) => {
      const from = current.findIndex((item) => item.id === draggedSubjectId);
      const target = current.findIndex((item) => item.id === targetId);
      if (from < 0 || target < 0) return current;

      const next = [...current];
      const [moved] = next.splice(from, 1);
      const targetAfterRemoval = next.findIndex((item) => item.id === targetId);
      const insertionIndex = targetAfterRemoval + (position === "after" ? 1 : 0);
      next.splice(insertionIndex, 0, moved);
      return next;
    });
    setDraggedSubjectId(null);
    setDropIndicator(null);
  }

  function reorderChapters(
    subjectId: string,
    targetId: string,
    position: "before" | "after"
  ) {
    if (!draggedChapter || draggedChapter.subjectId !== subjectId) return;
    if (draggedChapter.chapterId === targetId) return;

    setSubjects((current) =>
      current.map((subject) => {
        if (subject.id !== subjectId) return subject;
        const from = subject.chapters.findIndex(
          (item) => item.id === draggedChapter.chapterId
        );
        const target = subject.chapters.findIndex((item) => item.id === targetId);
        if (from < 0 || target < 0) return subject;

        const chapters = [...subject.chapters];
        const [moved] = chapters.splice(from, 1);
        const targetAfterRemoval = chapters.findIndex((item) => item.id === targetId);
        const insertionIndex = targetAfterRemoval + (position === "after" ? 1 : 0);
        chapters.splice(insertionIndex, 0, moved);
        return { ...subject, chapters };
      })
    );
    setDraggedChapter(null);
    setDropIndicator(null);
  }

  // Bestimmt anhand der Mausposition, ob die Einfügelinie ober- oder
  // unterhalb des jeweiligen Faches/Kapitels angezeigt werden soll.
  function getDropPosition(element: HTMLElement, clientY: number): "before" | "after" {
    const bounds = element.getBoundingClientRect();
    return clientY < bounds.top + bounds.height / 2 ? "before" : "after";
  }


  return (
    <section className="topics-panel glass-panel">
      <div className="topics-panel-heading">
        <div>
          <span className="eyebrow">DEIN LERNSTOFF</span>
          <h2>Meine Themengebiete</h2>
        </div>
        <span className="topics-count">
          {subjects.length} {subjects.length === 1 ? "Fach" : "Fächer"}
        </span>
      </div>

      <div className="topic-add-row">
        <input
          value={newSubjectName}
          onChange={(event) => setNewSubjectName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") addSubject();
          }}
          placeholder="Neues Fach, z. B. Chemie"
          aria-label="Neues Themengebiet"
        />
        <button className="topic-add-button" onClick={addSubject}>
          + Fach
        </button>
      </div>

      {subjects.length === 0 ? (
        <p className="topics-empty">
          Noch keine Themengebiete vorhanden. Lege dein erstes Fach an.
        </p>
      ) : (
        <div className="topics-list">
          {subjects.map((subject) => (
            <article
              className={`topic-subject ${
                dropIndicator?.kind === "subject" &&
                dropIndicator.targetId === subject.id
                  ? `drop-target-${dropIndicator.position}`
                  : ""
              }`}
              key={subject.id}
              onDragOver={(event) => {
                if (!draggedSubjectId) return;
                event.preventDefault();
                setDropIndicator({
                  kind: "subject",
                  targetId: subject.id,
                  position: getDropPosition(event.currentTarget, event.clientY),
                });
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropIndicator(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                reorderSubjects(
                  subject.id,
                  getDropPosition(event.currentTarget, event.clientY)
                );
              }}
            >
              <div className="topic-subject-heading">
                <span
                  className="topic-drag-handle"
                  draggable
                  role="button"
                  tabIndex={0}
                  aria-label="Fach verschieben"
                  title="Zum Verschieben ziehen"
                  onDragStart={(event) => {
                    event.stopPropagation();
                    setDraggedSubjectId(subject.id);
                    setDropIndicator(null);
                  }}
                  onDragEnd={() => {
                    setDraggedSubjectId(null);
                    setDropIndicator(null);
                  }}
                >
                  ⠿
                </span>
                <button
                  className={`topic-collapse-button ${subject.expanded ? "is-expanded" : ""}`}
                  onClick={() => toggleSubject(subject.id)}
                  aria-label={subject.expanded ? "Fach zuklappen" : "Fach aufklappen"}
                />
                <input
                  className="topic-title-input subject-title-input"
                  value={subject.title}
                  onChange={(event) => renameSubject(subject.id, event.target.value)}
                  aria-label="Fachname"
                />
                <button
                  type="button"
                  className="topic-delete-button"
                  onClick={() => deleteSubject(subject.id)}
                  aria-label={`Fach ${subject.title} löschen`}
                  title="Fach samt Kapiteln und Unterthemen löschen"
                >
                  🗑️
                </button>
                <span className="topic-meta">
                  {subject.chapters.length} {subject.chapters.length === 1 ? "Kapitel" : "Kapitel"}
                </span>
              </div>

              {subject.expanded && (
                <div className="topic-chapters">
                  {subject.chapters.map((chapter) => {
                    const completedCount = chapter.topics.filter(
                      (topic) => topic.completed
                    ).length;
                    const chapterDraftKey = `${subject.id}:${chapter.id}`;

                    return (
                      <div
                        className={`topic-chapter ${
                          dropIndicator?.kind === "chapter" &&
                          dropIndicator.subjectId === subject.id &&
                          dropIndicator.targetId === chapter.id
                            ? `drop-target-${dropIndicator.position}`
                            : ""
                        }`}
                        key={chapter.id}
                        onDragOver={(event) => {
                          if (!draggedChapter || draggedChapter.subjectId !== subject.id) return;
                          event.preventDefault();
                          event.stopPropagation();
                          setDropIndicator({
                            kind: "chapter",
                            subjectId: subject.id,
                            targetId: chapter.id,
                            position: getDropPosition(event.currentTarget, event.clientY),
                          });
                        }}
                        onDragLeave={(event) => {
                          event.stopPropagation();
                          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                            setDropIndicator(null);
                          }
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          reorderChapters(
                            subject.id,
                            chapter.id,
                            getDropPosition(event.currentTarget, event.clientY)
                          );
                        }}
                      >
                        <div className="topic-chapter-heading">
                          <span
                            className="topic-drag-handle"
                            draggable
                            role="button"
                            tabIndex={0}
                            aria-label="Kapitel verschieben"
                            title="Zum Verschieben ziehen"
                            onDragStart={(event) => {
                              event.stopPropagation();
                              setDraggedChapter({
                                subjectId: subject.id,
                                chapterId: chapter.id,
                              });
                              setDropIndicator(null);
                            }}
                            onDragEnd={() => {
                              setDraggedChapter(null);
                              setDropIndicator(null);
                            }}
                          >
                            ⠿
                          </span>
                          <button
                            className={`topic-collapse-button ${chapter.expanded ? "is-expanded" : ""}`}
                            onClick={() => toggleChapter(subject.id, chapter.id)}
                            aria-label={chapter.expanded ? "Kapitel zuklappen" : "Kapitel aufklappen"}
                          />
                          <input
                            className="topic-title-input"
                            value={chapter.title}
                            onChange={(event) =>
                              renameChapter(subject.id, chapter.id, event.target.value)
                            }
                            aria-label="Kapitelname"
                          />
                          <button
                            className={`topic-goal-toggle ${chapter.isLearningGoal ? "is-active" : ""}`}
                            onClick={() =>
                              setSubjects((current) =>
                                current.map((entry) =>
                                  entry.id !== subject.id
                                    ? entry
                                    : {
                                        ...entry,
                                        chapters: entry.chapters.map((item) =>
                                          item.id === chapter.id
                                            ? { ...item, isLearningGoal: !item.isLearningGoal }
                                            : item
                                        ),
                                      }
                                )
                              )
                            }
                            aria-label={chapter.isLearningGoal ? "Lernziel entfernen" : "Als Lernziel markieren"}
                            title={chapter.isLearningGoal ? "Lernziel entfernen" : "Als Lernziel markieren"}
                          >
                            <span aria-hidden="true">☆</span>
                          </button>
                          <button
                            type="button"
                            className="topic-delete-button"
                            onClick={() => deleteChapter(subject.id, chapter.id)}
                            aria-label={`Kapitel ${chapter.title} löschen`}
                            title="Kapitel samt Unterthemen löschen"
                          >
                            🗑️
                          </button>
                          <span className="topic-progress" aria-label={`${completedCount} von ${chapter.topics.length} Unterthemen erledigt`}>
                            {completedCount}/{chapter.topics.length}
                          </span>
                        </div>

                        {chapter.expanded && (
                          <div className="topic-items">
                            {chapter.topics.map((topic) => (
                              <div className="topic-item-row" key={topic.id}>
                                <label className="topic-item">
                                  <input
                                    type="checkbox"
                                    checked={topic.completed}
                                    onChange={() =>
                                      toggleTopic(subject.id, chapter.id, topic.id)
                                    }
                                  />
                                  <span className="topic-checkmark" />
                                  <span className={topic.completed ? "topic-item-title completed" : "topic-item-title"}>
                                    {topic.title}
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  className="topic-delete-button topic-delete-subitem"
                                  onClick={() => deleteTopic(subject.id, chapter.id, topic.id)}
                                  aria-label={`Unterthema ${topic.title} löschen`}
                                  title="Unterthema löschen"
                                >
                                  🗑️
                                </button>
                              </div>
                            ))}

                            <div className="topic-add-row topic-add-subitem">
                              <input
                                value={topicDrafts[chapterDraftKey] || ""}
                                onChange={(event) =>
                                  setTopicDrafts((current) => ({
                                    ...current,
                                    [chapterDraftKey]: event.target.value,
                                  }))
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") addTopic(subject.id, chapter.id);
                                }}
                                placeholder="Unterthema hinzufügen"
                                aria-label="Unterthema hinzufügen"
                              />
                              <button
                                className="topic-add-button"
                                onClick={() => addTopic(subject.id, chapter.id)}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="topic-add-row topic-add-chapter">
                    <input
                      value={chapterDrafts[subject.id] || ""}
                      onChange={(event) =>
                        setChapterDrafts((current) => ({
                          ...current,
                          [subject.id]: event.target.value,
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") addChapter(subject.id);
                      }}
                      placeholder="Neues Kapitel hinzufügen"
                      aria-label="Neues Kapitel"
                    />
                    <button
                      className="topic-add-button"
                      onClick={() => addChapter(subject.id)}
                    >
                      + Kapitel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}


// Gefilterte Lernzielansicht für die Fokusansicht.
// Sie verwendet dieselben Fächer, Kapitel und Unterthemen wie der Home-Screen.
function LearningGoalsPanel({
  subjects,
  setSubjects,
}: {
  subjects: TopicSubject[];
  setSubjects: Dispatch<SetStateAction<TopicSubject[]>>;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  const activeGoals = subjects
    .map((subject) => ({
      ...subject,
      chapters: subject.chapters.filter(
        (chapter) =>
          chapter.isLearningGoal &&
          !(
            chapter.topics.length > 0 &&
            chapter.topics.every((topic) => topic.completed)
          )
      ),
    }))
    .filter((subject) => subject.chapters.length > 0);

  const activeChapterCount = activeGoals.reduce(
    (total, subject) => total + subject.chapters.length,
    0
  );

  function toggleGoalTopic(subjectId: string, chapterId: string, topicId: string) {
    setSubjects((current) =>
      current.map((subject) =>
        subject.id !== subjectId
          ? subject
          : {
              ...subject,
              chapters: subject.chapters.map((chapter) =>
                chapter.id !== chapterId
                  ? chapter
                  : {
                      ...chapter,
                      topics: chapter.topics.map((topic) =>
                        topic.id === topicId
                          ? { ...topic, completed: !topic.completed }
                          : topic
                      ),
                    }
              ),
            }
      )
    );
  }

  return (
    <section className={`learning-goals-dock ${isExpanded ? "is-expanded" : "is-minimized"}`}>
      {isExpanded && (
        <div className="learning-goals-content">
          <header className="learning-goals-popup-header">
            <span className="learning-goals-popup-title">Deine Lernziele</span>
            <span className="learning-goals-count">{activeChapterCount} offen</span>
          </header>

          {activeGoals.length === 0 ? (
            <p className="learning-goals-empty">
              Noch keine offenen Lernziele. Markiere Kapitel auf dem Home-Screen mit dem Stern.
            </p>
          ) : (
            <div className="learning-goals-list">
              {activeGoals.map((subject) => (
                <section className="learning-goal-subject" key={subject.id}>
                  <div className="learning-goal-subject-heading">
                    <span className="learning-goal-subject-dot" />
                    <strong>{subject.title}</strong>
                    <span>{subject.chapters.length} Kapitel</span>
                  </div>

                  {subject.chapters.map((chapter) => {
                    const completedCount = chapter.topics.filter((topic) => topic.completed).length;
                    return (
                      <article className="learning-goal-chapter" key={chapter.id}>
                        <div className="learning-goal-chapter-heading">
                          <strong>{chapter.title}</strong>
                          <span>{completedCount}/{chapter.topics.length}</span>
                        </div>

                        {chapter.topics.length === 0 ? (
                          <p className="learning-goal-no-topics">
                            Für dieses Kapitel wurden noch keine Unterthemen angelegt.
                          </p>
                        ) : (
                          <div className="learning-goal-topic-list">
                            {chapter.topics.map((topic) => (
                              <label className="learning-goal-topic" key={topic.id}>
                                <input
                                  type="checkbox"
                                  checked={topic.completed}
                                  onChange={() =>
                                    toggleGoalTopic(subject.id, chapter.id, topic.id)
                                  }
                                />
                                <span className="learning-goal-topic-check" />
                                <span className={topic.completed ? "is-completed" : ""}>
                                  {topic.title}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        className="learning-goals-dock-toggle"
        onClick={() => setIsExpanded((current) => !current)}
        aria-expanded={isExpanded}
        aria-label={isExpanded ? "Lernzielfenster minimieren" : "Lernzielfenster öffnen"}
      >
        <span className={`learning-goals-chevron ${isExpanded ? "is-open" : ""}`} />
      </button>
    </section>
  );
}

function App() {
  // ---------------------------------------------------------
  // Ansichts- und Timerzustand
  // ---------------------------------------------------------

  const [screen, setScreen] = useState<Screen>("home");
  const [previousScreen, setPreviousScreen] = useState<Screen>("home");
  const [subjects, setSubjects] = useState<TopicSubject[]>(readSavedTopics);

  // UI-Verschiebungen werden unabhängig vom Home-Screen gespeichert.
  const [uiPositions, setUiPositions] = useState<UiPositions>(readSavedUiPositions);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isFocusUiHidden, setIsFocusUiHidden] = useState(false);

  // Die lokale Systemzeit wird alle fünf Sekunden aktualisiert.
  // Dadurch bleiben Uhrzeit und Datum aktuell, ohne jede Sekunde neu zu rendern.
  const [systemDateTime, setSystemDateTime] = useState(() => new Date());

  const dragState = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // Jede bestätigte Verschiebung bleibt auch nach einem Neustart erhalten.
  useEffect(() => {
    window.localStorage.setItem(UI_POSITIONS_STORAGE_KEY, JSON.stringify(uiPositions));
  }, [uiPositions]);

  // Die Systemuhr wird unabhängig vom Pomodoro-Timer aktualisiert.
  useEffect(() => {
    const clockInterval = window.setInterval(() => {
      setSystemDateTime(new Date());
    }, 5000);

    return () => window.clearInterval(clockInterval);
  }, []);

  // Nach fünf Sekunden ohne Mausbewegung bleibt in der Fokusansicht nur die Zeit.
  useEffect(() => {
    if (screen !== "focus" || isEditMode) {
      setIsFocusUiHidden(false);
      return;
    }

    let hideTimer = window.setTimeout(
      () => setIsFocusUiHidden(true),
      UI_AUTO_HIDE_DELAY_MS
    );

    const showAndRestartTimer = () => {
      setIsFocusUiHidden(false);
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(
        () => setIsFocusUiHidden(true),
        UI_AUTO_HIDE_DELAY_MS
      );
    };

    window.addEventListener("mousemove", showAndRestartTimer);
    window.addEventListener("keydown", showAndRestartTimer);
    return () => {
      window.clearTimeout(hideTimer);
      window.removeEventListener("mousemove", showAndRestartTimer);
      window.removeEventListener("keydown", showAndRestartTimer);
    };
  }, [screen, isEditMode]);

  // Ein globaler Pointer-Handler bewegt ausschließlich Elemente mit Drag-Griff.
  // Die Home-Ansicht erhält absichtlich keine solchen Griffe oder Datenattribute.
  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      const drag = dragState.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const nextX = drag.originX + event.clientX - drag.startX;
      const nextY = drag.originY + event.clientY - drag.startY;
      setUiPositions((current) => ({
        ...current,
        [drag.id]: { x: nextX, y: nextY },
      }));
    }

    function stopDragging() {
      dragState.current = null;
      document.body.classList.remove("ui-is-dragging");
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
      document.body.classList.remove("ui-is-dragging");
    };
  }, []);

  function beginUiDrag(
    event: ReactPointerEvent<HTMLElement>,
    id: string
  ) {
    if (!isEditMode) return;
    event.preventDefault();
    event.stopPropagation();
    const current = uiPositions[id] ?? { x: 0, y: 0 };
    dragState.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: current.x,
      originY: current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add("ui-is-dragging");
  }

  function uiPositionStyle(id: string): CSSProperties {
    const position = uiPositions[id] ?? { x: 0, y: 0 };
    return { transform: `translate(${position.x}px, ${position.y}px)` };
  }

  function renderEditHandle(id: string) {
    return isEditMode ? (
      <span
        className="ui-edit-drag-handle"
        onPointerDown={(event) => beginUiDrag(event, id)}
        onClick={(event) => {
          // Der Ziehgriff darf bei verschachtelten Icon-Buttons keine Aktion auslösen.
          event.preventDefault();
          event.stopPropagation();
        }}
        role="button"
        tabIndex={0}
        aria-label="Element verschieben"
        title="Zum Verschieben ziehen"
      >
        ⠿
      </span>
    ) : null;
  }

  // Themengebiete und Lernziel-Markierungen bleiben lokal erhalten.
  useEffect(() => {
    window.localStorage.setItem(TOPICS_STORAGE_KEY, JSON.stringify(subjects));
  }, [subjects]);

  const [phase, setPhase] = useState<Phase>("focus");
  const [durations, setDurations] =
    useState<Durations>(DEFAULT_DURATIONS);

  const [isRunning, setIsRunning] = useState(false);

  // Bleibt auch bei pausiertem Timer aktiv, damit der Home-Screen
  // die laufende Session weiterhin als kleine Timeranzeige darstellen kann.
  const [sessionActive, setSessionActive] = useState(false);

  // Die Lernzeit zählt aufwärts.
  const [focusElapsed, setFocusElapsed] = useState(0);

  // Die Pausenzeit zählt ab der eingestellten Dauer herunter.
  const [breakRemaining, setBreakRemaining] = useState(
    DEFAULT_DURATIONS.shortBreak * 60
  );

  const [completedSessions, setCompletedSessions] = useState(0);

  // Der lokale Schalter steuert das separate Desktop-Fenster und bleibt gespeichert.
  const [floatingTimerEnabled, setFloatingTimerEnabled] = useState(() => {
    try {
      return window.localStorage.getItem(FLOATING_TIMER_ENABLED_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });

  // ---------------------------------------------------------
  // Lernziel und QiQi-Platzhalter
  // ---------------------------------------------------------

  const [goal, setGoal] = useState("Mein nächstes Lernziel");
  const [goalDetails, setGoalDetails] = useState("");

  // ---------------------------------------------------------
  // Zustand der Pausenerinnerung
  // ---------------------------------------------------------

  // goalReached verhindert, dass dieselbe Fokusphase mehrfach
  // als abgeschlossene Lerneinheit gezählt wird.
  const [goalReached, setGoalReached] = useState(false);

  // Das Element bleibt nach dem ersten Erscheinen im DOM,
  // damit auch das Ausblenden weich animiert werden kann.
  const [reminderVisible, setReminderVisible] = useState(false);
  const [reminderDismissed, setReminderDismissed] = useState(false);
  const [reminderCooldownFinished, setReminderCooldownFinished] =
    useState(false);

  const focusDurationSeconds = durations.focus * 60;

  // Der Desktop-Timer erhält exakt denselben bereits berechneten Zeitwert
  // wie die Hauptansicht. Er besitzt bewusst keine eigene Zeitmessung.
  useEffect(() => {
    const floatingState: FloatingTimerState = {
      time: formatTime(phase === "focus" ? focusElapsed : breakRemaining),
      phase,
    };
    window.qiqi?.floatingTimer?.update(floatingState);
  }, [phase, focusElapsed, breakRemaining]);

  // Der Zustand wird sowohl lokal als auch im Electron-Hauptprozess gespeichert.
  // Dadurch bleibt die Auswahl nach einem Neustart erhalten.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        FLOATING_TIMER_ENABLED_STORAGE_KEY,
        String(floatingTimerEnabled)
      );
    } catch {
      // Bei deaktiviertem oder nicht verfügbarem Storage bleibt die App bedienbar.
    }

    window.qiqi?.floatingTimer?.setEnabled(floatingTimerEnabled);
  }, [floatingTimerEnabled]);

  // ---------------------------------------------------------
  // Timer-Intervall
  // ---------------------------------------------------------

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const interval = window.setInterval(() => {
      if (phase === "focus") {
        // Lernzeit: Jede Sekunde wird hinzugefügt.
        setFocusElapsed((current) => current + 1);
      } else {
        // Pause: Jede Sekunde wird abgezogen.
        setBreakRemaining((current) => Math.max(0, current - 1));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning, phase]);

  // ---------------------------------------------------------
  // Lernzeit erreicht
  // ---------------------------------------------------------

  useEffect(() => {
    if (phase !== "focus" || goalReached) {
      return;
    }

    if (focusElapsed >= focusDurationSeconds) {
      setGoalReached(true);
      setCompletedSessions((current) => current + 1);

      setReminderVisible(true);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    }
  }, [focusElapsed, focusDurationSeconds, phase, goalReached]);

  // ---------------------------------------------------------
  // Sperrzeit nach dem Schließen der Erinnerung
  // ---------------------------------------------------------

  useEffect(() => {
    if (
      phase !== "focus" ||
      !goalReached ||
      !reminderDismissed
    ) {
      return;
    }

    const cooldownTimer = window.setTimeout(() => {
      setReminderCooldownFinished(true);
    }, REMINDER_COOLDOWN_MS);

    return () => window.clearTimeout(cooldownTimer);
  }, [phase, goalReached, reminderDismissed]);

  // ---------------------------------------------------------
  // Erneutes Einblenden nach der Sperrzeit
  // ---------------------------------------------------------

  useEffect(() => {
    if (
      phase !== "focus" ||
      !goalReached ||
      !reminderDismissed ||
      !reminderCooldownFinished
    ) {
      return;
    }

    function handleMouseMove() {
      setReminderVisible(true);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    }

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, [
    phase,
    goalReached,
    reminderDismissed,
    reminderCooldownFinished,
  ]);

  // ---------------------------------------------------------
  // Pausenende
  // ---------------------------------------------------------

  useEffect(() => {
    if (phase === "focus" || breakRemaining > 0 || !isRunning) {
      return;
    }

    // Nach Ablauf der Pause kehrt die App zum Home-Screen zurück.
    setIsRunning(false);
    setSessionActive(false);
    setPhase("focus");
    setFocusElapsed(0);
    setGoalReached(false);
    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);
    setScreen("home");
  }, [breakRemaining, isRunning, phase]);

  // ---------------------------------------------------------
  // Timersteuerung
  // ---------------------------------------------------------

  function updateDuration(nextPhase: Phase, minutes: number) {
    const normalizedMinutes = normalizeMinutes(minutes);

    setDurations((current) => ({
      ...current,
      [nextPhase]: normalizedMinutes,
    }));

    // Bei einer ausgewählten, pausierten Pause wird auch die Restzeit
    // an die neu gewählte Dauer angepasst.
    if (
      phase === nextPhase &&
      nextPhase !== "focus" &&
      !isRunning
    ) {
      setBreakRemaining(normalizedMinutes * 60);
    }
  }

  function selectPhase(nextPhase: Phase) {
    setIsRunning(false);
    setPhase(nextPhase);

    if (nextPhase === "focus") {
      setFocusElapsed(0);
      setGoalReached(false);
      setReminderVisible(false);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    } else {
      setBreakRemaining(durations[nextPhase] * 60);
    }
  }

  function startFromHome() {
    // Beim Start einer neuen Lernphase beginnen wir bei 00:00.
    if (phase === "focus") {
      setFocusElapsed(0);
      setGoalReached(false);
      setReminderVisible(false);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    } else {
      setBreakRemaining(durations[phase] * 60);
    }

    setSessionActive(true);
    setIsRunning(true);
    setScreen("focus");
  }

  function toggleTimer() {
    setIsRunning((current) => !current);
  }

  function startBreak() {
    // Nach jeweils vier erreichten Lernzielen folgt eine lange Pause.
    const nextBreak: Phase =
      completedSessions > 0 && completedSessions % 4 === 0
        ? "longBreak"
        : "shortBreak";

    setPhase(nextBreak);
    setBreakRemaining(durations[nextBreak] * 60);

    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);

    setIsRunning(true);
  }

  function resetTimer() {
    setIsRunning(false);
    setSessionActive(false);
    setPhase("focus");
    setFocusElapsed(0);
    setBreakRemaining(durations.shortBreak * 60);
    setGoalReached(false);
    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);
    setScreen("home");
  }

  // ---------------------------------------------------------
  // Ansichtssteuerung
  // ---------------------------------------------------------

  function openSettings() {
    setPreviousScreen(screen);
    setScreen("settings");
  }

  function closeSettings() {
    setScreen(previousScreen);
  }

  function dismissReminder() {
    setReminderVisible(false);
    setReminderDismissed(true);
    setReminderCooldownFinished(false);
  }

  // ---------------------------------------------------------
  // Benutzeroberfläche
  // ---------------------------------------------------------

  return (
    <main className="app">
      {/* Der Raumhintergrund bleibt in allen Ansichten erhalten. */}
      <div className="room-background">
        <div className="room-light room-light-one" />
        <div className="room-light room-light-two" />
      </div>

      {/* HOME-SCREEN */}
      {screen === "home" && (
        <section className="screen-view screen-view-home">
          <header className="top-bar">
            <div className="room-label">
              <span className="status-dot" />
              Raumansicht · Platzhalter
            </div>

            <div className="top-bar-actions">
              <div className="home-system-clock glass-panel" aria-label="Systemzeit und Datum">
                <span className="home-system-clock-time" aria-live="off">
                  {systemDateTime.toLocaleTimeString("de-DE", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="home-system-clock-date">
                  {systemDateTime.toLocaleDateString("de-DE", {
                    weekday: "long",
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </div>

              <button
                className="icon-button"
                onClick={openSettings}
                aria-label="Einstellungen öffnen"
                title="Einstellungen"
              >
                ⚙
              </button>
            </div>
          </header>

          {/* Während einer aktiven oder pausierten Session bleibt der echte Timer
              oben rechts sichtbar. Ein Klick führt zurück zur Sessionansicht. */}
          {sessionActive && (
            <button
              className="home-session-timer glass-panel"
              onClick={() => setScreen("focus")}
              aria-label="Zur laufenden Session zurückkehren"
              title="Zur Session zurückkehren"
            >
              <span className="home-session-timer-label">
                {PHASE_LABELS[phase]}
              </span>
              <span className="home-session-timer-value">
                {formatTime(phase === "focus" ? focusElapsed : breakRemaining)}
              </span>
              <span className="home-session-timer-hint">
                {isRunning ? "Session läuft · Zurück" : "Pausiert · Zurück"}
              </span>
            </button>
          )}

          <section className="main-layout">
            <div className="left-column">
              <div className="welcome-text">
                <span className="eyebrow">SCHÖN, DASS DU DA BIST</span>
                <h1>Auf geht&apos;s!</h1>
                <p>
                  Mach es dir gemütlich und konzentriere dich auf das,
                  was du heute erreichen möchtest.
                </p>
              </div>

              <TopicsPanel subjects={subjects} setSubjects={setSubjects} />

              <section className="companion-panel glass-panel">
                <div className="companion-avatar">♡</div>
                <div className="companion-copy">
                  <span className="companion-name">QiQi</span>
                  <span className="companion-message">
                    Ich bin bereit, wenn du es bist.
                  </span>
                </div>
                <span className="mood-indicator">✧</span>
              </section>
            </div>

            <div className="right-column">
              {!sessionActive && (
              <section className="timer-panel glass-panel">
                <div className="timer-heading">
                  <span className="eyebrow">DEINE ZEIT</span>
                  <span className="phase-label">
                    {PHASE_LABELS[phase]}
                  </span>
                </div>

                <div className="phase-selector">
                  {(["focus", "shortBreak", "longBreak"] as Phase[]).map(
                    (item) => (
                      <button
                        key={item}
                        className={
                          phase === item
                            ? "phase-button active"
                            : "phase-button"
                        }
                        onClick={() => selectPhase(item)}
                      >
                        {item === "focus"
                          ? "Fokus"
                          : item === "shortBreak"
                            ? "Kurzpause"
                            : "Langpause"}
                      </button>
                    )
                  )}
                </div>

                <TimeInputPicker
                  value={durations[phase]}
                  onChange={(minutes) => updateDuration(phase, minutes)}
                />

                <div className="timer-display" aria-live="off">
                  {phase === "focus"
                    ? formatTime(focusElapsed)
                    : formatTime(breakRemaining)}
                </div>

                <div className="timer-caption">
                  {phase === "focus"
                    ? "Die Lernzeit zählt aufwärts."
                    : "Die Pausenzeit zählt herunter."}
                </div>

                <div className="timer-controls">
                  <button
                    className="start-button"
                    onClick={startFromHome}
                  >
                    ▶ Start
                  </button>
                  <button
                    className="reset-button home-reset-button"
                    onClick={resetTimer}
                    aria-label="Timer zurücksetzen"
                    title="Timer zurücksetzen"
                  >
                    ↺
                  </button>
                </div>
              </section>
              )}

              <section className="session-panel glass-panel">
                <div>
                  <span className="eyebrow">DEIN FORTSCHRITT</span>
                  <div className="session-count">
                    {completedSessions}
                    <span> erreichte Lernziele</span>
                  </div>
                </div>

                <div className="session-dots">
                  {[0, 1, 2, 3].map((number) => (
                    <span
                      key={number}
                      className={
                        completedSessions % 4 > number
                          ? "session-dot completed"
                          : "session-dot"
                      }
                    />
                  ))}
                </div>
              </section>
            </div>
          </section>

        </section>
      )}

      {/* FOKUSANSICHT: Die spätere Auto-Ausblendung wird separat ergänzt. */}
      {screen === "focus" && (
        <section className={`focus-screen screen-view screen-view-focus ${isFocusUiHidden ? "is-ui-hidden" : ""} ${isEditMode ? "is-edit-mode" : ""}`}>
          {/* Home beendet die aktuelle Lernphase sofort und kehrt zur Startansicht zurück. */}
          <button
            data-ui-movable="focus-home"
            style={uiPositionStyle("focus-home")}
            className="icon-button focus-home-button"
            onClick={() => setScreen("home")}
            aria-label="Home-Screen öffnen"
            title="Home"
          >
            ⌂
            {renderEditHandle("focus-home")}
          </button>

          {/* Die Einstellungen bleiben wie bisher oben rechts erreichbar. */}
          <button
            data-ui-movable="focus-settings"
            style={uiPositionStyle("focus-settings")}
            className="icon-button focus-settings-button"
            onClick={openSettings}
            aria-label="Einstellungen öffnen"
            title="Einstellungen"
          >
            ⚙
            {renderEditHandle("focus-settings")}
          </button>

          {/* Kleine, verschiebbare Systemuhr ohne Datum; sie blendet sich mit der Fokus-UI aus. */}
          <div
            data-ui-movable="focus-clock"
            style={uiPositionStyle("focus-clock")}
            className="focus-system-clock ui-movable-surface"
            aria-label={`Systemzeit ${systemDateTime.toLocaleTimeString("de-DE", {
              hour: "2-digit",
              minute: "2-digit",
            })}`}
          >
            <span>
              {systemDateTime.toLocaleTimeString("de-DE", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            {renderEditHandle("focus-clock")}
          </div>

          <div className="focus-content">
            <div
              data-ui-movable="focus-companion"
              style={uiPositionStyle("focus-companion")}
              className="focus-companion ui-movable-surface"
            >
              {renderEditHandle("focus-companion")}
              <div className="focus-avatar">♡</div>
              <span className="companion-name">QiQi</span>
              <span className="companion-message">
                {phase === "focus"
                  ? isRunning
                    ? "Ich passe auf deine Fokuszeit auf!"
                    : "Ich warte hier auf dich."
                  : "Erhol dich ein bisschen. ♡"}
              </span>
            </div>

            <section
              data-ui-movable="focus-timer"
              style={uiPositionStyle("focus-timer")}
              className="timer-panel focus-timer-panel glass-panel ui-movable-surface"
            >
              {renderEditHandle("focus-timer")}
              <div className="timer-heading">
                <span className="eyebrow">DEINE ZEIT</span>
                <span className="phase-label">{PHASE_LABELS[phase]}</span>
              </div>

              <div className="timer-display" aria-live="off">
                {formatTime(
                  phase === "focus" ? focusElapsed : breakRemaining
                )}
              </div>

              <div className="timer-caption">
                {phase === "focus"
                  ? goalReached
                    ? "Dein Lernziel ist erreicht. Du kannst weiterlernen."
                    : "Jeder kleine Schritt zählt."
                  : "Gönn dir einen Moment zum Durchatmen."}
              </div>

              <div className="timer-controls">
                <button className="start-button" onClick={toggleTimer}>
                  {isRunning ? "Ⅱ  Pause" : "▶  Weiter"}
                </button>

                {phase === "focus" && (
                  <button
                    className="secondary-button"
                    onClick={startBreak}
                  >
                    Pause starten
                  </button>
                )}

              </div>
            </section>
          </div>

          {/* Das Popup bleibt für die CSS-Ein-/Ausblendanimation im DOM. */}
          {phase === "focus" && goalReached && (
            <div
              /*
               * Die Pausenerinnerung gehört absichtlich nicht zum Layout-Editor.
               * Sie bleibt unabhängig von gespeicherten UI-Positionen fest rechts unten.
               */
              className={
                reminderVisible
                  ? "break-reminder is-visible"
                  : "break-reminder is-hidden"
              }
              role="status"
              aria-hidden={!reminderVisible}
            >
              <button
                className="reminder-close"
                onClick={dismissReminder}
                aria-label="Hinweis schließen"
                title="Schließen"
                tabIndex={reminderVisible ? 0 : -1}
              >
                ×
              </button>

              <span className="reminder-icon">♡</span>
              <div>
                <strong>Zeit für eine Pause!</strong>
                <p>
                  Du hast deine eingestellte Lernzeit erreicht.
                  Gönn dir einen Moment zum Durchatmen.
                </p>
              </div>
            </div>
          )}

          <LearningGoalsPanel subjects={subjects} setSubjects={setSubjects} />
        </section>
      )}

      {/* SETTINGS: Der Raum bleibt hinter dem Einstellungsfenster sichtbar. */}
      {screen === "settings" && (
        <section className={`settings-screen screen-view screen-view-settings ${isEditMode ? "is-edit-mode" : ""}`}>
          <div
            data-ui-movable="settings-panel"
            style={uiPositionStyle("settings-panel")}
            className="settings-panel glass-panel ui-movable-surface"
          >
            {renderEditHandle("settings-panel")}
            <div className="settings-heading">
              <div>
                <span className="eyebrow">QI QI POMODORO</span>
                <h1>Einstellungen</h1>
              </div>

              <button
                className="icon-button"
                onClick={closeSettings}
                aria-label="Einstellungen schließen"
                title="Zurück"
              >
                ×
              </button>
            </div>

            <div className="settings-section">
              <h2>Timer-Dauern</h2>
              <p>
                Lege fest, wie lange deine Lern- und Pausenphasen dauern.
              </p>

              <div className="settings-duration-list">
                {(
                  [
                    ["focus", "Fokuszeit"],
                    ["shortBreak", "Kurze Pause"],
                    ["longBreak", "Lange Pause"],
                  ] as [Phase, string][]
                ).map(([durationPhase, label]) => (
                  <label className="settings-duration-row" key={durationPhase}>
                    <span>{label}</span>
                    <span className="settings-number">
                      <input
                        type="number"
                        min="1"
                        max="240"
                        value={durations[durationPhase]}
                        onChange={(event) =>
                          updateDuration(
                            durationPhase,
                            Number(event.target.value)
                          )
                        }
                      />
                      Min.
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="settings-section settings-management-section">
              <h2>Oberfläche</h2>
              <p>Verwalte die Anordnung deiner Elemente oder setze den Timer zurück.</p>
              <div className="floating-timer-setting">
                <div className="floating-timer-setting-copy">
                  <strong>Floating Timer anzeigen</strong>
                  <span>
                    Zeigt die schwebende Uhr auf deinem Desktop, wenn QiQi Pomodoro
                    nicht im Vordergrund ist.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={floatingTimerEnabled}
                  className={`floating-timer-toggle ${floatingTimerEnabled ? "is-on" : ""}`}
                  onClick={() => setFloatingTimerEnabled((current) => !current)}
                  aria-label="Floating Timer anzeigen"
                >
                  <span />
                </button>
              </div>
              <div className="settings-management-actions">
                <button
                  type="button"
                  className={`secondary-button settings-action-button ${isEditMode ? "is-active" : ""}`}
                  onClick={() => setIsEditMode((current) => !current)}
                >
                  {isEditMode ? "Bearbeiten beenden" : "Layout bearbeiten"}
                </button>
                <button
                  type="button"
                  className="secondary-button settings-action-button"
                  onClick={resetTimer}
                >
                  Timer zurücksetzen ↺
                </button>
              </div>
            </div>

            <div className="settings-note">
              Weitere Einstellungen für QiQi, Räume und Verhalten
              ergänzen wir in späteren Entwicklungsschritten.
            </div>

            <button
              className="start-button settings-done"
              onClick={closeSettings}
            >
              Fertig
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

export default App;
