import { create } from 'zustand'

export type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  isStreaming: boolean
  renderedHtml?: string
}

type ChatState = {
  messages: Message[]
  addMessage: (msg: Message) => void
  appendToMessage: (id: string, chunk: string) => void
  setStreaming: (id: string, streaming: boolean) => void
  setRenderedHtml: (id: string, html: string) => void
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  addMessage: (msg) =>
    set((state) => ({ messages: [...state.messages, msg] })),
  appendToMessage: (id, chunk) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, content: m.content + chunk } : m
      ),
    })),
  setStreaming: (id, streaming) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, isStreaming: streaming } : m
      ),
    })),
  setRenderedHtml: (id, html) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, renderedHtml: html } : m
      ),
    })),
}))