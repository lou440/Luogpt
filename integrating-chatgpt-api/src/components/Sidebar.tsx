"use client";

import { MoreHorizontal, PanelLeft, Pencil, Pin, Search, Settings, SquarePen, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useClickOutside } from "@/hooks/useClickOutside";
import type { Conversation } from "@/lib/types";
import { cn, groupConversations } from "@/lib/utils";
import { IconButton, Modal } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchResults: Conversation[] | null;
  searching: boolean;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

function ChatRow({
  c,
  active,
  showSnippet,
  onSelect,
  onRename,
  onTogglePin,
  onDelete,
}: {
  c: Conversation;
  active: boolean;
  showSnippet: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onTogglePin: (pinned: boolean) => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(c.title);
  const rowRef = useRef<HTMLDivElement>(null);
  useClickOutside(rowRef, () => setMenuOpen(false));

  useEffect(() => setTitle(c.title), [c.title]);

  if (renaming) {
    return (
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            setRenaming(false);
            if (title.trim()) onRename(title.trim());
          } else if (e.key === "Escape") {
            setTitle(c.title);
            setRenaming(false);
          }
        }}
        onBlur={() => {
          setRenaming(false);
          if (title.trim() && title.trim() !== c.title) onRename(title.trim());
        }}
        className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-sm outline-none"
      />
    );
  }

  return (
    <div ref={rowRef} className="relative group">
      <button
        type="button"
        onClick={onSelect}
        className={cn("w-full rounded-lg pl-2.5 pr-8 py-2 text-left text-sm", active ? "bg-surface-3" : "hover:bg-surface-3")}
      >
        <span className="block truncate">{c.title}</span>
        {showSnippet && c.snippet && <span className="mt-0.5 block text-xs text-ink-faint line-clamp-2">{c.snippet}</span>}
      </button>
      <button
        type="button"
        aria-label="Chat options"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((o) => !o);
        }}
        className={cn(
          "absolute right-1 top-1 size-7 rounded-lg flex items-center justify-center text-ink-soft hover:bg-surface-2 hover:text-ink",
          menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
        )}
      >
        <MoreHorizontal className="size-4" />
      </button>
      {menuOpen && (
        <div className="absolute right-1 top-9 z-50 w-40 rounded-xl border border-line bg-canvas p-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setRenaming(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface"
          >
            <Pencil className="size-4" /> Rename
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onTogglePin(!c.pinned);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface"
          >
            <Pin className="size-4" /> {c.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-red-600 hover:bg-surface dark:text-red-400"
          >
            <Trash2 className="size-4" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  open,
  onClose,
  conversations,
  activeId,
  searchQuery,
  onSearchChange,
  searchResults,
  searching,
  onSelect,
  onNewChat,
  onRename,
  onTogglePin,
  onDelete,
  onOpenSettings,
  searchInputRef,
}: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirm, setConfirm] = useState<Conversation | null>(null);

  useEffect(() => {
    if (!searchQuery && searchOpen) setSearchOpen(false);
  }, [searchQuery, searchOpen]);

  const list = searchResults ?? conversations;
  const groups = groupConversations(list);

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[260px] bg-surface-2 border-r border-line flex flex-col transition-transform duration-200",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="h-14 shrink-0 px-2.5 flex items-center justify-between">
          <IconButton onClick={onClose} label="Close sidebar">
            <PanelLeft className="size-5" />
          </IconButton>
          <div className="flex items-center gap-0.5">
            <IconButton
              onClick={() => {
                setSearchOpen((o) => !o);
                setTimeout(() => searchInputRef.current?.focus(), 50);
              }}
              label="Search chats"
            >
              <Search className="size-5" />
            </IconButton>
            <IconButton onClick={onNewChat} label="New chat">
              <SquarePen className="size-5" />
            </IconButton>
          </div>
        </div>

        <div className="px-2.5 pb-2 space-y-0.5">
          <button
            type="button"
            onClick={onNewChat}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface-3"
          >
            <SquarePen className="size-4" /> New chat
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(true);
              setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface-3"
          >
            <Search className="size-4" /> Search chats
          </button>
        </div>

        {searchOpen && (
          <div className="px-2.5 pb-2">
            <div className="relative">
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search chats…"
                className="w-full rounded-lg border border-line bg-canvas pl-3 pr-8 py-1.5 text-sm outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => onSearchChange("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 pb-3">
          {groups.map((g) => (
            <div key={g.label} className="mb-3">
              <div className="px-2.5 py-1.5 text-xs font-medium text-ink-faint">{g.label}</div>
              <div className="space-y-0.5">
                {g.items.map((c) => (
                  <ChatRow
                    key={c.id}
                    c={c}
                    active={c.id === activeId}
                    showSnippet={!!searchResults}
                    onSelect={() => onSelect(c.id)}
                    onRename={(title) => onRename(c.id, title)}
                    onTogglePin={(pinned) => onTogglePin(c.id, pinned)}
                    onDelete={() => setConfirm(c)}
                  />
                ))}
              </div>
            </div>
          ))}
          {!groups.length && (
            <p className="px-2.5 py-8 text-center text-sm text-ink-faint">
              {searching ? "Searching…" : searchResults ? "No matches" : "No chats yet"}
            </p>
          )}
        </nav>

        <div className="border-t border-line p-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface-3"
          >
            <span className="size-7 shrink-0 rounded-full bg-accent text-accent-fg flex items-center justify-center text-xs font-semibold">
              Y
            </span>
            <span className="flex-1 text-left">You</span>
            <Settings className="size-4 text-ink-soft" />
          </button>
        </div>
      </aside>

      {open && <div onClick={onClose} className="fixed inset-0 z-30 bg-black/30 md:hidden" />}

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Delete chat?" maxWidth="max-w-sm">
        <p className="text-sm text-ink-soft">
          This will delete <span className="font-medium text-ink">{confirm?.title}</span> and its messages. This can’t be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className="rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm) onDelete(confirm.id);
              setConfirm(null);
            }}
            className="rounded-full bg-red-600 px-4 py-1.5 text-sm text-white hover:bg-red-700"
          >
            Delete
          </button>
        </div>
      </Modal>
    </>
  );
}
