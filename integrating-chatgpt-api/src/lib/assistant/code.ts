/** Code snippets, static analysis and error triage for the built-in engine. */

export interface Snippet {
  lang: string;
  title: string;
  tags: string[];
  code: string;
  note?: string;
}

const SNIPPETS: Snippet[] = [
  // Python
  { lang: "python", title: "reverse a string", tags: ["reverse string", "reverse a string", "reverse"], code: `def reverse(text: str) -> str:
    return text[::-1]

print(reverse("hello"))  # olleh` },
  { lang: "python", title: "check for a palindrome", tags: ["palindrome"], code: `def is_palindrome(text: str) -> bool:
    cleaned = "".join(c.lower() for c in text if c.isalnum())
    return cleaned == cleaned[::-1]

print(is_palindrome("A man, a plan, a canal: Panama"))  # True` },
  { lang: "python", title: "Fibonacci sequence", tags: ["fibonacci"], code: `def fibonacci(n: int) -> list[int]:
    a, b, out = 0, 1, []
    for _ in range(n):
        out.append(a)
        a, b = b, a + b
    return out

print(fibonacci(10))  # [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]` },
  { lang: "python", title: "factorial", tags: ["factorial"], code: `import math

def factorial(n: int) -> int:
    if n < 0:
        raise ValueError("n must be non-negative")
    return math.factorial(n)

print(factorial(5))  # 120` },
  { lang: "python", title: "check whether a number is prime", tags: ["prime", "is prime", "prime number"], code: `def is_prime(n: int) -> bool:
    if n < 2:
        return False
    if n % 2 == 0:
        return n == 2
    i = 3
    while i * i <= n:
        if n % i == 0:
            return False
        i += 2
    return True

print(is_prime(29))  # True` },
  { lang: "python", title: "binary search", tags: ["binary search"], code: `def binary_search(items: list[int], target: int) -> int:
    lo, hi = 0, len(items) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

print(binary_search([1, 3, 5, 8, 13], 8))  # 3` },
  { lang: "python", title: "two sum", tags: ["two sum", "pair that sums", "adds up to"], code: `def two_sum(nums: list[int], target: int):
    seen: dict[int, int] = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return seen[target - n], i
        seen[n] = i
    return None

print(two_sum([2, 7, 11, 15], 9))  # (0, 1)` },
  { lang: "python", title: "merge sort", tags: ["merge sort", "sort a list", "sort list", "sorting algorithm"], code: `def merge_sort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items
    mid = len(items) // 2
    left, right = merge_sort(items[:mid]), merge_sort(items[mid:])
    out: list[int] = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]

print(merge_sort([5, 2, 9, 1, 7]))` },
  { lang: "python", title: "read a file", tags: ["read file", "read a file", "open file", "load file"], code: `from pathlib import Path

text = Path("data.txt").read_text(encoding="utf-8")
for line in text.splitlines():
    print(line)` },
  { lang: "python", title: "write to a file", tags: ["write file", "write to a file", "save file", "create file"], code: `from pathlib import Path

Path("output.txt").write_text("Hello, world!\\n", encoding="utf-8")

# Append instead of overwriting
with open("output.txt", "a", encoding="utf-8") as f:
    f.write("Another line\\n")` },
  { lang: "python", title: "make an HTTP request", tags: ["http request", "api call", "requests", "fetch url", "get request"], code: `import requests

resp = requests.get("https://api.github.com", timeout=10)
resp.raise_for_status()
print(resp.json())` },
  { lang: "python", title: "list comprehension", tags: ["list comprehension", "comprehension"], code: `numbers = [1, 2, 3, 4, 5, 6]

squares = [n * n for n in numbers]
evens = [n for n in numbers if n % 2 == 0]
pairs = [(x, y) for x in "ab" for y in (1, 2)]

print(squares, evens, pairs)` },
  { lang: "python", title: "work with a dictionary", tags: ["dictionary", "dict", "hash map", "hashmap", "key value"], code: `scores = {"ada": 91, "alan": 88}

scores["grace"] = 95                 # add / update
value = scores.get("linus", 0)       # safe lookup with default
for name, score in scores.items():
    print(name, score)

print(sorted(scores, key=scores.get, reverse=True))  # best first` },
  { lang: "python", title: "define a class", tags: ["class", "oop", "object oriented"], code: `from dataclasses import dataclass

@dataclass
class BankAccount:
    owner: str
    balance: float = 0.0

    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("amount must be positive")
        self.balance += amount

acct = BankAccount("Ada")
acct.deposit(25)
print(acct)` },
  { lang: "python", title: "write a decorator", tags: ["decorator", "wrapper"], code: `import functools, time

def timed(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            print(f"{fn.__name__} took {time.perf_counter() - start:.3f}s")
    return wrapper

@timed
def slow():
    time.sleep(0.2)

slow()` },
  { lang: "python", title: "run async code", tags: ["async", "asyncio", "await", "concurrent"], code: `import asyncio

async def fetch(name: str, delay: float) -> str:
    await asyncio.sleep(delay)
    return f"{name} done"

async def main() -> None:
    results = await asyncio.gather(fetch("a", 0.3), fetch("b", 0.1))
    print(results)

asyncio.run(main())` },
  { lang: "python", title: "Flask API", tags: ["flask", "rest api", "web server"], code: `from flask import Flask, jsonify, request

app = Flask(__name__)
items: list[dict] = []

@app.get("/items")
def list_items():
    return jsonify(items)

@app.post("/items")
def add_item():
    data = request.get_json(force=True)
    items.append({"id": len(items) + 1, **data})
    return jsonify(items[-1]), 201

if __name__ == "__main__":
    app.run(port=8000, debug=True)` },
  { lang: "python", title: "FastAPI endpoint", tags: ["fastapi"], code: `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    price: float

@app.get("/")
def root():
    return {"status": "ok"}

@app.post("/items")
def create(item: Item):
    return {"id": 1, **item.model_dump()}

# Run with: uvicorn main:app --reload` },
  { lang: "python", title: "analyze a CSV with pandas", tags: ["pandas", "dataframe", "read csv", "csv"], code: `import pandas as pd

df = pd.read_csv("sales.csv")
print(df.head())
print(df.describe())

by_region = df.groupby("region")["revenue"].sum().sort_values(ascending=False)
print(by_region)` },
  { lang: "python", title: "plot a chart with matplotlib", tags: ["matplotlib", "plot", "chart", "graph"], code: `import matplotlib.pyplot as plt

months = ["Jan", "Feb", "Mar", "Apr"]
sales = [12, 18, 15, 24]

plt.plot(months, sales, marker="o")
plt.title("Monthly sales")
plt.xlabel("Month")
plt.ylabel("Sales")
plt.grid(alpha=0.3)
plt.tight_layout()
plt.savefig("sales.png", dpi=150)` },
  { lang: "python", title: "unit test with pytest", tags: ["pytest", "unit test", "test"], code: `# test_math.py
from math_utils import add

def test_add_positive():
    assert add(2, 3) == 5

def test_add_negative():
    assert add(-2, -3) == -5

# Run with: pytest -q` },
  { lang: "python", title: "parse JSON", tags: ["json", "parse json", "json file"], code: `import json
from pathlib import Path

data = json.loads('{"name": "Ada", "age": 36}')
data["city"] = "London"

Path("out.json").write_text(json.dumps(data, indent=2), encoding="utf-8")
print(data["name"])` },
  { lang: "python", title: "scrape a web page", tags: ["scrape", "scraping", "beautifulsoup", "web scraping", "crawler"], code: `import requests
from bs4 import BeautifulSoup

resp = requests.get("https://example.com", timeout=10, headers={"User-Agent": "Mozilla/5.0"})
resp.raise_for_status()
soup = BeautifulSoup(resp.text, "html.parser")

for a in soup.select("a[href]")[:10]:
    print(a.get_text(strip=True), "->", a["href"])` },
  { lang: "python", title: "generate a random password", tags: ["password", "random password", "generate password"], code: `import secrets, string

def make_password(length: int = 16) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    return "".join(secrets.choice(alphabet) for _ in range(length))

print(make_password())` },
  { lang: "python", title: "SQLite database", tags: ["sqlite", "database"], code: `import sqlite3

with sqlite3.connect("app.db") as conn:
    conn.execute("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT)")
    conn.execute("INSERT INTO users (name) VALUES (?)", ("Ada",))
    rows = conn.execute("SELECT id, name FROM users").fetchall()

for row in rows:
    print(row)` },
  { lang: "python", title: "command-line arguments", tags: ["argparse", "cli", "command line", "arguments"], code: `import argparse

parser = argparse.ArgumentParser(description="Greet someone")
parser.add_argument("name", help="who to greet")
parser.add_argument("--times", type=int, default=1)
args = parser.parse_args()

for _ in range(args.times):
    print(f"Hello, {args.name}!")` },
  { lang: "python", title: "set up a virtual environment", tags: ["virtualenv", "venv", "pip", "requirements"], code: `python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\\Scripts\\activate
pip install --upgrade pip
pip install requests

# Freeze dependencies for later
pip freeze > requirements.txt` },

  // JavaScript / TypeScript
  { lang: "javascript", title: "fetch data from an API", tags: ["fetch", "api call", "http request", "get request", "ajax"], code: `async function getUser(id) {
  const res = await fetch("https://jsonplaceholder.typicode.com/users/" + id);
  if (!res.ok) throw new Error("Request failed: " + res.status);
  return res.json();
}

getUser(1)
  .then((user) => console.log(user.name))
  .catch((err) => console.error(err));` },
  { lang: "javascript", title: "async/await with error handling", tags: ["async", "await", "promise", "try catch"], code: `async function loadAll() {
  try {
    const [users, posts] = await Promise.all([
      fetch("/api/users").then((r) => r.json()),
      fetch("/api/posts").then((r) => r.json()),
    ]);
    return { users, posts };
  } catch (err) {
    console.error("Failed to load data:", err);
    return { users: [], posts: [] };
  }
}` },
  { lang: "javascript", title: "debounce a function", tags: ["debounce"], code: `function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const onSearch = debounce((q) => console.log("searching:", q), 400);
onSearch("rea");    // cancelled
onSearch("react");  // runs 400 ms after the last call` },
  { lang: "javascript", title: "throttle a function", tags: ["throttle"], code: `function throttle(fn, limit = 200) {
  let waiting = false;
  return (...args) => {
    if (waiting) return;
    fn(...args);
    waiting = true;
    setTimeout(() => (waiting = false), limit);
  };
}

window.addEventListener("scroll", throttle(() => console.log(window.scrollY)));` },
  { lang: "javascript", title: "deep clone an object", tags: ["deep clone", "clone object", "copy object", "deep copy"], code: `const original = { name: "Ada", tags: ["math"], meta: { born: 1815 } };

// Modern browsers and Node 17+
const copy = structuredClone(original);

// Older environments
const legacy = JSON.parse(JSON.stringify(original));

copy.meta.born = 1900;
console.log(original.meta.born); // 1815 (unchanged)` },
  { lang: "javascript", title: "array methods", tags: ["array", "map filter", "filter", "reduce", "array methods"], code: `const products = [
  { name: "Keyboard", price: 79 },
  { name: "Mouse", price: 29 },
  { name: "Monitor", price: 249 },
];

const names = products.map((p) => p.name);
const affordable = products.filter((p) => p.price < 100);
const total = products.reduce((sum, p) => sum + p.price, 0);

console.log(names, affordable, total);` },
  { lang: "javascript", title: "use localStorage", tags: ["localstorage", "local storage", "sessionstorage", "session storage"], code: `// Save
localStorage.setItem("theme", "dark");

// Read (with a safe fallback)
const theme = localStorage.getItem("theme") ?? "light";

// Remove
localStorage.removeItem("theme");

// Store objects as JSON
localStorage.setItem("user", JSON.stringify({ name: "Ada" }));
const user = JSON.parse(localStorage.getItem("user") ?? "{}");` },
  { lang: "javascript", title: "handle DOM events", tags: ["event listener", "dom", "click", "addeventlistener", "event"], code: `const button = document.querySelector("#save");

const onClick = (event) => {
  event.preventDefault();
  const input = document.querySelector("#name");
  console.log("Saving", input.value);
};

button?.addEventListener("click", onClick);
// Remove later: button?.removeEventListener("click", onClick);` },
  { lang: "javascript", title: "Express REST server", tags: ["express", "node server", "rest api", "server"], code: `const express = require("express");
const app = express();
app.use(express.json());

const items = [];

app.get("/items", (req, res) => res.json(items));
app.post("/items", (req, res) => {
  const item = { id: items.length + 1, ...req.body };
  items.push(item);
  res.status(201).json(item);
});

app.listen(3000, () => console.log("Listening on http://localhost:3000"));` },
  { lang: "javascript", title: "sleep / delay", tags: ["sleep", "delay", "wait", "timeout"], code: `const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  console.log("start");
  await sleep(1000);
  console.log("one second later");
}

main();` },
  { lang: "javascript", title: "sort an array", tags: ["sort", "sorting", "sort array"], code: `const people = [
  { name: "Ada", age: 36 },
  { name: "Alan", age: 41 },
  { name: "Grace", age: 45 },
];

// Sort by age (ascending) without mutating the original
const byAge = [...people].sort((a, b) => a.age - b.age);

// Sort by name
const byName = [...people].sort((a, b) => a.name.localeCompare(b.name));

console.log(byAge, byName);` },
  { lang: "typescript", title: "typed function and interface", tags: ["typescript", "interface", "type", "generic"], code: `interface User {
  id: number;
  name: string;
  email?: string;
}

function indexBy<T extends { id: number }>(items: T[]): Map<number, T> {
  return new Map(items.map((item) => [item.id, item]));
}

const users: User[] = [{ id: 1, name: "Ada" }, { id: 2, name: "Alan", email: "alan@example.com" }];
console.log(indexBy(users).get(2));` },
  { lang: "typescript", title: "typed fetch helper", tags: ["fetch", "api", "http", "typed fetch"], code: `async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
  return (await res.json()) as T;
}

const user = await fetchJson<{ id: number; name: string }>("/api/users/1");
console.log(user.name);` },

  // React
  { lang: "react", title: "a React component", tags: ["react", "component", "functional component", "jsx"], code: `type Props = { name: string; role?: string };

export function Greeting({ name, role = "member" }: Props) {
  return (
    <div className="greeting">
      <h2>Hello, {name}</h2>
      <p>You are signed in as {role}.</p>
    </div>
  );
}` },
  { lang: "react", title: "useState counter", tags: ["usestate", "counter", "state", "setstate"], code: `import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount((c) => c + 1)}>Increment</button>
      <button onClick={() => setCount(0)}>Reset</button>
    </div>
  );
}` },
  { lang: "react", title: "fetch data with useEffect", tags: ["useeffect", "fetch data", "data fetching", "loading"], code: `import { useEffect, useState } from "react";

export function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users")
      .then((r) => r.json())
      .then((data) => { if (!cancelled) setUsers(data); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  if (loading) return <p>Loading…</p>;
  return <ul>{users.map((u) => <li key={u.id}>{u.name}</li>)}</ul>;
}` },
  { lang: "react", title: "a custom hook", tags: ["custom hook", "hook", "uselocalstorage"], code: `import { useEffect, useState } from "react";

export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : initial;
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue] as const;
}` },
  { lang: "react", title: "a controlled form", tags: ["form", "input", "controlled", "onsubmit", "submit"], code: `import { useState } from "react";

export function ContactForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, message }),
    });
    setEmail("");
    setMessage("");
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} required />
      <button type="submit">Send</button>
    </form>
  );
}` },
  { lang: "react", title: "a to-do list", tags: ["todo", "to-do", "task list", "checklist"], code: `import { useState } from "react";

type Todo = { id: number; text: string; done: boolean };

export function TodoList() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [text, setText] = useState("");

  const add = () => {
    if (!text.trim()) return;
    setTodos((t) => [...t, { id: Date.now(), text: text.trim(), done: false }]);
    setText("");
  };
  const toggle = (id: number) =>
    setTodos((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));

  return (
    <div>
      <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <button onClick={add}>Add</button>
      <ul>
        {todos.map((t) => (
          <li key={t.id} onClick={() => toggle(t.id)} style={{ textDecoration: t.done ? "line-through" : "none" }}>
            {t.text}
          </li>
        ))}
      </ul>
    </div>
  );
}` },

  // SQL
  { lang: "sql", title: "select with filters", tags: ["select", "where", "query", "filter"], code: `SELECT id, name, email
FROM users
WHERE active = TRUE
  AND created_at >= '2026-01-01'
ORDER BY created_at DESC
LIMIT 50;` },
  { lang: "sql", title: "join two tables", tags: ["join", "inner join", "left join", "foreign key"], code: `SELECT u.name,
       COUNT(o.id) AS order_count,
       COALESCE(SUM(o.total), 0) AS lifetime_value
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
GROUP BY u.id, u.name
ORDER BY lifetime_value DESC;` },
  { lang: "sql", title: "group and aggregate", tags: ["group by", "aggregate", "count", "sum", "average", "having"], code: `SELECT category,
       COUNT(*)  AS products,
       AVG(price) AS avg_price,
       SUM(stock) AS units_in_stock
FROM products
GROUP BY category
HAVING COUNT(*) > 5
ORDER BY avg_price DESC;` },
  { lang: "sql", title: "insert rows", tags: ["insert", "add row", "insert into"], code: `INSERT INTO users (name, email, created_at)
VALUES ('Ada Lovelace', 'ada@example.com', NOW()),
       ('Alan Turing', 'alan@example.com', NOW())
RETURNING id, name;` },
  { lang: "sql", title: "update rows", tags: ["update", "modify", "set"], code: `UPDATE users
SET email = 'new@example.com',
    updated_at = NOW()
WHERE id = 42;` },
  { lang: "sql", title: "delete rows", tags: ["delete", "remove rows", "delete from"], code: `DELETE FROM sessions
WHERE expires_at < NOW();` },
  { lang: "sql", title: "create a table", tags: ["create table", "schema", "migration"], code: `CREATE TABLE posts (
  id          BIGSERIAL PRIMARY KEY,
  author_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  published   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);` },
  { lang: "sql", title: "find duplicate rows", tags: ["duplicate", "duplicates", "find duplicates", "dedupe"], code: `SELECT email, COUNT(*) AS occurrences
FROM users
GROUP BY email
HAVING COUNT(*) > 1
ORDER BY occurrences DESC;` },
  { lang: "sql", title: "top N per group", tags: ["top n", "highest", "max per group", "window function", "rank", "row_number"], code: `WITH ranked AS (
  SELECT category, name, price,
         ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC) AS rn
  FROM products
)
SELECT category, name, price
FROM ranked
WHERE rn <= 3;` },
  { lang: "sql", title: "pagination", tags: ["pagination", "limit offset", "paging", "page"], code: `-- Page 3 with 20 rows per page
SELECT id, title, created_at
FROM posts
ORDER BY created_at DESC
LIMIT 20 OFFSET 40;` },
  { lang: "sql", title: "add an index", tags: ["index", "performance", "slow query", "create index"], code: `CREATE INDEX CONCURRENTLY idx_orders_user_created
  ON orders (user_id, created_at DESC);` },

  // HTML / CSS
  { lang: "html", title: "responsive navigation bar", tags: ["navbar", "navigation", "header", "nav"], code: `<nav class="nav">
  <a class="brand" href="/">Logo</a>
  <ul class="links">
    <li><a href="/about">About</a></li>
    <li><a href="/work">Work</a></li>
    <li><a href="/contact">Contact</a></li>
  </ul>
</nav>

<style>
  .nav { display: flex; align-items: center; justify-content: space-between; padding: 1rem 2rem; }
  .links { display: flex; gap: 1.5rem; list-style: none; margin: 0; padding: 0; }
  .nav a { color: inherit; text-decoration: none; }
</style>` },
  { lang: "css", title: "center a div", tags: ["center", "center a div", "flexbox", "centering", "middle"], code: `.parent {
  display: flex;
  align-items: center;      /* vertical */
  justify-content: center;  /* horizontal */
  min-height: 100vh;
}

/* Or with grid on the parent */
.parent-grid {
  display: grid;
  place-items: center;
  min-height: 100vh;
}` },
  { lang: "css", title: "responsive grid", tags: ["grid", "css grid", "layout", "responsive", "columns"], code: `.cards {
  display: grid;
  gap: 1.5rem;
  /* 1 column on mobile, up to 4 on wide screens */
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
}` },
  { lang: "html", title: "a login form", tags: ["form", "login", "signup", "sign in", "input"], code: `<form action="/login" method="post" class="card">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" autocomplete="email" required />

  <label for="password">Password</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required />

  <button type="submit">Sign in</button>
</form>` },
  { lang: "css", title: "a card with hover", tags: ["card", "hover", "button", "shadow"], code: `.card {
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 16px;
  padding: 1.5rem;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}` },

  // Shell / Git / Docker
  { lang: "bash", title: "find files", tags: ["find files", "find", "search files", "locate"], code: `# By name (case-insensitive)
find . -type f -iname "*.log"

# Modified in the last 7 days, excluding node_modules
find . -path ./node_modules -prune -o -type f -mtime -7 -print` },
  { lang: "bash", title: "search text with grep", tags: ["grep", "search text", "search in files"], code: `# Recursive, case-insensitive, with line numbers
grep -rni "error" ./src

# Only filenames, excluding a folder
grep -rli "TODO" ./src --exclude-dir=node_modules` },
  { lang: "bash", title: "change file permissions", tags: ["chmod", "permissions", "executable", "chown"], code: `# Make a script executable
chmod +x deploy.sh

# Owner read/write, others read-only
chmod 644 config.yml

# Recursively give a web server ownership
sudo chown -R www-data:www-data /var/www/app` },
  { lang: "bash", title: "compress and extract archives", tags: ["tar", "zip", "compress", "archive", "extract"], code: `# Create a gzipped tarball
tar -czvf backup.tar.gz ./project

# Extract
tar -xzvf backup.tar.gz

# Zip / unzip
zip -r backup.zip ./project
unzip backup.zip -d ./restored` },
  { lang: "bash", title: "call an API with curl", tags: ["curl", "http", "post request", "rest"], code: `# GET
curl -sS https://api.example.com/users | jq .

# POST JSON with a header
curl -sS -X POST https://api.example.com/users \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $TOKEN" \\
  -d '{"name":"Ada"}'` },
  { lang: "bash", title: "loop over files", tags: ["for loop", "loop", "while", "iterate", "batch"], code: `for file in *.txt; do
  echo "Processing $file"
  wc -l "$file"
done

# Loop over lines of a file safely
while IFS= read -r line; do
  echo "Line: $line"
done < input.txt` },
  { lang: "bash", title: "free a port in use", tags: ["kill port", "port in use", "process", "lsof"], code: `# Find what is using port 3000
lsof -i :3000

# Stop it
kill -9 $(lsof -t -i :3000)` },
  { lang: "bash", title: "check disk usage", tags: ["disk usage", "du", "df", "disk space"], code: `# Free space per filesystem
df -h

# Largest folders in the current directory
du -sh * | sort -hr | head -20` },
  { lang: "git", title: "undo the last commit", tags: ["undo commit", "reset", "revert", "uncommit"], code: `# Keep the changes, drop the commit
git reset --soft HEAD~1

# Discard the changes too (destructive)
git reset --hard HEAD~1

# Safer on shared branches: create a new commit that reverses it
git revert HEAD` },
  { lang: "git", title: "create and push a branch", tags: ["branch", "create branch", "checkout", "switch"], code: `git switch -c feature/new-thing
# ... make changes ...
git add -A
git commit -m "Add new thing"
git push -u origin feature/new-thing` },
  { lang: "git", title: "merge or rebase", tags: ["merge", "rebase", "conflict", "update branch"], code: `git switch feature/new-thing
git fetch origin

# Merge main into your branch
git merge origin/main

# Or replay your commits on top of main
git rebase origin/main

# If conflicts appear: fix the files, then
git add <resolved-files>
git rebase --continue   # or: git merge --continue` },
  { lang: "git", title: "stash work in progress", tags: ["stash", "save changes", "wip"], code: `git stash push -m "wip: header redesign"
git switch main
# ... do other work ...
git switch feature/new-thing
git stash pop            # re-apply and remove from the stash` },
  { lang: "git", title: "a .gitignore file", tags: ["gitignore", "ignore files", "node_modules"], code: `node_modules/
.next/
dist/
build/
.env
.env.local
*.log
.DS_Store
coverage/` },
  { lang: "docker", title: "a Dockerfile for Node.js", tags: ["dockerfile", "docker", "container", "node docker"], code: `FROM node:22-alpine AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]` },
  { lang: "docker", title: "docker-compose for a web app + database", tags: ["docker compose", "docker-compose", "compose", "postgres"], code: `services:
  web:
    build: .
    ports: ["3000:3000"]
    environment:
      DATABASE_URL: postgres://postgres:postgres@db:5432/app
    depends_on: [db]

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: app
    volumes: ["pgdata:/var/lib/postgresql/data"]

volumes:
  pgdata:` },

  // Regex
  { lang: "regex", title: "match an email address", tags: ["regex", "regular expression", "email"], code: `^[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+$`, note: "Use it with `re.fullmatch` (Python), `regex.test` (JS) or `REGEXP` (SQL)." },
  { lang: "regex", title: "match a phone number", tags: ["phone", "telephone", "regex"], code: `^\\+?[1-9]\\d{1,14}$`, note: "This is E.164 format, e.g. `+14155552671`. For US-style numbers: `^\\(?\\d{3}\\)?[-. ]?\\d{3}[-. ]?\\d{4}$`." },
  { lang: "regex", title: "match a URL", tags: ["url", "link", "regex"], code: `https?:\\/\\/(?:www\\.)?[-\\w@:%.+~#=]{1,256}\\.[a-zA-Z0-9()]{1,63}\\b(?:[-\\w()@:%+.~#?&/=]*)` },
  { lang: "regex", title: "match a date (YYYY-MM-DD)", tags: ["date", "regex"], code: `^(\\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$` },
  { lang: "regex", title: "strong password check", tags: ["password", "password strength", "validation", "regex"], code: `^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{10,}$`, note: "At least 10 characters with a lowercase letter, uppercase letter, digit and symbol." },
  { lang: "regex", title: "match an IPv4 address", tags: ["ip", "ipv4", "ip address", "regex"], code: `^(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)$` },
];

