import * as React from 'react'
import { useChatStore } from '../store/chatStore'
import { useVirtualizer } from '@tanstack/react-virtual'

// Отдаем chunk текст "Lorem ipsum" для генерации
const STREAM_CHUNK = `Это был прекрасный, солнечный день: птицы пели, ветер нежно колыхал листья, а вдалеке мерцало голубое озеро. `

// Инициализация веб-воркера
const createMarkdownWorker = () => {
  return new Worker(new URL('../workers/markdownWorker.ts', import.meta.url), {
    type: 'module',
  })
}

export const Chat: React.FC = () => {
  const messages = useChatStore((s) => s.messages)
  const addMessage = useChatStore((s) => s.addMessage)
  const appendToMessage = useChatStore((s) => s.appendToMessage)
  const setStreaming = useChatStore((s) => s.setStreaming)
  const setRenderedHtml = useChatStore((s) => s.setRenderedHtml)

  const containerRef = React.useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = React.useState(true)
  const [streamId, setStreamId] = React.useState<string | null>(null)
  const markdownWorker = React.useRef<Worker | null>(null)

  const contentToParse = React.useRef<{ id: string; content: string } | null>(null)
  const parseTimeout = React.useRef(null)

  // Виртуализация списка
  const rowVirtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 120,
  })

  // Эмуляция стрима текста
  React.useEffect(() => {
    if (!streamId) return

    setStreaming(streamId, true)

    let wordCount = 0
    const maxWords = 10000

    const interval = setInterval(() => {
      if (wordCount >= maxWords) {
        setStreaming(streamId, false)
        setStreamId(null)
        clearInterval(interval)
        return
      }
      appendToMessage(streamId, STREAM_CHUNK)
      wordCount += STREAM_CHUNK.trim().split(' ').length
    }, 15)

    return () => clearInterval(interval)
  }, [streamId])

  // Инициализация и слушатель воркера
  React.useEffect(() => {
    markdownWorker.current = createMarkdownWorker()
    const worker = markdownWorker.current

    worker.onmessage = (e) => {
      const { id, html } = e.data as { id: string; html: string }
      setRenderedHtml(id, html)
    }

    return () => {
      worker.terminate()
    }
  }, [])

  // Парсинг Markdown для нового сообщения
  React.useEffect(() => {
  if (!messages.length) return

  // Находим сообщения без renderedHtml
  const msgToParse = messages.find(m => !m.renderedHtml)

  if (!msgToParse) return

  // Если тот же самый текст уже запущен - пропускаем
  if (
    contentToParse.current?.id === msgToParse.id &&
    contentToParse.current?.content === msgToParse.content
  ) {
    return
  }

  contentToParse.current = { id: msgToParse.id, content: msgToParse.content }

  // Дебаунс запуска парсинга, чтобы не сыпать воркер каждые миллисекунды
  if (parseTimeout.current) clearTimeout(parseTimeout.current)

  parseTimeout.current = setTimeout(() => {
    markdownWorker.current?.postMessage({
      id: msgToParse.id,
      content: msgToParse.content,
    })
  }, 100) // 100ms задержка

  // Очистка таймаута при размонтировании
  return () => {
    if (parseTimeout.current) clearTimeout(parseTimeout.current)
  }
}, [messages])

  // Автоскролл при добавлении сообщений
  React.useEffect(() => {
    if (!autoScroll) return
    const el = containerRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, autoScroll])

  // Отслеживание скролла пользователя
  const onScroll = () => {
    const el = containerRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50
    setAutoScroll(nearBottom)
  }

  const startGenerating = () => {
  // Находим последнее сообщение ассистента
  const lastMsg = [...messages].reverse().find(m => m.role === 'assistant')

  if (lastMsg && !lastMsg.isStreaming) {
    // Если есть последнее сообщение ассистента и оно завершено,
    // просто продолжим стримить в него:
    setStreamId(lastMsg.id)
    setStreaming(lastMsg.id, true)
  } else if (!lastMsg) {
    // Если ассистентских сообщений еще нет - создаём новое
    const id = Math.random().toString(36).slice(2)
    addMessage({ id, role: 'assistant', content: '', isStreaming: true })
    setStreamId(id)
  }
  // Если lastMsg.isStreaming === true, значит генерация уже идёт — кнопка disabled, сюда не дойдёт
}

  const stopGenerating = () => {
    if (streamId) {
      setStreaming(streamId, false)
      setStreamId(null)
    }
  }

  return (
    <section>
      <div className="p-4 border-t flex space-x-2">
        <button onClick={startGenerating} disabled={!!streamId} className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50">
          Generate
        </button>
        <button onClick={stopGenerating} disabled={!streamId} className="px-4 py-2 bg-red-600 text-white rounded disabled:opacity-50">
          Stop Generating
        </button>
      </div>
      <div className="flex flex-col h-screen">
        <div
          ref={containerRef}
          onScroll={onScroll}
          className="flex-1 overflow-auto border p-4 bg-gray-100"
        >
          <div
            style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}
          >
            {rowVirtualizer.getVirtualItems().map(({ index, start, measureRef }) => {
              const msg = messages[index]
              return (
                <div
                  key={msg.id}
                  ref={measureRef}
                  style={{ position: 'absolute', top: start, width: '100%', padding: 8, boxSizing: 'border-box' }}
                  className={`mb-2 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}
                >
                  <div
                    className="bg-white p-2 rounded shadow-sm whitespace-pre-wrap break-words"
                    dangerouslySetInnerHTML={{ __html: msg.renderedHtml || msg.content || (msg.isStreaming ? '...' : '') }}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}