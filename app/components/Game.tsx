'use client'

import { use, useEffect, useState } from 'react'
import { browser, preconnect, preload } from 'react-dom'
import dynamic from 'next/dynamic'
import Image, { getImageProps } from 'next/image'
import { loadMapStyle } from './mapStyle'

const loadMapPicker = () => import('./MapPicker')
const loadResultMap = () => import('./ResultMap')
const MapPicker = dynamic(loadMapPicker, { ssr: false })
const ResultMap = dynamic(loadResultMap, { ssr: false })

// Must match the guess screen's <Image sizes> so preloads hit the same URLs.
const PHOTO_SIZES = '(min-width: 768px) 50vw, 100vw'

type Photo = {
  name: string
  lat: number
  lon: number
  time: string
  width: number
  height: number
}

type LatLng = { lat: number; lng: number }

type RoundResult = {
  photo: Photo
  guess: LatLng
  miles: number
  daysOff: number
  where: number
  when: number
}

type Phase = 'intro' | 'guessing' | 'results' | 'finished'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
const ROUND_MAX = 100
const PHOTOS_PER_GAME = 5

// --- Scoring: 50 for where + 50 for when ---------------------------------

// 50 on the spot, 25 at ~1.4 mi, 5 at ~4.6 mi
function whereScore(miles: number) {
  return Math.round(50 * Math.exp(-miles / 2))
}

// 50 same day, 25 at a week, ~2 at a month
function whenScore(days: number) {
  return Math.round(50 * Math.exp(-days / 10))
}

function verdict(points: number) {
  if (points >= 90) return 'Yessssss'
  if (points >= 70) return 'Ok close'
  if (points >= 45) return 'Ehhh'
  if (points >= 20) return 'Sorta'
  return 'Do u know us at all wtf'
}

const RANKS: [number, string][] = [
  [0.9, 'Ron Whisperer'],
  [0.75, 'Ron Scholar'],
  [0.55, 'Ron Expert'],
  [0.35, 'Ron Fan'],
  [0.15, 'Ron Acquaintance'],
  [0, 'Who’s Ron?'],
]

function rank(fraction: number) {
  return RANKS.find(([min]) => fraction >= min)![1]
}

function square(points: number) {
  if (points >= 70) return '🟩'
  if (points >= 40) return '🟨'
  return '⬜'
}

function milesBetween(a: LatLng, b: LatLng) {
  const R = 3958.8
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function calendarDaysBetween(a: Date, b: Date) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round(Math.abs(day(a) - day(b)) / 86_400_000)
}

// --- Formatting ------------------------------------------------------------