const LANG_PATTERNS: Array<[string, RegExp]> = [
  ["typescript", /\b(typescript|tsx)\b/i],
  ["react", /\b(react|reactjs|jsx|nextjs|next\.js|usestate|useeffect|hook)\b/i],
  ["python", /\b(python|pandas|numpy|flask|django|fastapi|pytest|py)\b/i],
  ["javascript", /\b(javascript|nodejs|node\.js|express|vanilla js|js)\b/i],
  ["sql", /\b(sql|mysql|postgres|postgresql|sqlite|database query)\b/i],
  ["html", /\b(html|markup)\b/i],
  ["css", /\b(css|stylesheet|flexbox|grid)\b/i],
  ["bash", /\b(bash|shell|terminal|linux command|command line|sh)\b/i],
  ["git", /\b(git|github)\b/i],
  ["docker", /\b(docker|dockerfile|container)\b/i],
  ["regex", /\b(regex|regexp|regular expression)\b/i],
  ["java", /\b(java)\b/i],
  ["cpp", /\b(c\+\+|cpp)\b/i],
  ["c", /\b(c language|ansi c)\b/i],
  ["go", /\b(golang|go language)\b/i],
  ["rust", /\b(rust)\b/i],
  ["php", /\b(php|laravel)\b/i],
  ["ruby", /\b(ruby|rails)\b/i],
  ["swift", /\b(swift|swiftui)\b/i],
  ["kotlin", /\b(kotlin)\b/i],
  ["csharp", /\b(c#|csharp|\.net)\b/i],
];

export function detectLanguage(prompt: string): string | null {
  for (const [lang, re] of LANG_PATTERNS) if (re.test(prompt)) return lang;
  return null;
}

export function findSnippet(prompt: string): Snippet | null {
  const lower = prompt.toLowerCase();
  const lang = detectLanguage(prompt);
  let best: Snippet | null = null;
  let bestScore = 0;
  let bestTagHits = 0;
  for (const s of SNIPPETS) {
    let score = 0;
    let tagHits = 0;
    for (const tag of s.tags) {
      if (!lower.includes(tag)) continue;
      tagHits++;
      score += tag.includes(" ") ? 4 : 3;
    }
    for (const w of s.title.toLowerCase().split(/[^a-z]+/)) if (w.length > 3 && lower.includes(w)) score += 1;
    if (lang) {
      if (s.lang === lang) score += 3;
      else if (s.lang !== "regex" && s.lang !== "git") score -= 2;
    }
    if (score > bestScore) {
      best = s;
      bestScore = score;
      bestTagHits = tagHits;
    }
  }
  return best && bestScore >= 3 && bestTagHits >= 1 ? best : null;
}

const SCAFFOLDS: Record<string, string> = {
  python: `def solve(*args, **kwargs):
    """Describe the inputs and the return value here."""
    # 1. Validate the inputs
    # 2. Do the work
    # 3. Return the result
    raise NotImplementedError`,
  javascript: `function solve(...args) {
  // 1. Validate the inputs
  // 2. Do the work
  // 3. Return the result
}`,
  typescript: `function solve<T>(input: T): T {
  // 1. Validate the input
  // 2. Do the work
  // 3. Return the result
  return input;
}`,
  java: `public class Solution {
    public static void main(String[] args) {
        // 1. Read the input
        // 2. Do the work
        // 3. Print the result
    }
}`,
  c: `#include <stdio.h>

int main(void) {
    /* 1. Read the input  2. Do the work  3. Print the result */
    return 0;
}`,
  cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    // 1. Read the input  2. Do the work  3. Print the result
    return 0;
}`,
  go: `package main

import "fmt"

func main() {
    // 1. Read the input  2. Do the work  3. Print the result
    fmt.Println("result")
}`,
  rust: `fn main() {
    // 1. Read the input  2. Do the work  3. Print the result
    println!("result");
}`,
  sql: `-- 1. Pick the table(s)  2. Filter with WHERE  3. Shape the result with SELECT / ORDER BY
SELECT *
FROM your_table
WHERE 1 = 1;`,
};

export function scaffold(lang: string | null): string {
  return (
    SCAFFOLDS[lang ?? ""] ??
    `// 1. Read the input
// 2. Do the work
// 3. Return or print the result`
  );
}

