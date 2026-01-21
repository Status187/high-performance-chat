import { marked } from 'marked'

self.onmessage = (e) => {
  const markdown = e.data as string
  const html = marked.parse(markdown)
  self.postMessage(html)
}