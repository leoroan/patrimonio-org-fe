import { useLoaderData } from "react-router";

export async function loader() {
  const res = await fetch(
    "https://jsonplaceholder.typicode.com/posts?_limit=5",
  );
  if (!res.ok)
    throw new Response("Error cargando posts", { status: res.status });
  return res.json();
}

export function Component() {
  const posts = useLoaderData();

  return (
    <ul className="space-y-2">
      {posts.map((p) => (
        <li key={p.id} className="rounded-lg bg-white p-4 shadow">
          {p.title}
        </li>
      ))}
    </ul>
  );
}
