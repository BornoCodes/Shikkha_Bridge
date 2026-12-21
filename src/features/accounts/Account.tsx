import { useAccountController } from "./useAccountController";
import type { Session } from "./account.model";

export function Account({
  session,
  done,
}: {
  session: Session | null;
  done: (s: Session | null) => void;
}) {
  const { register, setRegister, error, busy, submitAccount } =
    useAccountController({ done });
  if (session)
    return (
      <>
        <h2>{session.name}</h2>
        <p>Signed in as {session.role}.</p>
        <button className="button outline" onClick={() => done(null)}>
          Sign out
        </button>
      </>
    );
  return (
    <>
      <h2>{register ? "Create an account" : "Sign in"}</h2>
      <form className="form-stack" onSubmit={submitAccount}>
        {register && (
          <>
            <label>
              Name
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Account type
              <select name="role">
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
              </select>
            </label>
          </>
        )}
        <label>
          Email
          <input type="email" name="email" required />
        </label>
        <label>
          Password
          <input type="password" name="password" required minLength={8} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <button className="text-link" onClick={() => setRegister(!register)}>
        {register ? "Back to sign in" : "Create an account"}
      </button>
    </>
  );
}
