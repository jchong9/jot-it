const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  search: 'M16.5 10.5a6 6 0 1 0-12 0a6 6 0 1 0 12 0M15 15l5.5 5.5',
  open: 'M9 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  outdent: 'M20 6H4M20 12h-9M20 18H4M7 9l-3 3 3 3',
  indent: 'M4 6h16M4 12h9M4 18h16M17 9l3 3-3 3',
  settings: 'M10.4 5.2L10.6 2.5L13.4 2.5L13.6 5.2L15.7 6.0L17.7 4.3L19.7 6.3L18.0 8.3L18.8 10.4L21.5 10.6L21.5 13.4L18.8 13.6L18.0 15.7L19.7 17.7L17.7 19.7L15.7 18.0L13.6 18.8L13.4 21.5L10.6 21.5L10.4 18.8L8.3 18.0L6.3 19.7L4.3 17.7L6.0 15.7L5.2 13.6L2.5 13.4L2.5 10.6L5.2 10.4L6.0 8.3L4.3 6.3L6.3 4.3L8.3 6.0ZM15.2 12a3.2 3.2 0 1 0-6.4 0a3.2 3.2 0 1 0 6.4 0',
}

/** A line drawing in the text's color. What it sits in has to say what it means. */
export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
