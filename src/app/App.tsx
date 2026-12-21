import { useAppController } from "./useAppController";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Menu,
  PanelLeftClose,
  Search,
  X,
} from "lucide-react";

import { Pages } from "./Pages";
import { StudentDashboard } from "../features/workspace/StudentDashboard";
import { StaffDashboard } from "../features/workspace/StaffDashboard";
import { useLearningNotices } from "../features/learning/useLearningNotices";
import { useAcademicReminders } from "../features/academics/useAcademicReminders";
import { timeAndDate } from "../features/academics/academic.model";
import { Account } from "../features/accounts/Account";
import "../style.css";

export function Logo() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <BookOpen size={21} />
      </span>
      <div>
        <strong>ShikkhaBridge</strong>
        <small lang="bn">শিক্ষাব্রিজ</small>
      </div>
    </div>
  );
}
export function App() {
  const {
    state,
    session,
    changeSession,
    role,
    groups,
    route,
    lesson,
    routeTitle,
    sidebar,
    setSidebar,
    overlay,
    setOverlay,
    query,
    setQuery,
    toast,
    setToast,
    change,
    navigate,
    refreshProfile,
    catalog,
    metrics,
    name,
    initials,
    matches,
  } = useAppController();
  const { agenda } = metrics;
  const deadlines = useAcademicReminders(
    session?.role === "student" ? session.token : undefined,
    overlay === "notifications",
  );
  const learningNotices = useLearningNotices(
    session?.role === "student" ? session.token : undefined,
    overlay === "notifications",
    setToast,
  );
  const unread = deadlines.unread + learningNotices.unread;
  return (
    <div className="shell">
      {sidebar && (
        <button
          className="sidebar-scrim"
          aria-label="Close menu"
          onClick={() => setSidebar(false)}
        />
      )}
      <aside className={"sidebar " + (sidebar ? "open" : "")}>
        <button className="brand-button" onClick={() => navigate("dashboard")}>
          <Logo />
        </button>
        <button
          className="mobile-close icon-btn"
          onClick={() => setSidebar(false)}
          aria-label="Close menu"
        >
          <PanelLeftClose size={19} />
        </button>
        <nav aria-label="Main navigation">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p>{group.label}</p>
              {group.items.map(([key, label, Icon]) => (
                <button
                  key={key}
                  className={"nav-link " + (route === key ? "selected" : "")}
                  onClick={() => navigate(key)}
                  aria-current={route === key ? "page" : undefined}
                >
                  <Icon size={17} />
                  {label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-link" onClick={() => setOverlay("help")}>
            <CircleHelp size={17} /> Help & support
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-toggle icon-btn"
              onClick={() => setSidebar(true)}
              aria-label="Open menu"
            >
              <Menu size={21} />
            </button>
            <span>
              {role === "admin"
                ? "Administration"
                : role === "teacher"
                  ? "Teaching"
                  : "My Workspace"}
            </span>
            <ChevronRight size={14} />
            <b>{routeTitle}</b>
          </div>
          <div className="header-actions">
            <button
              className="search-button"
              onClick={() => setOverlay("search")}
            >
              <Search size={17} />
              <span>Search anything...</span>
              <kbd>Ctrl K</kbd>
            </button>
            {role === "student" && (
              <button
                className="icon-btn notify"
                onClick={() => setOverlay("notifications")}
                aria-label={
                  unread
                    ? "Notifications (" + unread + " unread)"
                    : "Notifications"
                }
              >
                <Bell size={20} />
                {(unread > 0 || (!session && agenda.length > 0)) && <i />}
              </button>
            )}
            <span className="header-divider" />
            <button className="profile" onClick={() => setOverlay("account")}>
              <span className="avatar">{initials}</span>
              <span className="profile-name">
                {name}
                <small>{session?.role || "Student"}</small>
              </span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main className="main">
          {route === "dashboard" && session && role !== "student" ? (
            <StaffDashboard
              session={session}
              navigate={navigate}
              refreshProfile={refreshProfile}
            />
          ) : route === "dashboard" ? (
            <StudentDashboard
              name={name}
              catalog={catalog}
              session={session}
              state={state}
              navigate={navigate}
              metrics={metrics}
            />
          ) : (
            <>
              <div className="detail-heading">
                <button
                  className="text-link"
                  onClick={() =>
                    lesson && ["lessons", "exam", "weak"].includes(route)
                      ? navigate(route)
                      : navigate("dashboard")
                  }
                >
                  <ChevronLeft size={15} />
                  {lesson && route === "lessons"
                    ? "All lessons"
                    : lesson && route === "exam"
                      ? "Exam Simulator"
                      : lesson && route === "weak"
                        ? "Weak Topics"
                        : "Dashboard"}
                </button>
                <h1>
                  {catalog.find((item) => item.id === lesson)?.title ||
                    routeTitle}
                </h1>
              </div>
              <Pages
                key={route + lesson}
                page={route}
                lessonId={lesson}
                state={state}
                change={change}
                navigate={navigate}
                catalog={catalog}
                session={session}
                notice={setToast}
              />
            </>
          )}
        </main>
      </div>
      {overlay && (
        <div className="modal-shade" onClick={() => setOverlay("")}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={overlay}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon-btn modal-close"
              aria-label="Close"
              onClick={() => setOverlay("")}
            >
              <X size={20} />
            </button>
            {overlay === "search" && (
              <>
                <h2>Search your workspace</h2>
                <input
                  autoFocus
                  placeholder="Find a lesson or tool"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="search-results">
                  {matches.slice(0, 9).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => {
                        const [page, id] = key.split("/");
                        navigate(page, id);
                      }}
                    >
                      <Search size={15} />
                      {label}
                      <ChevronRight size={15} />
                    </button>
                  ))}
                  {!matches.length && <p>No matches found.</p>}
                </div>
              </>
            )}
            {overlay === "notifications" && (
              <>
                <h2>Notifications</h2>
                {deadlines.reminders.length > 0 && (
                  <>
                    {deadlines.unread > 0 && (
                      <button
                        className="text-link"
                        onClick={() => void deadlines.markRead()}
                      >
                        Mark reminders as read
                      </button>
                    )}
                    {deadlines.reminders.map((reminder) => (
                      <button
                        className="event"
                        key={reminder.id}
                        onClick={() => {
                          void deadlines.markRead(reminder.id);
                          navigate("checklist");
                        }}
                      >
                        <span>
                          <b>{reminder.title}</b>
                          <small>
                            {reminder.subject} ·{" "}
                            {reminder.stage === 0
                              ? "Due-date reminder"
                              : reminder.stage +
                                (reminder.stage === 1
                                  ? " day before deadline"
                                  : " days before deadline")}
                          </small>
                          <small>
                            Due {timeAndDate(reminder.dueAt, reminder.timezone)}
                            {reminder.readAt ? "" : " · Unread"}
                          </small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </>
                )}
                {learningNotices.items.length > 0 && (
                  <>
                    {learningNotices.unread > 0 && (
                      <button
                        className="text-link"
                        onClick={() => void learningNotices.read()}
                      >
                        Mark learning updates as read
                      </button>
                    )}
                    {learningNotices.items.map((item) => (
                      <button
                        className="event"
                        key={item.id}
                        onClick={() => {
                          void learningNotices.read(item.id);
                          navigate(item.route);
                        }}
                      >
                        <span>
                          {item.message}
                          {!item.read && <small>Unread</small>}
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </>
                )}
                {agenda.map((event) => (
                  <button
                    className="event"
                    key={event.title}
                    onClick={() => navigate(event.route)}
                  >
                    <span className={"event-date " + event.color}>
                      <b>{event.day}</b>
                      <small>{event.month}</small>
                    </span>
                    <span>
                      <b>{event.title}</b>
                      <small>{event.detail}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
                {!agenda.length &&
                  !deadlines.reminders.length &&
                  !learningNotices.items.length && (
                    <p>No upcoming activities or deadline reminders.</p>
                  )}
              </>
            )}
            {overlay === "account" && (
              <Account session={session} done={changeSession} />
            )}
            {overlay === "help" && (
              <>
                <h2>Help & support</h2>
                <p>
                  {role === "teacher"
                    ? "Use your teacher dashboard to publish YouTube lessons and answer students in Tutor Chat."
                    : role === "admin"
                      ? "Use Moderation to approve teacher accounts and review reports."
                      : "Use Study Planner to schedule catch-up sessions, or contact your tutor for help."}
                </p>
                <div className="controls">
                  {role === "student" && (
                    <button
                      className="button primary"
                      onClick={() => navigate("consultation")}
                    >
                      Find a tutor <ArrowRight size={16} />
                    </button>
                  )}
                  <a
                    className="button outline"
                    href="/shikkhabridge-source.zip"
                    download
                  >
                    Download source
                  </a>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
