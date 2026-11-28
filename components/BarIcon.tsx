// Line icons for the phone bottom bar, keyed by the item's id.
const PATHS: Record<string, string> = {
  home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5h4v5',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16.2 16.2 21 21',
  post: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  creators: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  profile: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8M4.5 20.5c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4',
  admin: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  reporter: 'M5 4h11v16H7a2 2 0 0 1-2-2V4zM16 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h3',
  photographer: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4',
};

export default function BarIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name] || PATHS.home} />
    </svg>
  );
}
