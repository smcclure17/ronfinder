import { Suspense } from 'react'
import Game from './components/Game'
import photos from '../public/images/photos.json'

export default function Home() {
  return (
    // Game renders only in the browser (random photo order); this is the
    // boundary it suspends to during prerendering.
    <Suspense fallback={null}>
      <Game photos={photos} />
    </Suspense>
  )
}
