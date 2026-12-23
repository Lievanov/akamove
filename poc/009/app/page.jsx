"use client";
import { useState } from "react";
import { createAuthClient } from "better-auth/react";

const client = createAuthClient();

export default function Page() {
  const [students, setStudents] = useState(null);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    const result = await client.signIn.email(form);
    if (result.error) return setError(result.error.code ?? "error");
    setStudents(await (await fetch("/api/students")).json());
  };
  if (students) return <ul>{students.map((s) => <li key={s.id}>{s.full_name}</li>)}</ul>;
  return (
    <form onSubmit={submit}>
      <input name="email" aria-label="email" /><input name="password" type="password" aria-label="password" />
      <button>Entrar</button><p role="alert">{error}</p>
    </form>
  );
}
