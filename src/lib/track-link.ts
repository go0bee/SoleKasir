export const trackUrl = (token: string) =>
  new URL(`/lacak/${token}`, window.location.origin).href;
