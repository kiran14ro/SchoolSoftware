import type { ReactNode } from 'react';

export type SetupTheme = {
  /** group card: background when selected */
  activeBg: string;
  /** group card: title color when selected */
  activeText: string;
  /** group card: description color when selected */
  activeDesc: string;
  /** group card: border color when selected */
  activeBorder: string;
  /** group card: underline gradient when selected */
  underline: string;
  /** sub-tab button: active classes */
  tabActive: string;
  /** sub-tab button: idle classes */
  tabIdle: string;
  /** CuteUI button gradient */
  btn: string;
  /** CuteUI button shadow */
  btnShadow: string;
  /** CuteUI soft icon tile gradient */
  icon: string;
  /** CuteUI accent text color */
  text: string;
  /** CuteUI soft background */
  softBg: string;
  /** CuteUI muted accent text color */
  softText: string;
};

export type SetupTab<T = any> = {
  key: string;
  label: string;
  icon: string;
  /** renders the tab body. `data` is whatever the group's `load()` resolved to. */
  render: (data: T, refresh: () => void) => ReactNode;
};

export type SetupGroup<T = any> = {
  key: string;
  label: string;
  icon: string;
  desc: string;
  theme: SetupTheme;
  /** optional shared data loader, run once when the group is opened */
  load?: () => Promise<T>;
  tabs: SetupTab<T>[];
};
