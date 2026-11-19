import { THEMES, LoadingState, EmptyState } from '../components/CuteUI';

export function Spinner() {
  return <LoadingState theme={THEMES.sky} label="Loading…" />;
}

export function Empty({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return <EmptyState theme={THEMES.sky} emoji={icon} title={title} hint={desc} />;
}
