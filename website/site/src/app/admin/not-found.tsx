import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="admin-wrap">
      <h1 className="page__title">404</h1>
      <p className="page__lead">Diese Admin-Seite gibt es nicht.</p>
      <p style={{ marginTop: "1.5rem" }}><Link className="btn btn--line" href="/admin">Zur Übersicht</Link></p>
    </div>
  );
}