export function detectCodeLanguage(code: string): string {
  if (/^\s*(def |import \w|from \w[\w.]* import |print\()/m.test(code)) return "python";
  if (/^\s*(interface |type \w+ =|:\s*(string|number|boolean)\b)/m.test(code)) return "typescript";
  if (/\b(function |const |let |=>|console\.log|document\.)/.test(code)) return "javascript";
  if (/\b(SELECT|INSERT INTO|UPDATE|CREATE TABLE)\b[\s\S]*\b(FROM|INTO|SET|VALUES)\b/i.test(code)) return "sql";
  if (/<!DOCTYPE|<html|<div|<section/i.test(code)) return "html";
  if (/^\s*(FROM|RUN|COPY|CMD|EXPOSE)\s/m.test(code)) return "dockerfile";
  if (/^\s*(#!\/bin\/|sudo |apt-get |grep |chmod |echo )/m.test(code)) return "bash";
  if (/\bfn\s+\w+\s*\(|let mut\b/.test(code)) return "rust";
  if (/\bfunc\s+\w+\s*\(|fmt\.Print/.test(code)) return "go";
  if (/public\s+static\s+void\s+main|System\.out\.print/.test(code)) return "java";
  if (/#include\s*<iostream>|std::/.test(code)) return "cpp";
  if (/#include\s*<stdio\.h>/.test(code)) return "c";
  if (/<\?php|\$\w+\s*=/.test(code)) return "php";
  if (/\bputs\s+|\bdef\s+\w+\s*$|end\s*$/m.test(code)) return "ruby";
  if (/^[.#@][\w-]+[\s\S]*\{[\s\S]*:[\s\S]*;\s*\}/m.test(code)) return "css";
  return "code";
}

/** Lightweight static analysis used for "explain this code" requests. */
export function explainCode(code: string): string {
  const lang = detectCodeLanguage(code);
  const lines = code.split("\n");
  const commentRe = /^\s*(\/\/|#|--|\*|\/\*)/;
  const codeLines = lines.filter((l) => l.trim() && !commentRe.test(l));
  const comments = lines.filter((l) => commentRe.test(l)).length;
  const imports = [
    ...code.matchAll(
      /^\s*(?:import\s+.*?from\s+['"][^'"]+['"]|import\s+[\w{*][^\n;]*|from\s+[\w.]+\s+import\s+.+|require\(['"][^'"]+['"]\)|#include\s*[<"][^>"]+[>"]|use\s+[\w:]+;)/gm
    ),
  ].map((m) => m[0].trim());
  const functions = [
    ...code.matchAll(
      /(?:function\s+([A-Za-z_$][\w$]*)|def\s+([A-Za-z_]\w*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(|func\s+([A-Za-z_]\w*)|fn\s+([A-Za-z_]\w*)|^\s*(?:public|private|protected|static|\s)*[\w<>[\]]+\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*\{)/gm
    ),
  ]
    .map((m) => m[1] || m[2] || m[3] || m[4] || m[5] || m[6])
    .filter(Boolean) as string[];
  const classes = [...code.matchAll(/(?:class|interface|struct)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
  const loops = (code.match(/\b(for|while|forEach|\.map\(|\.filter\(|\.reduce\()\b/g) ?? []).length;
  const branches = (code.match(/\b(if|else if|elif|switch|case)\b/g) ?? []).length;
  const awaits = (code.match(/\bawait\b/g) ?? []).length;
  const maxDepth = Math.round(Math.max(0, ...lines.map((l) => ((l.match(/^\s*/)?.[0].length ?? 0) / 2) | 0)));

  const issues: string[] = [];
  const isJs = lang === "javascript" || lang === "typescript" || lang === "react";
  if (isJs && /\bvar\s+\w+/.test(code)) issues.push("`var` is function-scoped and hoisted — prefer `const` or `let`.");
  if (isJs && /[^=!]==[^=]/.test(code)) issues.push("`==` coerces types; use `===` for strict comparison.");
  if (isJs && /\bany\b/.test(code) && lang === "typescript") issues.push("`any` disables type checking — narrow it down where you can.");
  if (lang === "python" && /except\s*:/.test(code)) issues.push("A bare `except:` hides every error — catch the specific exceptions you expect.");
  if (/\beval\s*\(/.test(code)) issues.push("`eval()` executes arbitrary code and is a security risk — avoid it.");
  if (/\.innerHTML\s*=/.test(code)) issues.push("Assigning to `innerHTML` with untrusted input enables XSS — use `textContent` or sanitize first.");
  if (/console\.log\(/.test(code)) issues.push("Leftover `console.log` calls — remove them or use a logger before shipping.");
  if (/\b(TODO|FIXME|XXX|HACK)\b/.test(code)) issues.push("There are TODO/FIXME markers left in the code.");
  if (/\b(password|secret|api[_-]?key|token)\b/i.test(code) && /['"][A-Za-z0-9_\-]{16,}['"]/.test(code)) {
    issues.push("A credential may be hard-coded — move it to an environment variable.");
  }
  if (/(\+\s*['"]|%\s*\(?['"]|f['"][^'"]*\{[^}]*\}.*SELECT|SELECT[\s\S]*['"]\s*\+)/i.test(code) && /\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(code)) {
    issues.push("SQL appears to be built by string concatenation — use parameterized queries to prevent SQL injection.");
  }
  if (awaits > 0 && loops > 0 && /\b(for|while)\b[\s\S]{0,80}\bawait\b/.test(code)) {
    issues.push("Awaiting inside a loop runs calls one by one — consider `Promise.all` / `asyncio.gather` for independent work.");
  }
  if (/catch\s*\(\s*\w*\s*\)\s*\{\s*\}|except[\w\s,]*:\s*\n\s*pass/.test(code)) issues.push("An empty catch block silently swallows errors.");
  if (!/\b(try|catch|except)\b/.test(code) && /\b(fetch|axios|requests\.|open\(|await)\b/.test(code)) {
    issues.push("I/O calls without error handling — wrap them in try/catch and handle failures.");
  }

  const recInfo = functions
    .map((f) => ({ f, calls: (code.match(new RegExp("\\b" + f.replace(/\$/g, "\\$&") + "\\s*\\(", "g")) ?? []).length - 1 }))
    .filter((r) => r.calls >= 1);
  const complexity = recInfo.length
    ? `recursive (${recInfo.map((r) => `\`${r.f}\``).join(", ")}) — ${
        recInfo.some((r) => r.calls >= 2)
          ? "with two or more recursive calls per invocation, expect roughly **exponential** time; memoization or an iterative loop fixes that"
          : "with a single recursive call, expect roughly **linear** time"
      }`
    : loops === 0
      ? "no explicit loops, so roughly constant or linear time"
      : loops === 1
        ? "one loop construct, so roughly **O(n)** time"
        : `about ${loops} loop/iteration constructs, so likely **O(n^${Math.min(loops, 3)})** or worse — nested loops multiply`;

  const out: string[] = [];
  out.push(`**Overview** — ${codeLines.length} lines of ${lang} code${comments ? ` with ${comments} comment line${comments === 1 ? "" : "s"}` : ""}.`);
  const structure: string[] = [];
  if (imports.length) structure.push(`**Imports / dependencies (${imports.length}):** ${imports.slice(0, 5).map((i) => `\`${i.slice(0, 50)}\``).join(", ")}`);
  if (classes.length) structure.push(`**Types / classes:** ${classes.map((c) => `\`${c}\``).join(", ")}`);
  if (functions.length) structure.push(`**Functions / methods:** ${functions.slice(0, 12).map((f) => `\`${f}\``).join(", ")}`);
  structure.push(`**Control flow:** ${loops} loop${loops === 1 ? "" : "s"}, ${branches} branch${branches === 1 ? "" : "es"}${awaits ? `, ${awaits} await point${awaits === 1 ? "" : "s"}` : ""}; deepest nesting ≈ ${maxDepth} level${maxDepth === 1 ? "" : "s"}`);
  structure.push(`**Complexity:** ${complexity}`);
  out.push("");
  out.push(structure.map((s) => `- ${s}`).join("\n"));
  if (issues.length) {
    out.push("");
    out.push("**Things worth checking**");
    out.push(issues.slice(0, 6).map((i) => `- ${i}`).join("\n"));
  } else {
    out.push("");
    out.push("Nothing jumped out as a problem from a quick read — no obvious anti-patterns or unsafe constructs.");
  }
  return out.join("\n");
}

interface ErrorEntry {
  re: RegExp;
  title: string;
  cause: string;
  fix: string[];
}

const ERRORS: ErrorEntry[] = [
  { re: /TypeError: Cannot read propert(?:y|ies) (?:'[^']*' )?of (?:undefined|null)/i, title: "Reading a property of `undefined` or `null`", cause: "The object doesn't exist yet — often data that hasn't loaded, a typo in the variable name, or a function that returned nothing.", fix: ["Log the value right before the failing line to see what it actually is.", "Guard the access: `if (obj?.prop) { … }` or `obj?.prop ?? fallback`.", "For async data, render a loading state until the value is defined."] },
  { re: /TypeError: [^\n]* is not a function/i, title: "`X is not a function`", cause: "The value exists but isn't callable — it's `undefined`, was overwritten, or the import doesn't export what you think.", fix: ["Check spelling and that the import path is right.", "For ES modules, confirm default vs named export (`import x from` vs `import { x } from`).", "Log `typeof x` to confirm what you actually have."] },
  { re: /ReferenceError: [^\n]* is not defined/i, title: "`X is not defined`", cause: "The identifier doesn't exist in the current scope: a typo, a missing import, or a `let`/`const` used outside its block.", fix: ["Check the spelling and capitalization.", "Import or declare the variable before use.", "Remember `let`/`const` are block-scoped — code after the block can't see them."] },
  { re: /SyntaxError: Unexpected end of (?:JSON|input)/i, title: "Unexpected end of JSON input", cause: "The JSON is truncated — a string or bracket was never closed, or the server returned an empty body.", fix: ["Validate the payload with a JSON linter.", "Print the raw response text before calling `JSON.parse`.", "Check for an unterminated string or a missing closing brace."] },
  { re: /SyntaxError: Unexpected token/i, title: "Unexpected token", cause: "The parser hit something it didn't expect — usually a missing `)`, `}` or `,`, a stray character, or JSON that isn't valid.", fix: ["Look at the reported line and the line just above it.", "Check for a missing comma between object properties or array items.", "If parsing JSON, make sure the server isn't returning an HTML error page."] },
  { re: /ModuleNotFoundError: No module named/i, title: "Python module not found", cause: "The package isn't installed in the environment that's running the code.", fix: ["Install it: `pip install <name>`.", "Check you're in the right virtualenv (`which python`, `pip list`).", "Verify the module name — the package name and import name can differ."] },
  { re: /Cannot find module/i, title: "Node cannot find a module", cause: "The import path doesn't resolve: the package isn't installed, the path/case is wrong, or the file doesn't exist.", fix: ["Run `npm install` (or `pnpm i` / `yarn`).", "Check the relative path and letter case — Linux is case-sensitive.", "For TypeScript, verify `baseUrl` / `paths` / `moduleResolution` in `tsconfig.json`."] },
  { re: /EADDRINUSE/i, title: "Port already in use", cause: "Another process is listening on that port.", fix: ["Find it: `lsof -i :3000` (macOS/Linux) or `netstat -ano | findstr :3000` (Windows).", "Stop it: `kill -9 $(lsof -t -i :3000)`.", "Or start your server on a different port."] },
  { re: /ECONNREFUSED/i, title: "Connection refused", cause: "Nothing is listening at that host/port — the server isn't running, the address is wrong, or a firewall blocks it.", fix: ["Confirm the server is up and check the port it prints.", "Verify host and port in the URL (`localhost` vs `127.0.0.1` vs `0.0.0.0`).", "If it's a database, check the service status and credentials."] },
  { re: /CORS|Access-Control-Allow-Origin/i, title: "CORS error", cause: "The browser blocked a cross-origin request because the server didn't send the right headers.", fix: ["Enable CORS on the server (e.g. the `cors` middleware) with the exact origin.", "Handle the preflight `OPTIONS` request and allow the headers you send.", "Alternatively, proxy the request through your own backend."] },
  { re: /\b404\b|not found/i, title: "404 Not Found", cause: "The route or resource doesn't exist on the server.", fix: ["Double-check the URL, method and trailing slash.", "Confirm the route is registered and that middleware order isn't swallowing it.", "For SPAs, make sure the server falls back to `index.html`."] },
  { re: /\b500\b|internal server error/i, title: "500 Internal Server Error", cause: "The server threw an unhandled exception while handling the request.", fix: ["Read the server logs for the stack trace — it points to the exact line.", "Reproduce the request with `curl -v` to see the response body.", "Add error handling so failures return a useful JSON message."] },
  { re: /\b401\b|\b403\b|unauthorized|forbidden/i, title: "401 / 403 — not authorized", cause: "The request is missing valid credentials, or the user lacks permission for this resource.", fix: ["Check the `Authorization` header is sent and the token hasn't expired.", "Confirm the token's scopes/roles cover this endpoint.", "Look for a clock skew issue if tokens are rejected immediately."] },
  { re: /NullPointerException|null pointer/i, title: "Null pointer", cause: "A reference is `null` where an object was expected.", fix: ["Read the stack trace to find the exact line.", "Check what could return `null` (map lookups, uninitialized fields).", "Add a null check or use `Optional`."] },
  { re: /IndexError|index out of range|out of bounds/i, title: "Index out of range", cause: "The index is negative or not smaller than the collection's length.", fix: ["Print the length and the index side by side.", "Check loop bounds and off-by-one errors.", "Guard against empty collections before indexing."] },
  { re: /KeyError/i, title: "Dictionary `KeyError`", cause: "The key doesn't exist in the dictionary.", fix: ["Use `d.get(key, default)` for a safe lookup.", "Check spelling and that the data was loaded as expected.", "Use `if key in d:` before accessing it."] },
  { re: /AttributeError/i, title: "`AttributeError` — object has no attribute", cause: "The object isn't the type you expect — commonly `None` returned from a function.", fix: ["Print `type(x)` and `repr(x)` right before the failing line.", "Trace back to where the value came from.", "Handle the `None` case explicitly."] },
  { re: /IndentationError|expected an indented block/i, title: "Python indentation error", cause: "Python needs consistent indentation for blocks.", fix: ["Use 4 spaces and no tabs.", "Check for a missing body after `:`.", "Make sure your editor isn't mixing tabs and spaces."] },
  { re: /permission denied|EACCES/i, title: "Permission denied", cause: "The process doesn't have rights to read/write/execute that path.", fix: ["Check ownership with `ls -l` and fix with `chown`/`chmod`.", "Use `sudo` only when necessary — prefer a user-writable directory.", "For Docker, check the volume mounts and the user inside the container."] },
  { re: /command not found/i, title: "Command not found", cause: "The shell can't find the program on `PATH`.", fix: ["Install the tool, or add its folder to `PATH`.", "For a local binary, run it as `./name` or with `npx`.", "Restart the terminal after changing your shell profile."] },
  { re: /hydration/i, title: "React hydration mismatch", cause: "The HTML rendered on the server differs from what the client renders on first pass.", fix: ["Avoid `Date.now()`, `Math.random()` and `window` checks during render.", "Move browser-only logic into `useEffect`.", "For intentional differences (timestamps), use `suppressHydrationWarning`."] },
  { re: /Maximum call stack size exceeded|RecursionError|stack overflow/i, title: "Stack overflow / infinite recursion", cause: "A function keeps calling itself without reaching a base case.", fix: ["Make sure the base case exists and is reachable.", "Ensure each recursive call moves toward the base case.", "For very deep recursion, convert to a loop or use an explicit stack."] },
  { re: /out of memory|heap out of memory/i, title: "Out of memory", cause: "The process allocated more memory than it's allowed.", fix: ["Process large data in chunks or streams instead of loading it all.", "For Node: raise the limit with `NODE_OPTIONS=--max-old-space-size=4096`.", "Look for leaks — caches or arrays that grow without bound."] },
  { re: /segmentation fault|core dumped/i, title: "Segmentation fault", cause: "Native code accessed invalid memory.", fix: ["Check array bounds and pointer usage in native code.", "Update or reinstall the extension/library that crashed.", "Run under a debugger or with `ASAN` to pinpoint the fault."] },
  { re: /ERESOLVE|peer dep/i, title: "npm dependency conflict", cause: "A package requires a version of another package that conflicts with what's installed.", fix: ["Read the conflict message to see which package wants what.", "Align versions, or install with `--legacy-peer-deps` as a temporary workaround.", "Check for a newer release of the conflicting package."] },
  { re: /non-fast-forward|diverged|conflict/i, title: "Git conflict or diverged branches", cause: "Both branches changed the same lines, or the remote has commits you don't have.", fix: ["Fetch and rebase or merge: `git pull --rebase`.", "Open the conflicted files, fix the `<<<<<<<` markers, then `git add` them.", "Finish with `git rebase --continue` (or `git merge --continue`)."] },
  { re: /certificate verify failed|self[- ]signed|SSL|TLS/i, title: "TLS / certificate error", cause: "The server's certificate couldn't be verified.", fix: ["Check the system clock and CA bundle.", "For local development, trust the certificate in your OS/browser.", "Avoid disabling verification in production — it defeats TLS."] },
  { re: /ETIMEDOUT|timed? ?out/i, title: "Request timed out", cause: "The other side didn't respond in time — slow network, overloaded server, or a firewall dropping packets.", fix: ["Increase the timeout and add retries with exponential backoff.", "Check whether the host is reachable (`curl -v`, `ping`).", "Look at server-side latency and database query times."] },
  { re: /is not valid JSON|Unexpected token < in JSON/i, title: "Response is not valid JSON", cause: "The server returned HTML (often an error page) where JSON was expected.", fix: ["Check the URL — you may be hitting a login page or a 404.", "Inspect the response body in the Network tab.", "Verify authentication headers are being sent."] },
  { re: /deadlock|lock wait timeout/i, title: "Database deadlock / lock timeout", cause: "Two transactions are waiting on locks held by each other.", fix: ["Keep transactions short and commit promptly.", "Access tables in a consistent order across code paths.", "Retry the transaction when a deadlock is reported."] },
];

export function debugError(text: string): { title: string; body: string } | null {
  const matches = ERRORS.filter((e) => e.re.test(text)).slice(0, 2);
  if (!matches.length) return null;
  return {
    title: matches.map((m) => m.title).join(" + "),
    body: matches
      .map(
        (m) =>
          `**${m.title}**\n\n**Why it happens:** ${m.cause}\n\n**How to fix it**\n${m.fix.map((f) => `- ${f}`).join("\n")}`
      )
      .join("\n\n---\n\n"),
  };
}

export const GENERIC_TRIAGE = `I don't recognize that exact error, but here's a fast triage checklist:

1. **Read the first error in the log**, not the last — later errors are usually fallout from the first one.
2. **Reproduce it with the smallest possible input** so you can rule out data-specific problems.
3. **Log the values just before the failing line** (types and contents, not just strings).
4. **Search the exact error message** — copy it verbatim, without file paths or IDs.
5. **Check what changed recently**: \`git diff\`, dependency upgrades, config or environment variables.`;