function formatMiles(mi: number) {
  if (mi < 0.1) return 'Right there'
  return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi off`
}

function formatDays(days: number) {
  if (days === 0) return 'Same day'
  return days === 1 ? '1 day off' : `${days} days off`
}

function formatTaken(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function photoSrc(photo: Photo) {
  return `/images/photos/${photo.name}.jpg`
}

// Small version for the map pin and the guess-map thumbnail (sharp at 3x)
function pinSrc(photo: Photo) {
  return getImageProps({ src: photoSrc(photo), alt: '', width: 96, height: 128 }).props.src
}

function preloadPhoto(photo: Photo, fetchPriority: 'high' | 'low') {
  const { props } = getImageProps({
    src: photoSrc(photo),
    alt: '',
    width: photo.width,
    height: photo.height,
    sizes: PHOTO_SIZES,
  })
  preload(props.src, { as: 'image', imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority })
  preload(pinSrc(photo), { as: 'image', fetchPriority: 'low' })
}

function pickPhotos(photos: Photo[]) {
  return shuffle(photos).slice(0, PHOTOS_PER_GAME)
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// --- Game ------------------------------------------------------------------

export default function Game({ photos }: { photos: Photo[] }) {
  // Random photo order can't match a server render, so render in the browser
  // only. Suspense boundary is in app/page.tsx.
  use(browser('The photo order is shuffled randomly on each visit.'))

  const years = photoYears(photos)
  const [shuffled, setShuffled] = useState(() => pickPhotos(photos))
  const [phase, setPhase] = useState<Phase>('intro')
  const [round, setRound] = useState(0)
  const [results, setResults] = useState<RoundResult[]>([])
  const [pin, setPin] = useState<LatLng | null>(null)
  const [year, setYear] = useState(years[years.length - 1])
  const [month, setMonth] = useState<number | null>(null)
  const [day, setDay] = useState<number | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  // Fetch every photo in this game up front (current one first) so rounds
  // don't wait on the network. preload() dedupes repeat calls.
  shuffled.forEach((p, i) => preloadPhoto(p, i === round ? 'high' : 'low'))

  useEffect(() => {
    preconnect('https://tiles.openfreemap.org')
    loadMapPicker()
    loadResultMap()
    loadMapStyle().catch(() => {})
  }, [])

  const photo = shuffled[round]
  const result = results[round]

  function resetGuess() {
    setPin(null)
    setYear(years[years.length - 1])
    setMonth(null)
    setDay(null)
  }

  function submit() {
    if (!pin || month === null) return
    const actual = { lat: photo.lat, lng: photo.lon }
    const miles = milesBetween(pin, actual)
    const daysOff = calendarDaysBetween(new Date(photo.time), new Date(year, month, day ?? 15))
    setResults((prev) => [
      ...prev,
      { photo, guess: pin, miles, daysOff, where: whereScore(miles), when: whenScore(daysOff) },
    ])
    setSheetOpen(false)
    setPhase('results')
  }

  function next() {
    setPhotoOpen(false)
    if (round + 1 >= shuffled.length) {
      setPhase('finished')
    } else {
      setRound(round + 1)
      resetGuess()
      setPhase('guessing')
    }
  }

  function playAgain() {
    setShuffled(pickPhotos(photos))
    setRound(0)
    setResults([])
    resetGuess()
    setPhase('guessing')
  }

  if (phase === 'intro') {
    const count = NUMBER_WORDS[shuffled.length] ?? String(shuffled.length)
    return (
      <div className="flex flex-col items-center justify-center min-h-dvh p-6 gap-2 text-center">
        <h1 className="font-display text-5xl animate-rise-in">
          <span className="text-forest">Ron</span>Finder
        </h1>
        <p className="text-lg italic animate-rise-in [animation-delay:80ms]">kinda like Geoguessr but for us</p>
        <Pill
          onClick={() => setPhase('guessing')}
          highlighted
          className="px-12 mt-2 animate-rise-in [animation-delay:160ms]"
        >
          Play
        </Pill>
      </div>
    )
  }

  if (phase === 'finished') {
    return <Finished results={results} onPlayAgain={playAgain} />
  }

  if (phase === 'results' && result) {
    return (
      <div className="w-full max-w-2xl mx-auto flex flex-col h-dvh md:h-auto md:min-h-screen p-4 md:p-8 gap-4 md:gap-6">
        <Progress total={shuffled.length} done={results.length} popLast />

        <RoundScore key={round} points={result.where + result.when} />

        <div className="relative flex-1 min-h-48 md:flex-none md:h-96 rounded-lg overflow-hidden">
          <ResultMap
            guess={result.guess}
            actual={{ lat: photo.lat, lng: photo.lon }}
            photoSrc={pinSrc(photo)}
            onPhotoClick={() => setPhotoOpen(true)}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Tile label="Where" points={result.where} className="[animation-delay:1.05s]">
            {formatMiles(result.miles)}
          </Tile>
          <Tile
            label="When"
            points={result.when}
            note={`Taken ${formatTaken(photo.time)}`}
            className="[animation-delay:1.15s]"
          >
            {formatDays(result.daysOff)}
          </Tile>
        </div>

        <div className="flex justify-center">
          <Pill onClick={next} highlighted className="px-12">
            {round + 1 >= shuffled.length ? 'See score' : 'Next'}
          </Pill>
        </div>

        {photoOpen && <PhotoViewer photo={photo} onClose={() => setPhotoOpen(false)} />}
      </div>
    )
  }

  // Guessing. On mobile the photo gets the screen and "Guess" opens a sheet;
  // on desktop the sheet's contents sit beside the photo (`md:contents`).
  return (
    <div className="flex flex-col h-dvh md:h-auto md:min-h-screen p-4 md:p-8 gap-4 md:gap-8 max-w-5xl mx-auto w-full">
      <Progress total={shuffled.length} done={results.length} className="hidden md:flex" />

      <div className="flex flex-col md:grid md:grid-cols-2 gap-8 flex-1 min-h-0">
        <div className="flex-1 min-h-0 flex flex-col gap-4 items-center justify-center md:relative md:min-h-96 md:rounded-lg md:overflow-hidden md:bg-beige">
          <Progress total={shuffled.length} done={results.length} className="md:hidden" />
          {/* As wide as fits without exceeding the height left over (8.5rem =
              padding + gaps + progress + button). Sized from the photo's known
              aspect ratio, not the downloaded file's pixel size. */}
          <div key={photo.name} className="w-full flex justify-center md:absolute md:inset-0 animate-photo-in">
            <Image
              src={photoSrc(photo)}
              alt="Where was this taken?"
              width={photo.width}
              height={photo.height}
              sizes={PHOTO_SIZES}
              style={{ '--ratio': photo.width / photo.height } as React.CSSProperties}
              className="w-[min(100%,calc((100dvh_-_8.5rem)_*_var(--ratio)))] h-auto rounded-lg md:w-full md:h-full md:object-cover md:rounded-none"
              loading="eager"
              fetchPriority="high"
            />
          </div>
          <Pill onClick={() => setSheetOpen(true)} highlighted className="md:hidden px-12">
            Guess
          </Pill>
        </div>

        <div className={`${sheetOpen ? 'flex' : 'hidden'} md:contents fixed inset-0 z-[1000] bg-white animate-fade-in`}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Your guess"
            className="relative flex flex-col gap-5 w-full max-w-2xl mx-auto p-4 pt-14 md:p-0 max-md:animate-sheet-in"
          >
            <button
              onClick={() => setSheetOpen(false)}
              aria-label="Close"
              className="md:hidden absolute top-4 right-4 text-gray-600 hover:text-gray-900 transition-colors font-bold text-2xl leading-none cursor-pointer"
            >
              ✕
            </button>

            <div className="flex-1 min-h-48 md:min-h-80 flex flex-col gap-2">
              <span className="font-bold">Where?</span>
              <div className="relative flex-1 rounded-lg overflow-hidden">
                <MapPicker guess={pin} onGuess={(lat, lng) => setPin({ lat, lng })} />
                {/* Phones only: the photo sits beside the map on desktop */}
                <button
                  onClick={() => setPhotoOpen(true)}
                  aria-label="View photo"
                  style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                  className="md:hidden absolute top-2 right-2 z-[1000] w-16 rounded-md overflow-hidden ring-2 ring-white shadow-md cursor-pointer transition active:scale-95"
                >
                  <Image src={pinSrc(photo)} alt="" fill unoptimized className="object-cover" />
                </button>
              </div>
            </div>

            <WhenPicker
              years={years}
              year={year}
              month={month}
              day={day}
              onYear={(y) => {
                setYear(y)
                if (month !== null && day !== null) setDay(Math.min(day, daysIn(y, month)))
              }}
              onMonth={(m) => {
                setMonth(m)
                if (day !== null) setDay(Math.min(day, daysIn(year, m)))
              }}
              onDay={(d) => setDay(d === day ? null : d)}
            />

            <div className={`flex justify-center ${pin && month !== null ? '' : 'invisible'}`}>
              <Pill onClick={submit} highlighted className="px-12">
                Submit
              </Pill>
            </div>
          </div>
        </div>
      </div>

      {photoOpen && <PhotoViewer photo={photo} onClose={() => setPhotoOpen(false)} />}
    </div>
  )
}

// --- Pieces ----------------------------------------------------------------

function photoYears(photos: Photo[]) {
  const ys = photos.map((p) => new Date(p.time).getFullYear())
  const out: number[] = []
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push(y)
  return out
}

function daysIn(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}

function WhenPicker({
  years,
  year,
  month,
  day,
  onYear,
  onMonth,
  onDay,
}: {
  years: number[]
  year: number
  month: number | null
  day: number | null
  onYear: (y: number) => void
  onMonth: (m: number) => void
  onDay: (d: number) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-bold">When?</span>
        {years.length > 1 && (
          <div className="flex gap-1">
            {years.map((y) => (
              <button
                key={y}
                onClick={() => onYear(y)}
                className={`px-3 py-0.5 rounded-full text-sm font-semibold cursor-pointer ${
                  y === year ? 'bg-forest text-white' : 'text-olive'
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {MONTHS.map((name, m) => (
          <button
            key={name}
            onClick={() => onMonth(m)}
            className={`h-10 rounded-md font-bold text-sm cursor-pointer transition active:scale-95 ${
              m === month ? 'bg-forest text-white' : 'bg-beige'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {/* Always shown so picking a month doesn't shift the layout */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 pb-1">
        {Array.from({ length: month === null ? 30 : daysIn(year, month) }, (_, i) => i + 1).map((d) => (
          <button
            key={d}
            onClick={() => onDay(d)}
            className={`shrink-0 w-10 h-10 rounded-md text-sm font-semibold cursor-pointer transition active:scale-95 ${
              d === day ? 'bg-forest text-white' : 'bg-beige'
            }`}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  )
}

function Progress({
  total,
  done,
  popLast = false,
  className = '',
}: {
  total: number
  done: number
  popLast?: boolean
  className?: string
}) {
  return (
    <div className={`flex justify-center gap-2 ${className}`} aria-label={`Photo ${Math.min(done + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`w-2.5 h-2.5 rounded-full ${
            i < done ? 'bg-forest' : i === done ? 'ring-2 ring-forest ring-inset' : 'bg-beige'
          } ${popLast && i === done - 1 ? 'animate-pop' : ''}`}
        />
      ))}
    </div>
  )
}

// Counts up once the map's line reaches the photo, then the verdict lands.
function RoundScore({ points }: { points: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now() + 1000
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 600))
      setShown(Math.round(points * (1 - (1 - t) ** 3)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [points])

  const landed = shown === points
  return (
    <div className="text-center flex flex-col items-center gap-1">
      <p className={`font-display text-4xl md:text-5xl ${landed ? 'animate-scale-in' : 'invisible'}`}>
        {verdict(points)}
      </p>
      <p className="text-lg font-semibold text-olive tabular-nums">
        {shown} <span className="text-sm font-normal">/ {ROUND_MAX}</span>
      </p>
    </div>
  )
}

function Tile({
  label,
  points,
  note,
  className = '',
  children,
}: {
  label: string
  points: number
  note?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`bg-beige rounded-lg p-3 md:p-4 flex flex-col gap-0.5 animate-rise-in ${className}`}>
      <div className="flex justify-between items-baseline">
        <h3 className="text-sm font-bold">{label}</h3>
        <span className="text-xl font-bold tabular-nums">+{points}</span>
      </div>
      <p className="font-semibold">{children}</p>
      {note && <p className="text-xs text-olive">{note}</p>}
    </div>
  )
}

function Finished({ results, onPlayAgain }: { results: RoundResult[]; onPlayAgain: () => void }) {
  const [toast, setToast] = useState<string | null>(null)
  const total = results.reduce((s, r) => s + r.where + r.when, 0)
  const max = results.length * ROUND_MAX
  const title = rank(total / max)

  async function share() {
    const text = `RonFinder ${total}/${max}\n${results.map((r) => square(r.where + r.when)).join('')}\n${window.location.origin}`
    if (navigator.share) {
      await navigator.share({ text }).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(text)
    setToast('Copied')
    setTimeout(() => setToast(null), 1800)
  }

  return (
    <div className="w-full max-w-md mx-auto min-h-dvh p-6 flex flex-col justify-center gap-8">
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-black text-white px-4 py-1 rounded-md animate-slide-down">
          {toast}
        </div>
      )}

      <div className="text-center flex flex-col items-center gap-1 animate-scale-in">
        <h1 className="font-display text-5xl">{title}</h1>
        <p className="text-lg font-semibold text-olive tabular-nums">
          {total} <span className="text-sm font-normal">/ {max}</span>
        </p>
      </div>

      <ol className="flex flex-col gap-2">
        {results.map((r, i) => (
          <li
            key={i}
            className="bg-beige rounded-lg p-2 pr-4 flex items-center gap-3 animate-rise-in"
            style={{ animationDelay: `${150 + i * 60}ms` }}
          >
            <Image
              src={photoSrc(r.photo)}
              alt=""
              width={36}
              height={48}
              className="w-9 h-12 rounded object-cover"
            />
            <div className="flex-1 min-w-0">
              <p className="font-bold">{verdict(r.where + r.when)}</p>
              <p className="text-sm text-olive truncate">
                {formatMiles(r.miles)}, {formatDays(r.daysOff).toLowerCase()}
              </p>
            </div>
            <span className="text-2xl font-bold tabular-nums">{r.where + r.when}</span>
          </li>
        ))}
      </ol>

      <div
        className="flex justify-center gap-3 animate-rise-in"
        style={{ animationDelay: `${150 + results.length * 60}ms` }}
      >
        <Pill onClick={share} highlighted className="px-8">
          Share
        </Pill>
        <Pill onClick={onPlayAgain} className="px-8">
          Play again
        </Pill>
      </div>
    </div>
  )
}

function PhotoViewer({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[2000] bg-white animate-fade-in flex items-center justify-center p-4 pt-14"
      onClick={onClose}
    >
      <button
        aria-label="Close"
        className="absolute top-4 right-4 text-gray-600 hover:text-gray-900 transition-colors font-bold text-2xl leading-none cursor-pointer"
      >
        ✕
      </button>
      <Image
        src={photoSrc(photo)}
        alt="This round's photo"
        width={photo.width}
        height={photo.height}
        sizes="100vw"
        className="w-auto h-auto max-w-full max-h-full rounded-lg"
      />
    </div>
  )
}

function Pill({
  onClick,
  children,
  highlighted = false,
  disabled = false,
  className = '',
}: {
  onClick: () => void
  children: React.ReactNode
  highlighted?: boolean
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-6 py-2 border border-black rounded-full text-lg font-semibold cursor-pointer transition active:scale-[0.97] disabled:cursor-default disabled:opacity-30 ${
        highlighted ? 'bg-black text-white' : 'bg-white text-black'
      } ${className}`}
    >
      {children}
    </button>
  )
}
