import { cropStyle, frameOf, phoneStyle, screenStyle, videoUrl, type Catalog, type Item } from './data'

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
}: {
  cat: Catalog
  it: Item
  videoRef?: React.Ref<HTMLVideoElement>
  onPlaying?: () => void
  onPause?: () => void
  onLoadedMetadata?: React.ReactEventHandler<HTMLVideoElement>
}) {
  const video = (
    <video
      ref={videoRef}
      src={videoUrl(cat, it)}
      style={cropStyle(it)}
      muted
      loop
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
  return (
    <>
      <div className="rf-media-screen" style={screenStyle(f)}>
        {video}
      </div>
      <img className="rf-media-bezel" src={f.bezel} style={phoneStyle(f)} alt="" draggable={false} />
    </>
  )
}
