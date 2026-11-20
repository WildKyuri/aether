export const DEFAULT_APPEARANCE = {
  carouselAutoplay: false,
  transparency: true,
}

export function resolveAppearance(value) {
  return {
    carouselAutoplay:
      typeof value?.carouselAutoplay === 'boolean'
        ? value.carouselAutoplay
        : DEFAULT_APPEARANCE.carouselAutoplay,
    transparency:
      typeof value?.transparency === 'boolean'
        ? value.transparency
        : DEFAULT_APPEARANCE.transparency,
  }
}
