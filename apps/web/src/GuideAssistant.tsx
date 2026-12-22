import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiFetch } from '@dinevina/shared'

type GuideSource = { title: string; text: string; url: string }
type GuideResponse = { answer: string; sources: GuideSource[] }

export default function GuideAssistant() {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<GuideResponse | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim() || loading) return
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const response = await apiFetch('/api/assistant/guides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: question.trim() }),
        signal: request.signal,
      })
      if (!response.ok) throw new Error('unavailable')
      const data = await response.json() as GuideResponse
      if (!request.signal.aborted) setResult(data)
    } catch {
      if (!request.signal.aborted) setError('Chưa thể tra cứu hướng dẫn. Vui lòng thử lại sau.')
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }

  return (
    <details className="guide-assistant">
      <summary>Hỏi cách sử dụng DineVina</summary>
      <p>Câu hỏi được gửi tới Gemini để tìm hướng dẫn. Không nhập thông tin cá nhân.</p>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          Câu hỏi của bạn
          <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={400} required placeholder="Ví dụ: Làm thế nào để đặt bàn?" />
        </label>
        <button className="outline-button" type="submit" disabled={loading}>{loading ? 'Đang tìm…' : 'Tìm hướng dẫn'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && <div role="status">
        <p style={{ whiteSpace: 'pre-wrap' }}>{result.answer}</p>
        {result.sources.length > 0 && <div><strong>Nguồn tham khảo</strong><ul>{result.sources.map((source) => <li key={source.title}><a href={source.url}>{source.title}</a></li>)}</ul></div>}
      </div>}
    </details>
  )
}
