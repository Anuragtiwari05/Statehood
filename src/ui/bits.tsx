export const amount = (n: number) => Math.floor(n).toLocaleString('en')
export const perDay = (n: number) => {
  const v = Math.abs(n) < 100 ? Math.round(n * 10) / 10 : Math.round(n)
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en')}`
}

/** For dialogs: the keyboard starts inside them. */
export const intoFocus = (el: HTMLElement | null) => {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true })
}

export const Coin = () => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8" fill="#f0b32e" stroke="#8a5c0c" strokeWidth="1.6" />
    <circle cx="10" cy="10" r="4.6" fill="none" stroke="#8a5c0c" strokeWidth="1.3" />
  </svg>
)
export const Person = () => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
    <circle cx="10" cy="6" r="3.7" />
    <path d="M2.8 18c0-4.2 3-6.8 7.2-6.8s7.2 2.6 7.2 6.8z" />
  </svg>
)
export const Shield = () => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M10 1.8l7 2.6v5c0 4.4-2.9 7.3-7 8.8-4.1-1.5-7-4.4-7-8.8v-5z" fill="#e2695a" stroke="#f7f3e6" strokeWidth="1.4" />
    <path d="M10 6.2v7.6M6.2 10h7.6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)
export const Globe = () => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="10" cy="10" r="7.8" />
    <path d="M2.4 10h15.2M10 2.2c-5 4.5-5 11.1 0 15.6M10 2.2c5 4.5 5 11.1 0 15.6" />
  </svg>
)
/** A face that smiles or not. */
export const Face = ({ happy }: { happy: number }) => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8" fill={happy >= 60 ? '#9fdc9a' : happy >= 35 ? '#f0d06a' : '#ff9d86'} stroke="#2a3a43" strokeWidth="1.4" />
    <circle cx="7.2" cy="8" r="1.15" fill="#2a3a43" />
    <circle cx="12.8" cy="8" r="1.15" fill="#2a3a43" />
    <path d={happy >= 60 ? 'M6 11.6c1.8 3 6.2 3 8 0' : happy >= 35 ? 'M6.4 12.8h7.2' : 'M6 14.2c1.8-3 6.2-3 8 0'} fill="none" stroke="#2a3a43" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)
export const Eye = () => (
  <svg viewBox="0 0 20 20" width="21" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
    <path d="M1.6 10C3.6 6.4 6.5 4.6 10 4.6s6.4 1.8 8.4 5.4c-2 3.6-4.9 5.4-8.4 5.4S3.6 13.6 1.6 10z" />
    <circle cx="10" cy="10" r="2.7" fill="currentColor" stroke="none" />
  </svg>
)
export const Pillars = () => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
    <path d="M10 2l8 4.4v1.4H2V6.4zM3.6 9h2.2v6H3.6zM8.9 9h2.2v6H8.9zM14.2 9h2.2v6h-2.2zM2 16h16v2H2z" />
  </svg>
)
export const Flag = () => (
  <svg className="flag" viewBox="0 0 30 22" aria-hidden="true">
    <path d="M1 1h28v20H1z" fill="#1f7f86" />
    <path d="M1 12h28v9H1z" fill="#fff8e8" />
    <path d="M10 12a5 5 0 0 1 10 0z" fill="#f0b32e" />
    <path d="M1 1h28v20H1z" fill="none" stroke="#2a3a43" strokeWidth="1.6" />
  </svg>
)
export const Close = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="close" aria-label="Close" onClick={onClick}>
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </button>
)
