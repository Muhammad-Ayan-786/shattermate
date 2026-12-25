/* Where the landing page's film is, how slowly the pieces move there, how long the camera has rested at a scene,
   and where the pointer is (-1 to 1). Read every frame, so it is not React state. */
export const tour = { at: 0, pace: 1, rest: 0, x: 0, y: 0 }
/* The scenes, and the moments between them that the page, the camera and the pieces agree on. */
export const STOPS = { title: 0, glass: 1, stone: 2, cloud: 2.5, capture: 3, skies: 4, end: 5 }
