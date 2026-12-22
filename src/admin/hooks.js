import { useEffect, useRef, useState } from 'react'

export function useResource(api, path, revision = 0) {
  const [state, setState] = useState(null)
  const [attempt, retry] = useState(0)
  const key = JSON.stringify([path, revision, attempt])

  useEffect(() => {
    const controller = new AbortController()
    api.get(path, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setState({ key, result }) },
      (error) => { if (!controller.signal.aborted) setState({ key, error }) },
    )
    return () => controller.abort()
  }, [api, path, key])

  return { ...(state?.key === key ? state : { loading: true }), retry: () => retry((value) => value + 1) }
}

export function useMutation({ api, path, onSuccess, onConflict }) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [conflict, setConflict] = useState(null)

  async function run(method, body, suffix = '') {
    if (running.current || conflict) return
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.mutate(path + suffix, method, body)
      onSuccess(data, suffix, method)
    } catch (failure) {
      setError(failure)
      if (failure.code === 'VERSION_CONFLICT' || onConflict?.(failure)) {
        try {
          const { data } = await api.get(path)
          setConflict({ data })
        } catch (refreshError) {
          setConflict({ error: refreshError })
        }
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { run, busy, error, conflict, reset: () => { setConflict(null); setError(null) } }
}
