import { lazy, Suspense, useCallback, useState } from 'react'
import { Hud } from './Hud'

const World = lazy(() => import('../world/World').then((m) => ({ default: m.World })))

export function App() {
  const [ready, setReady] = useState(false)
  const open = useCallback(() => setReady(true), [])
  return (
    <>
      <Suspense fallback={null}>
        <World ready={ready} onReady={open} />
      </Suspense>
      {ready ? <Hud /> : <div className="loading"><h1>Statehood</h1><p>Drawing the borders</p></div>}
    </>
  )
}
