import { bareScreenStyle, cropStyle, frameOf, phoneStyle, screenStyle, videoUrl, type Catalog, type Item } from './data'

/**
 * A recording, playing in the box its thumbnail occupies.
 *
 * Most phones are shown in Ribbit's own iPhone 17 Pro Max (see
 * scripts/build-rfrnc.mjs): the thumbnail already has the bezel baked in, so
 * the video plays only inside the screen, clipped to the cutout's corners, and
 * a copy of the bezel goes on top of it so the island and the frame stay in
 * front, exactly where the still had them. Everything else is cropped to fill
 * the box, as before.
 */
export function PlayingMedia({
  cat,
  it,
  videoRef,
  onPlaying,
  onPause,
  onLoadedMetadata,
  bare = false,
}: {
  cat: Catalog
  it: Item
  /** the feed's card: the screen alone, no bezel */
  bare?: boolean
  videoRef?: React.Ref<HTMLVideoElement>
  onPlaying?: () => void
  onPause?: () => void
  onLoadedMetadata?: React.ReactEventHandler<HTMLVideoElement>
}) {
  // a recording that opens blank starts (and loops back) where its card's picture is
  const start = it.pt ?? 0
  const video = (
    <video
      ref={videoRef}
      src={start ? `${videoUrl(cat, it)}#t=${start}` : videoUrl(cat, it)}
      style={cropStyle(it)}
      muted
      loop={!start}
      onEnded={
        start
          ? (e) => {
              e.currentTarget.currentTime = start
              void e.currentTarget.play().catch(() => {})
            }
          : undefined
      }
      playsInline
      autoPlay
      preload="auto"
      onPlaying={onPlaying}
      onPause={onPause}
      onLoadedMetadata={onLoadedMetadata}
    />
  )
  if (!it.f) return <div className="rf-media-fill">{video}</div>
  const f = frameOf(cat.frame, it)
  if (bare)
    return (
      <div className="rf-media-screen" style={bareScreenStyle(f)}>
        {video}
      </div>
    )
  return (
    <>
      <div className="rf-media-screen" style={screenStyle(f)}>
        {video}
      </div>
      <img className="rf-media-bezel" src={f.bezel} style={phoneStyle(f)} alt="" draggable={false} />
    </>
  )
}
